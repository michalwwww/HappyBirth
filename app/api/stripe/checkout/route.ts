import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { stripe } from '@/lib/stripe';
import { getSession } from '@/lib/auth';
import { d1First } from '@/lib/d1';
import {
  validatePromoCode,
  is100PercentPromo,
  BASE_COURSE_PRICE_GROSZE,
  ORDER_BUMP_PRICE_GROSZE,
  resolvePricingForCurrency,
  ORDER_BUMP_GLOBAL_CATALOG,
} from '@/lib/promo';
import {
  CHECKBOX_2_ART38_WAIVER_TEXT,
  getTermsSha256Hash,
} from '@/lib/legal-shield';
import { AFFILIATE_COOKIE_NAME } from '@/lib/affiliate';

export const runtime = 'nodejs';

const TEAM_WHITELIST_EMAILS = new Set([
  'mwspace@gmail.com',
  'kontakt@happybirth.pl',
  'pomoc@happybirth.pl',
  'partner@happybirth.pl',
  'admin@happybirth.pl',
  'michal@happybirth.pl',
  'maciej@happybirth.pl',
]);

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const {
      email,
      courseId = 'kurs-glowny-happybirth',
      utm = {},
      promoCode,
      includeOrderBump = false,
      onlyOrderBump = false,
      termsAccepted = false,
      waiverArt38Accepted = false,
      currency = 'pln',
      locale,
    } = body;

    // [E1] Serwerowa walidacja zgód konsumenckich (Regulamin + Art. 38 ust. 1 pkt 13 u.p.k.)
    if (termsAccepted !== true || waiverArt38Accepted !== true) {
      return NextResponse.json(
        {
          error:
            'Aby przejść do płatności, zaznacz akceptację Regulaminu oraz zgodę na natychmiastowe dostarczenie treści cyfrowych (art. 38 ust. 1 pkt 13 u.p.k.).',
        },
        { status: 400 }
      );
    }

    const isStandaloneOrderBump = Boolean(onlyOrderBump);
    let authenticatedEmailOverride = '';
    const authSession = await getSession();

    // [DRM-01] Samodzielny Order Bump (+49 zł) dostępny wyłącznie dla zalogowanych posiadaczek aktywnego kursu
    if (isStandaloneOrderBump) {
      if (!authSession?.userId || !authSession?.email) {
        return NextResponse.json(
          { error: 'Zaloguj się do Strefy Kursantki, aby dokupić Pakiet dla Taty (+49 zł).' },
          { status: 401 }
        );
      }
      authenticatedEmailOverride = authSession.email.trim().toLowerCase();
      if (!TEAM_WHITELIST_EMAILS.has(authenticatedEmailOverride)) {
        const activeEnrollment = await d1First<{ id: string; expires_at: string | null }>(
          `SELECT id, expires_at FROM enrollments
           WHERE user_id = ? AND status = 'active'
           ORDER BY created_at DESC LIMIT 1`,
          [authSession.userId]
        );
        const notExpired =
          activeEnrollment?.id &&
          (!activeEnrollment.expires_at ||
            isNaN(new Date(activeEnrollment.expires_at).getTime()) ||
            new Date(activeEnrollment.expires_at).getTime() >= Date.now());
        if (!notExpired) {
          return NextResponse.json(
            { error: 'Pakiet dodatkowy (+49 zł) jest dostępny wyłącznie dla posiadaczek aktywnego kursu głównego HappyBirth.pl.' },
            { status: 403 }
          );
        }
      }
    }

    const cleanPromo = (promoCode || '').toString().trim().toUpperCase();
    const origin = req.headers.get('origin') || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

    // [A4] Bezwzględna blokada publicznego kodu TEST (100%) na produkcji
    if (cleanPromo === 'TEST' || cleanPromo === 'TEST100' || cleanPromo === 'FREE' || cleanPromo === '100%') {
      return NextResponse.json(
        {
          error:
            'Kod testowy jest wyłączony. Możesz skorzystać z kodu rabatowego (-10%) od swojej położnej, partnera lub koleżanki.',
        },
        { status: 400 }
      );
    }

    // Wyłącznie lokalny kod deweloperski w NODE_ENV === 'development'
    if (is100PercentPromo(cleanPromo)) {
      return NextResponse.json({
        url: `${origin}/strefa?session_id=dev_local_100&payment=success`,
        sessionId: 'dev_local_100',
        success: true,
      });
    }

    const configuredDiagCode = (process.env.DIAGNOSTIC_PROMO_CODE || '').trim().toUpperCase();
    const isTeamOrLocal =
      (authSession?.email ? TEAM_WHITELIST_EMAILS.has(authSession.email.trim().toLowerCase()) : false) ||
      process.env.NODE_ENV !== 'production';
    let isDiagnosticPromo = false;
    if (configuredDiagCode.length >= 6 && cleanPromo && isTeamOrLocal) {
      const promoShaBuf = crypto.createHash('sha256').update(cleanPromo).digest();
      const expectedShaBuf = crypto.createHash('sha256').update(configuredDiagCode).digest();
      if (
        promoShaBuf.length === expectedShaBuf.length &&
        crypto.timingSafeEqual(promoShaBuf, expectedShaBuf)
      ) {
        const diagRow = await d1First<{ cnt?: number }>(
          `SELECT COUNT(*) AS cnt FROM orders WHERE promo_code = 'DIAGNOSTIC_TEST'`
        ).catch(() => null);
        isDiagnosticPromo = diagRow !== null && Number(diagRow?.cnt || 0) < 10;
      }
    }

    const isVip100 = cleanPromo === 'VIP100';
    let promoResult = validatePromoCode(cleanPromo);
    if (isDiagnosticPromo) {
      promoResult = {
        valid: true,
        code: 'DIAGNOSTIC_TEST',
        discountPercent: 0,
        basePricePln: 2,
        discountedCoursePricePln: 2,
        omnibusNotice: promoResult.omnibusNotice,
        sourceType: 'affiliate',
      };
    } else if (cleanPromo && !isVip100 && !promoResult.valid) {
      // Weryfikacja imiennych kodów partnerów i poleceń Mam w Cloudflare D1
      const aff = await d1First<{ id: string }>(
        `SELECT id FROM affiliates WHERE (UPPER(promo_code) = ? OR UPPER(ref_slug) = ?) AND status = 'active' LIMIT 1`,
        [cleanPromo, cleanPromo]
      ).catch(() => null);
      const usr = !aff?.id
        ? await d1First<{ id: string }>(
            `SELECT id FROM users WHERE UPPER(referral_code) = ? LIMIT 1`,
            [cleanPromo]
          ).catch(() => null)
        : null;
      if (aff?.id || usr?.id) {
        promoResult = {
          valid: true,
          code: cleanPromo,
          discountPercent: 10,
          basePricePln: 489,
          discountedCoursePricePln: 440.1,
          omnibusNotice: promoResult.omnibusNotice,
          sourceType: aff?.id ? 'affiliate' : 'student_referral',
        };
      }
    }

    if (cleanPromo && !isVip100 && !isDiagnosticPromo && !promoResult.valid) {
      return NextResponse.json(
        {
          error:
            promoResult.errorMessage ||
            'Podany kod rabatowy jest nieaktywny lub nieprawidłowy. Sprawdź pisownię kodu.',
        },
        { status: 400 }
      );
    }
    const shouldIncludeBumpItem = Boolean(includeOrderBump || isStandaloneOrderBump);
    const pricing = resolvePricingForCurrency(
      isDiagnosticPromo ? 'pln' : currency,
      !isDiagnosticPromo && promoResult.valid && promoResult.discountPercent === 10
    );
    const isPln = pricing.currency === 'pln';
    const activeLocale = isDiagnosticPromo ? 'pl' : (locale || pricing.stripeLocale || 'pl').toString();
    const activeCourseAmountGrosze = isDiagnosticPromo
      ? shouldIncludeBumpItem && !isStandaloneOrderBump
        ? 100
        : 200
      : isPln
        ? promoResult.valid && promoResult.discountPercent === 10
          ? 44010
          : BASE_COURSE_PRICE_GROSZE // 440,10 zł lub 489,00 zł brutto
        : pricing.activeCourseMinorUnits;
    const activeOrderBumpMinorUnits = isDiagnosticPromo
      ? isStandaloneOrderBump
        ? 200
        : 100
      : isPln
        ? ORDER_BUMP_PRICE_GROSZE // 49,00 zł brutto
        : pricing.orderBumpMinorUnits;

    // Pobierz adres IP kupującego, kraj (Cloudflare IP Country) oraz ciasteczko afiliacyjne hb_aff_ref ([D2] & [E1] & [TECH-03])
    const buyerIp =
      req.headers.get('cf-connecting-ip') ||
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      '0.0.0.0';
    const buyerCountry = (req.headers.get('cf-ipcountry') || 'PL').toUpperCase();
    const cookieRef = req.cookies.get(AFFILIATE_COOKIE_NAME)?.value || utm?.ref || '';
    const waiverTimestamp = new Date().toISOString();
    const termsSha256 = getTermsSha256Hash();

    if (!process.env.STRIPE_SECRET_KEY) {
      if (process.env.NODE_ENV !== 'production') {
        return NextResponse.json({
          url: `${origin}/strefa?payment=success&demo=true`,
          sessionId: 'demo_session_123',
        });
      }
      return NextResponse.json(
        { error: 'Brak skonfigurowanego STRIPE_SECRET_KEY w środowisku serwera.' },
        { status: 500 }
      );
    }

    const priceId = process.env.NEXT_PUBLIC_STRIPE_PRICE_ID;

    // 1. Pozycja główna: Kurs HappyBirth 489,00 zł brutto (lub 440,10 zł z kodem -10%), 18 miesięcy (548 dni) od zakupu (lub waluta międzynarodowa GBP/EUR/USD/AUD/AED)
    const mainCourseLineItem =
      priceId && !promoResult.valid && !isDiagnosticPromo && isPln
        ? { price: priceId, quantity: 1 }
        : {
            price_data: {
              currency: pricing.currency,
              product_data: {
                name: isDiagnosticPromo
                  ? 'Kurs Szkoły Rodzenia Online HappyBirth.pl (Transakcja Testowa Live)'
                  : isPln
                    ? promoResult.valid
                      ? `Kurs Szkoły Rodzenia Online HappyBirth.pl (Rabat -10%: ${promoResult.code})`
                      : 'Kurs Szkoły Rodzenia Online HappyBirth.pl (52 Lekcje 4K dla Dwojga)'
                    : promoResult.valid
                      ? `HappyBirth Online Antenatal & Childbirth Course (52 4K Lessons · -10%: ${promoResult.code})`
                      : 'HappyBirth Online Antenatal & Childbirth Course (52 4K Lessons for Two)',
                description: isPln
                  ? 'Dostęp na 18 miesięcy (548 dni) od momentu zakupu dla dwojga: 52 lekcje 4K w 8 modułach (288 min), Notatnik Rodzica PDF i checklisty.'
                  : '18-month (548 days) full access for both parents: 52 4K VOD lessons (288 min), Interactive Birth Plan, Contraction Timer & Partner Toolkit PDF.',
                tax_code: 'txcd_10000000',
              },
              unit_amount: activeCourseAmountGrosze,
              tax_behavior: 'inclusive' as const,
            },
            quantity: 1,
          };

    const lineItems: any[] = isStandaloneOrderBump ? [] : [mainCourseLineItem];

    // 2. [B3] Jednoklikowy dodatek w koszyku lub samodzielny Post-Purchase Upsell w Strefie (Order Bump +49,00 zł brutto / £15 / €17 / $27) z edycją krajową
    const requestedEditionKey = String(body.orderBumpEdition || utm?.order_bump_edition || 'pl')
      .trim()
      .toLowerCase();
    const matchedBumpEdition =
      ORDER_BUMP_GLOBAL_CATALOG[requestedEditionKey] || ORDER_BUMP_GLOBAL_CATALOG.pl;

    if (shouldIncludeBumpItem) {
      lineItems.push({
        price_data: {
          currency: pricing.currency,
          product_data: {
            name:
              requestedEditionKey !== 'pl'
                ? `${matchedBumpEdition.title} (${matchedBumpEdition.targetMarket})`
                : isPln
                  ? 'Pakiet Dokumentów Szpitalnych i Kart na Porodówkę dla Taty (Edycja Polska MZ 2026)'
                  : matchedBumpEdition.title,
            description:
              requestedEditionKey !== 'pl'
                ? matchedBumpEdition.description
                : isPln
                  ? 'Dodatek komplementarny (Order Bump): 4 karty dla Taty, matryca B.R.A.I.N., protokół siary (37 tyg.) i system 3 reklamówek PDF.'
                  : matchedBumpEdition.description,
            tax_code: 'txcd_10000000',
          },
          unit_amount: activeOrderBumpMinorUnits,
          tax_behavior: 'inclusive' as const,
        },
        quantity: 1,
      });
    }

    // [D2] Reguła Nadrzędności Kodu nad linkiem ?ref= oraz [E1] Rejestr dowodowy w metadanych
    const metadata: Record<string, string> = {
      courseId,
      platform: 'HappyBirth',
      category: 'Education / E-learning Course',
      mcc: '8299',
      access_duration_days: '548',
      access_duration_months: '18',
      currency: pricing.currency.toUpperCase(),
      locale: activeLocale,
      buyer_country: buyerCountry,
      order_bump_included: shouldIncludeBumpItem ? 'true' : 'false',
      only_order_bump: isStandaloneOrderBump ? 'true' : 'false',
      order_bump_edition: matchedBumpEdition.editionKey,
      promo_code: isDiagnosticPromo
        ? 'DIAGNOSTIC_TEST'
        : promoResult.valid && !isStandaloneOrderBump
          ? promoResult.code
          : '',
      promo_source_type: isDiagnosticPromo
        ? 'diagnostic_test'
        : promoResult.valid && !isStandaloneOrderBump
          ? promoResult.sourceType
          : 'none',
      affiliate_ref_cookie: isStandaloneOrderBump || isDiagnosticPromo ? '' : String(cookieRef).slice(0, 80),
      attribution_priority: isDiagnosticPromo
        ? 'diagnostic_test'
        : isStandaloneOrderBump
          ? 'post_purchase_upsell'
          : promoResult.valid
            ? 'promo_code'
            : cookieRef
              ? 'ref_cookie'
              : 'direct',
      waiver_art38_accepted: 'true',
      waiver_art38_timestamp: waiverTimestamp,
      buyer_ip: String(buyerIp).slice(0, 64),
      terms_sha256: termsSha256,
      waiver_checkbox_text: CHECKBOX_2_ART38_WAIVER_TEXT.slice(0, 480),
    };

    if (utm && typeof utm === 'object') {
      if (utm.utm_source) metadata.utm_source = String(utm.utm_source).slice(0, 100);
      if (utm.utm_medium) metadata.utm_medium = String(utm.utm_medium).slice(0, 100);
      if (utm.utm_campaign) metadata.utm_campaign = String(utm.utm_campaign).slice(0, 100);
      if (utm.utm_content) metadata.utm_content = String(utm.utm_content).slice(0, 100);
      if (utm.ad_id) metadata.ad_id = String(utm.ad_id).slice(0, 100);
      if (utm.ref) metadata.ref = String(utm.ref).slice(0, 100);
      if (utm.fbclid) metadata.fbclid = String(utm.fbclid).slice(0, 100);
    }

    const sessionParams: any = {
      mode: 'payment',
      line_items: lineItems,
      metadata,
      locale: activeLocale,
      success_url: `${origin}/strefa?session_id={CHECKOUT_SESSION_ID}&payment=success`,
      cancel_url: isStandaloneOrderBump ? `${origin}/strefa` : `${origin}/#cena`,
    };

    if (isVip100) {
      const promoLookupRes = await fetch(
        'https://api.stripe.com/v1/promotion_codes?code=VIP100&active=true&limit=1',
        {
          headers: {
            Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
            'Stripe-Version': '2024-06-20',
          },
        }
      );
      const promoLookupData: any = await promoLookupRes.json();
      const foundPromo = promoLookupData?.data?.[0];
      if (
        !foundPromo ||
        !foundPromo.active ||
        (foundPromo.max_redemptions && (foundPromo.times_redeemed || 0) >= foundPromo.max_redemptions)
      ) {
        return NextResponse.json(
          { error: 'Kod rabatowy VIP100 wykorzystał już maksymalny limit 10 użyć.' },
          { status: 400 }
        );
      }
      sessionParams.discounts = [{ promotion_code: foundPromo.id }];
    } else {
      sessionParams.allow_promotion_codes = false;
    }

    if (authenticatedEmailOverride) {
      sessionParams.customer_email = authenticatedEmailOverride;
    } else if (email && typeof email === 'string' && email.includes('@')) {
      sessionParams.customer_email = email.trim();
    }

    const session = await stripe.checkout.sessions.create(sessionParams);

    return NextResponse.json({
      url: session.url,
      sessionId: session.id,
      currency: pricing.currency.toUpperCase(),
      amountGrossGrosze: isStandaloneOrderBump
        ? activeOrderBumpMinorUnits
        : activeCourseAmountGrosze + (shouldIncludeBumpItem ? activeOrderBumpMinorUnits : 0),
    });
  } catch (error: any) {
    console.error('Błąd podczas tworzenia sesji Stripe Checkout:', error);
    return NextResponse.json(
      { error: error.message || 'Wystąpił błąd przy inicjalizacji płatności Stripe.' },
      { status: 500 }
    );
  }
}
