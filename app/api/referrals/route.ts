import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { d1First, d1Run } from '@/lib/d1';
import { generateMotherReferralCode } from '@/lib/brand-codes';
import { buildDigitalTiers } from '@/lib/referral-tiers';

export const runtime = 'nodejs';

/**
 * [C4] Boks Poleceń w Panelu Kursantki — 3-Stopniowy Ekosystem Produktów Cyfrowych za Polecenia
 * Zero prowizji pieniężnej (0% tarcia podatkowego), natychmiastowe (0 dni czekania) odblokowanie prezentów PDF/HTML.
 */
export async function GET() {
  try {
    const session = await getSession();
    if (!session?.userId) {
      const defaultCode = 'MAMA-2026';
      return NextResponse.json(
        {
          referralCode: defaultCode,
          shareUrl: `https://happybirth.pl/?kod=${defaultCode}`,
          friendDiscountPercent: 10,
          friendDiscountedPricePln: '440,10 zł',
          referralsCount: 0,
          rewardUnlocked: false,
          bonusUnlocked: false,
          bonusTitle:
            'Szybkie i Odżywcze Obiady w 15 Minut dla Przyszłej Mamy i w Czasie Laktacji (E-book PDF)',
          bonusPdfUrl: '/materialy/podglad-obiady-15-min-happybirth.html',
          tiers: buildDigitalTiers(0),
          shareMessage: `Z moim kodem ${defaultCode} masz 10% zniżki (440,10 zł zamiast 489,00 zł) na szkołę rodzenia online HappyBirth.pl, a ja otrzymam w prezencie pakiet e-booków i plannerów dla mamy #współpraca https://happybirth.pl/?kod=${defaultCode}`,
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const cleanEmail = String(session.email || '').trim().toLowerCase();
    const user = await d1First<{ id: string; full_name: string | null; referral_code: string | null }>(
      'SELECT id, full_name, referral_code FROM users WHERE id = ? OR LOWER(email) = ? LIMIT 1',
      [session.userId, cleanEmail]
    );
    const effectiveUserId = user?.id || session.userId;

    let code = user?.referral_code || '';
    if (!code || /^MAMA-[A-F0-9]{4}$/i.test(code)) {
      const baseMotherCode = generateMotherReferralCode(user?.full_name, cleanEmail);
      const taken = await d1First<{ id: string }>(
        'SELECT id FROM users WHERE UPPER(referral_code) = ? AND LOWER(email) != ? LIMIT 1',
        [baseMotherCode, cleanEmail]
      ).catch(() => null);
      code = taken?.id
        ? generateMotherReferralCode(user?.full_name, cleanEmail, 10)
        : baseMotherCode;
      await d1Run('UPDATE users SET referral_code = ? WHERE id = ? OR LOWER(email) = ?', [
        code,
        effectiveUserId,
        cleanEmail,
      ]);
    }

    const stats = await d1First<{ cnt?: number }>(
      `SELECT COUNT(*) AS cnt
       FROM student_referrals
       WHERE (referrer_user_id = ? OR UPPER(referrer_code) = UPPER(?)) AND reward_unlocked = 1`,
      [effectiveUserId, code]
    );

    const count = Number(stats?.cnt || 0);
    const rewardUnlocked = count > 0;

    return NextResponse.json(
      {
        referralCode: code,
        shareUrl: `https://happybirth.pl/?kod=${code}`,
        friendDiscountPercent: 10,
        friendDiscountedPricePln: '440,10 zł',
        referralsCount: count,
        rewardUnlocked,
        bonusUnlocked: rewardUnlocked,
        bonusTitle:
          'Szybkie i Odżywcze Obiady w 15 Minut dla Przyszłej Mamy i w Czasie Laktacji (E-book PDF)',
        bonusPdfUrl: rewardUnlocked
          ? '/materialy/szybkie-i-odzywcze-obiady-15-min-happybirth.html'
          : '/materialy/podglad-obiady-15-min-happybirth.html',
        tiers: buildDigitalTiers(count),
        shareMessage: `Z moim kodem ${code} masz 10% zniżki (440,10 zł zamiast 489,00 zł) na szkołę rodzenia online HappyBirth.pl, a ja otrzymam w prezencie pakiet e-booków i plannerów dla mamy #współpraca https://happybirth.pl/?kod=${code}`,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('Błąd pobierania danych poleceń [C4]:', err);
    return NextResponse.json({ error: 'Błąd serwera' }, { status: 500 });
  }
}
