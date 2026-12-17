// Cloudflare Pages Functions - Native Edge Middleware
// Wymusza twardą separację subdomen (strefa.happybirth.pl, partnerzy.happybirth.pl, afiliacja.happybirth.pl),
// chroni płatne lekcje wideo za Paywallem sesyjnym HMAC-SHA256,
// dodaje nagłówki bezpieczeństwa OWASP, blokuje boty reklamowe Meta/Google przed skanowaniem strefy medycznej
// i afiliacji ([E5] & Zero-Burn Guardrails) oraz obsługuje 30-dniowe ciasteczko afiliacyjne hb_aff_ref ([D2]).

import {
  getEdgeSession,
  hasActiveCourseEntitlementD1,
  isTeamWhitelistedEmail,
  isLocalDevRequest,
} from './_shared/session';

interface PagesContext {
  request: Request;
  next: (input?: Request | string, init?: RequestInit) => Promise<Response>;
  env: {
    DB?: any;
    SESSION_SECRET?: string;
    ASSETS: {
      fetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
    };
  };
}

const AFFILIATE_COOKIE_MAX_AGE = 30 * 24 * 60 * 60; // 30 dni
const AD_BOT_REGEX = /Facebot|facebookexternalhit|Meta-ExternalAgent|AdsBot-Google|Mediapartners-Google|Bytespider|TikTok/i;
const FREE_PREVIEW_LESSONS = new Set(['lekcja-01', 'lekcja-06', 'lekcja-26', 'lekcja-40']);

function withSecurityAndTrackingHeaders(
  response: Response,
  options: { refParam?: string | null; noIndex?: boolean; allowAffiliateCookie?: boolean }
): Response {
  const newHeaders = new Headers(response.headers);

  // Enterprise OWASP Security Headers
  newHeaders.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  newHeaders.set('X-Content-Type-Options', 'nosniff');
  newHeaders.set('X-Frame-Options', 'SAMEORIGIN');
  newHeaders.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  newHeaders.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), interest-cohort=()');

  if (options.noIndex) {
    newHeaders.set('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet');
  }

  if (
    options.allowAffiliateCookie !== false &&
    options.refParam &&
    /^[a-zA-Z0-9_-]{2,40}$/.test(options.refParam)
  ) {
    newHeaders.append(
      'Set-Cookie',
      `hb_aff_ref=${encodeURIComponent(options.refParam.trim())}; Max-Age=${AFFILIATE_COOKIE_MAX_AGE}; Path=/; HttpOnly; Secure; SameSite=Lax`
    );
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: newHeaders,
  });
}

function isProtectedPaidLessonPath(pathname: string): boolean {
  // lekcja-01, lekcja-06, lekcja-26 i lekcja-40 są otwartymi lekcjami pokazowymi; pozostałe lekcje wymagają aktywnej sesji kursantki
  const clean = pathname.replace(/\.(html|txt)$/i, '');
  const m = clean.match(/^\/(?:strefa\/)?lekcja\/(lekcja-\d+)/);
  if (!m) return false;
  return !FREE_PREVIEW_LESSONS.has(m[1]);
}

const STATIC_ASSET_EXT_REGEX =
  /\.(css|js|mjs|map|png|jpg|jpeg|gif|svg|webp|avif|ico|woff|woff2|ttf|otf|eot|vtt|mp4|webm|pdf|json|xml|webmanifest)$/i;

function notFoundResponse(): Response {
  return new Response('404 Not Found', {
    status: 404,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'X-Robots-Tag': 'noindex, nofollow, noarchive, nosnippet',
      'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

function redirectToStrefaLogin(redirectTarget: string): Response {
  return new Response(null, {
    status: 302,
    headers: {
      Location: `https://strefa.happybirth.pl/login?redirect=${encodeURIComponent(redirectTarget)}`,
      'X-Robots-Tag': 'noindex, nofollow, noarchive, nosnippet',
      'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
      'Cache-Control': 'no-store',
    },
  });
}

export async function onRequest(context: PagesContext): Promise<Response> {
  const url = new URL(context.request.url);
  const host = (context.request.headers.get('host') || '').toLowerCase();
  const userAgent = context.request.headers.get('user-agent') || '';
  const cookieHeader = context.request.headers.get('cookie') || '';
  const allowAffiliateCookie = !/(?:^|;\s*)hb_cookie_consent=essential(?:;|$)/.test(cookieHeader);
  const refParam =
    url.searchParams.get('ref') ||
    url.searchParams.get('poleca') ||
    url.searchParams.get('kod') ||
    url.searchParams.get('promo');
  const isAdBot = AD_BOT_REGEX.test(userAgent);

  // Znormalizowana ścieżka bez przyrostków eksportu statycznego Next.js (.html / .txt RSC)
  const cleanPath = (url.pathname.replace(/\.(html|txt)$/i, '') || '/').replace(/\/+$/, '') || '/';

  // 0a. Blokada indeksacji subdomen (strefa., partnerzy., afiliacja.) w robots.txt (Ship Gate B3)
  if (
    url.pathname === '/robots.txt' &&
    (host.startsWith('strefa.') || host.startsWith('partnerzy.') || host.startsWith('afiliacja.'))
  ) {
    return withSecurityAndTrackingHeaders(
      new Response('User-agent: *\nDisallow: /\n', {
        status: 200,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'public, max-age=3600',
        },
      }),
      { noIndex: true, allowAffiliateCookie: false }
    );
  }

  // 0. DRM Gate dla płatnych materiałów HTML w /materialy/*
  if (url.pathname.startsWith('/materialy/')) {
    if (isAdBot) {
      return notFoundResponse();
    }
    const lowerMatPath = url.pathname.toLowerCase();

    if (lowerMatPath === '/materialy/pakiet-kart-sytuacyjnych-dla-taty-happybirth.html') {
      const session = await getEdgeSession(context.request, context.env);
      let authorized = false;
      if (session?.email) {
        const cleanEmail = session.email.trim().toLowerCase();
        if (isTeamWhitelistedEmail(cleanEmail)) {
          authorized = true;
        } else if (context.env.DB) {
          try {
            const row = await context.env.DB.prepare(
              `SELECT e.id
               FROM enrollments e
               LEFT JOIN users u ON u.id = e.user_id
               WHERE (e.user_id = ? OR LOWER(u.email) = ?)
                 AND e.status = 'active'
                 AND (e.expires_at IS NULL OR datetime(e.expires_at) > datetime('now'))
                 AND e.order_bump_included = 1
               LIMIT 1`
            )
              .bind(session.userId, cleanEmail)
              .first();
            authorized = Boolean(row?.id);
          } catch {
            authorized = false;
          }
        }
      }
      if (!authorized) {
        return withSecurityAndTrackingHeaders(
          new Response(
            `<!DOCTYPE html><html lang="pl"><head><meta charset="utf-8"/><meta name="robots" content="noindex,nofollow"/><title>Brak dostępu · HappyBirth.pl</title></head><body style="font-family:sans-serif;background:#FBF8F4;color:#1A1512;padding:48px 20px;text-align:center;"><h2>Materiał wyłącznie dla posiadaczy Pakietu Kart Sytuacyjnych dla Taty</h2><p style="color:#544A44;max-width:480px;margin:12px auto 24px;">Zaloguj się do Strefy Kursantki na koncie z aktywnym Order Bumpem (+49 zł), aby pobrać karty.</p><a href="https://strefa.happybirth.pl/partner" style="display:inline-block;background:#DA0271;color:#fff;padding:12px 24px;border-radius:999px;text-decoration:none;font-weight:bold;">Przejdź do Strefy Partnera →</a></body></html>`,
            {
              status: 403,
              headers: {
                'Content-Type': 'text/html; charset=utf-8',
                'Cache-Control': 'no-store',
              },
            }
          ),
          { noIndex: true, allowAffiliateCookie: false }
        );
      }
    }

    if (
      lowerMatPath === '/materialy/szybkie-i-odzywcze-obiady-15-min-happybirth.html' ||
      lowerMatPath === '/materialy/teczka-urzedowa-i-sen-noworodka-happybirth.html' ||
      lowerMatPath === '/materialy/atlas-rozszerzania-diety-100-produktow-happybirth.html'
    ) {
      const session = await getEdgeSession(context.request, context.env);
      let isTeam = false;
      let referralCount = 0;

      if (session?.email) {
        const cleanEmail = session.email.trim().toLowerCase();
        if (isTeamWhitelistedEmail(cleanEmail)) {
          isTeam = true;
        } else if (context.env.DB) {
          try {
            const countRow = await context.env.DB.prepare(
              `SELECT COUNT(*) AS cnt
               FROM student_referrals sr
               LEFT JOIN users u ON u.id = sr.referrer_user_id
               WHERE (sr.referrer_user_id = ? OR LOWER(u.email) = ?)
                 AND sr.reward_unlocked = 1`
            )
              .bind(session.userId, cleanEmail)
              .first();
            referralCount = Number(countRow?.cnt || 0);
          } catch {
            referralCount = 0;
          }
        }
      }

      if (
        lowerMatPath === '/materialy/szybkie-i-odzywcze-obiady-15-min-happybirth.html' &&
        !isTeam &&
        referralCount < 1
      ) {
        return withSecurityAndTrackingHeaders(
          new Response(null, {
            status: 302,
            headers: {
              Location: `${url.origin}/materialy/podglad-obiady-15-min-happybirth.html`,
              'Cache-Control': 'no-store',
            },
          }),
          { noIndex: true, allowAffiliateCookie: false }
        );
      }

      if (
        lowerMatPath === '/materialy/teczka-urzedowa-i-sen-noworodka-happybirth.html' &&
        !isTeam &&
        referralCount < 2
      ) {
        return withSecurityAndTrackingHeaders(
          new Response(
            `<!DOCTYPE html><html lang="pl"><head><meta charset="utf-8"/><meta name="robots" content="noindex,nofollow"/><title>Próg 2 Programu Poleceń · HappyBirth.pl</title></head><body style="font-family:sans-serif;background:#FBF8F4;color:#1A1512;padding:48px 20px;text-align:center;"><h2>Interaktywna Teczka Urzędowa i Przewodnik Snu Noworodka</h2><p style="color:#544A44;max-width:500px;margin:12px auto 24px;">Ten pakiet odblokowuje się automatycznie po <strong>2 skutecznych poleceniach kursu</strong> Twoim kodem MAMA w Strefie Kursantki.</p><a href="https://strefa.happybirth.pl/#polec-kolezance" style="display:inline-block;background:#DA0271;color:#fff;padding:12px 24px;border-radius:999px;text-decoration:none;font-weight:bold;">Przejdź do Boksu Poleceń →</a></body></html>`,
            {
              status: 403,
              headers: {
                'Content-Type': 'text/html; charset=utf-8',
                'Cache-Control': 'no-store',
              },
            }
          ),
          { noIndex: true, allowAffiliateCookie: false }
        );
      }

      if (
        lowerMatPath === '/materialy/atlas-rozszerzania-diety-100-produktow-happybirth.html' &&
        !isTeam &&
        referralCount < 3
      ) {
        return withSecurityAndTrackingHeaders(
          new Response(
            `<!DOCTYPE html><html lang="pl"><head><meta charset="utf-8"/><meta name="robots" content="noindex,nofollow"/><title>Próg 3 Programu Poleceń · HappyBirth.pl</title></head><body style="font-family:sans-serif;background:#FBF8F4;color:#1A1512;padding:48px 20px;text-align:center;"><h2>Wielki Atlas Rozszerzania Diety BLW (100 Pierwszych Smaków)</h2><p style="color:#544A44;max-width:500px;margin:12px auto 24px;">Ten pakiet VIP odblokowuje się automatycznie po <strong>3 skutecznych poleceniach kursu</strong> Twoim kodem MAMA w Strefie Kursantki.</p><a href="https://strefa.happybirth.pl/#polec-kolezance" style="display:inline-block;background:#DA0271;color:#fff;padding:12px 24px;border-radius:999px;text-decoration:none;font-weight:bold;">Przejdź do Boksu Poleceń →</a></body></html>`,
            {
              status: 403,
              headers: {
                'Content-Type': 'text/html; charset=utf-8',
                'Cache-Control': 'no-store',
              },
            }
          ),
          { noIndex: true, allowAffiliateCookie: false }
        );
      }
    }

    const res = await context.next();
    return withSecurityAndTrackingHeaders(res, { noIndex: true, allowAffiliateCookie });
  }

  // 1. Przepuść bez zmian wyłącznie prawdziwe zasoby statyczne (CSS/JS/obrazy/fonty), SEO/GEO txt oraz endpointy API
  if (
    url.pathname.startsWith('/api') ||
    url.pathname.startsWith('/_next') ||
    url.pathname.startsWith('/favicon') ||
    url.pathname === '/robots.txt' ||
    url.pathname === '/llms.txt' ||
    url.pathname === '/llms-full.txt' ||
    STATIC_ASSET_EXT_REGEX.test(url.pathname)
  ) {
    const res = await context.next();
    return withSecurityAndTrackingHeaders(res, { noIndex: false, allowAffiliateCookie });
  }

  // 2. SUBDOMENA B2B: partnerzy.happybirth.pl (wyłącznie strona B2B na root '/', zero podstron /afiliacja lub /strefa)
  if (host.startsWith('partnerzy.')) {
    if (isAdBot) {
      return new Response('Access restricted for ad crawlers.', {
        status: 403,
        headers: {
          'X-Robots-Tag': 'noindex, nofollow, noarchive, nosnippet',
          'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }
    if (cleanPath === '/' || cleanPath === '/partnerzy') {
      const targetUrl = new URL(url.toString());
      targetUrl.pathname = url.pathname.endsWith('.txt') ? '/partnerzy.txt' : '/partnerzy';
      const res = await context.env.ASSETS.fetch(targetUrl);
      return withSecurityAndTrackingHeaders(res, { refParam, noIndex: true, allowAffiliateCookie });
    }
    return notFoundResponse();
  }

  // 3. SUBDOMENA AFILIACJI: afiliacja.happybirth.pl (wyłącznie strona afiliacyjna na root '/', zero podstron /partnerzy lub /strefa)
  if (host.startsWith('afiliacja.')) {
    if (isAdBot) {
      return new Response('Access restricted for ad crawlers.', {
        status: 403,
        headers: {
          'X-Robots-Tag': 'noindex, nofollow, noarchive, nosnippet',
          'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }
    if (cleanPath === '/' || cleanPath === '/afiliacja' || cleanPath === '/panel' || cleanPath === '/kokpit' || cleanPath === '/login') {
      const targetUrl = new URL(url.toString());
      targetUrl.pathname = url.pathname.endsWith('.txt') ? '/afiliacja.txt' : '/afiliacja';
      const res = await context.env.ASSETS.fetch(targetUrl);
      return withSecurityAndTrackingHeaders(res, { refParam, noIndex: true, allowAffiliateCookie });
    }
    return notFoundResponse();
  }

  // 4. SUBDOMENA KURSANTKI: strefa.happybirth.pl
  if (host.startsWith('strefa.')) {
    if (isAdBot) {
      return new Response('Medical student area restricted for ad crawlers.', {
        status: 403,
        headers: {
          'X-Robots-Tag': 'noindex, nofollow, noarchive, nosnippet',
          'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }

    if (cleanPath.startsWith('/afiliacja') || cleanPath.startsWith('/partnerzy')) {
      return notFoundResponse();
    }

    // Paywall na poziomie Edge + D1 dla całej Strefy Kursantki (z wyjątkiem logowania, 4 lekcji pokazowych i powrotu ze Stripe)
    const subPath = cleanPath.replace(/^\/strefa/, '') || '/';
    const isLoginRoute = subPath === '/login' || subPath === '/auth/callback';
    const isFreeLessonRoute =
      /^\/lekcja\/(lekcja-\d+)$/.test(subPath) && FREE_PREVIEW_LESSONS.has(subPath.split('/')[2]);
    const rawStripeSessionId = (url.searchParams.get('session_id') || '').trim();
    const isPostStripeReturn = subPath === '/' && rawStripeSessionId.startsWith('cs_');

    if (!isLoginRoute && !isFreeLessonRoute && !isPostStripeReturn) {
      const session = await getEdgeSession(context.request, context.env);
      const isLocalDev = isLocalDevRequest(context.request);
      const entitled = session
        ? await hasActiveCourseEntitlementD1(context.env.DB, session.userId, session.email, isLocalDev)
        : false;

      if (!session || !entitled) {
        return redirectToStrefaLogin(`${subPath}${url.search}`);
      }
    }

    let targetUrl = url;
    if (!url.pathname.startsWith('/strefa') && !url.pathname.startsWith('/auth/')) {
      targetUrl = new URL(url.toString());
      targetUrl.pathname = `/strefa${url.pathname === '/' ? '' : url.pathname}`;
    }
    const response = await context.env.ASSETS.fetch(targetUrl);
    return withSecurityAndTrackingHeaders(response, { noIndex: true });
  }

  // 5. DOMENA GŁÓWNA PRODUKCYJNA (happybirth.pl / www.happybirth.pl / *.pages.dev):
  //    Obsługa czystych linków marketingowych /poleca/<slug> oraz /kod/<kod> (np. happybirth.pl/poleca/spokoj-kasia)
  const vanityMatch = cleanPath.match(/^\/(?:poleca|kod)\/([a-zA-Z0-9_-]{2,40})$/i);
  if (vanityMatch) {
    const rawToken = vanityMatch[1];
    const upperCode = rawToken.toUpperCase();
    const lowerSlug = rawToken.toLowerCase();
    const redirectTarget = new URL(url.toString());
    redirectTarget.pathname = '/';
    redirectTarget.searchParams.set('kod', upperCode);
    redirectTarget.searchParams.set('poleca', lowerSlug);
    const redirectRes = new Response(null, {
      status: 302,
      headers: {
        Location: `${redirectTarget.origin}/?kod=${encodeURIComponent(upperCode)}&poleca=${encodeURIComponent(lowerSlug)}#cena`,
      },
    });
    return withSecurityAndTrackingHeaders(redirectRes, { refParam: lowerSlug, noIndex: true, allowAffiliateCookie });
  }

  //    Twarda separacja: podstrony /afiliacja, /partnerzy, /marketing, /challenge NIE ISTNIEJĄ na domenie głównej (404 Not Found).
  const isMainProdHost = !host.includes('localhost') && !host.includes('127.0.0.1');
  const studentRoutes = ['/lekcje', '/lekcja', '/apteczka', '/licznik', '/partner', '/login', '/standard-medyczny', '/wiedza'];
  const isStudentShortRoute = studentRoutes.some(
    (route) => cleanPath === route || cleanPath.startsWith(`${route}/`)
  );
  const isStrefaPath = cleanPath === '/strefa' || cleanPath.startsWith('/strefa/');
  const isPartnerzyPath = cleanPath === '/partnerzy' || cleanPath.startsWith('/partnerzy/');
  const isAfiliacjaPath = cleanPath === '/afiliacja' || cleanPath.startsWith('/afiliacja/');
  const isLegacyInternalPath =
    cleanPath === '/marketing' ||
    cleanPath.startsWith('/marketing/') ||
    cleanPath === '/challenge';

  if (isLegacyInternalPath) {
    return notFoundResponse();
  }

  if (isMainProdHost) {
    // Całkowita blokada podstron /afiliacja i /partnerzy na domenie głównej happybirth.pl
    if (isAfiliacjaPath || isPartnerzyPath) {
      return notFoundResponse();
    }

    if (isStrefaPath || isStudentShortRoute) {
      if (isAdBot) {
        return notFoundResponse();
      }
      const cleanSubpath = isStrefaPath
        ? cleanPath.replace(/^\/strefa/, '') || '/'
        : cleanPath;
      return new Response(null, {
        status: 301,
        headers: {
          Location: `https://strefa.happybirth.pl${cleanSubpath}${url.search}`,
          'X-Robots-Tag': 'noindex, nofollow, noarchive, nosnippet',
          'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
        },
      });
    }
  }

  // Fallback wyłącznie dla lokalnego środowiska podglądowego (localhost)
  if (isStrefaPath || isStudentShortRoute || isPartnerzyPath || isAfiliacjaPath) {
    if (isAdBot) {
      return notFoundResponse();
    }
    if (isStudentShortRoute) {
      const targetUrl = new URL(url.toString());
      targetUrl.pathname = `/strefa${url.pathname}`;
      const res = await context.env.ASSETS.fetch(targetUrl);
      return withSecurityAndTrackingHeaders(res, { noIndex: true });
    }
    const res = await context.next();
    return withSecurityAndTrackingHeaders(res, { refParam, noIndex: true, allowAffiliateCookie });
  }

  const res = await context.next();
  return withSecurityAndTrackingHeaders(res, { refParam, noIndex: false, allowAffiliateCookie });
}
