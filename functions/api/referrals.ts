import { getEdgeSession } from '../_shared/session';
import { generateMotherReferralCode } from '../../lib/brand-codes';
import { buildDigitalTiers } from '../../lib/referral-tiers';

interface Env {
  DB?: any;
  SESSION_SECRET?: string;
}

export async function onRequestGet(context: { request: Request; env: Env }): Promise<Response> {
  const { request, env } = context;
  const session = await getEdgeSession(request, env);

  let referralCode = 'MAMA-2026';
  let referralsCount = 0;
  let rewardUnlocked = false;

  if (session && env.DB) {
    try {
      const cleanEmail = String(session.email || '').trim().toLowerCase();
      const userRow = await env.DB.prepare(
        'SELECT id, full_name, referral_code FROM users WHERE id = ? OR LOWER(email) = ? LIMIT 1'
      )
        .bind(session.userId, cleanEmail)
        .first();
      const effectiveUserId = userRow?.id || session.userId;

      if (userRow?.referral_code && !/^MAMA-[A-F0-9]{4}$/i.test(userRow.referral_code)) {
        referralCode = userRow.referral_code;
      } else {
        const baseMotherCode = generateMotherReferralCode(userRow?.full_name, cleanEmail);
        const taken = await env.DB.prepare('SELECT id FROM users WHERE UPPER(referral_code) = ? AND LOWER(email) != ? LIMIT 1')
          .bind(baseMotherCode, cleanEmail)
          .first()
          .catch(() => null);
        referralCode = taken?.id
          ? generateMotherReferralCode(userRow?.full_name, cleanEmail, 10)
          : baseMotherCode;
        await env.DB.prepare('UPDATE users SET referral_code = ? WHERE id = ? OR LOWER(email) = ?')
          .bind(referralCode, effectiveUserId, cleanEmail)
          .run();
      }

      const stats = await env.DB.prepare(
        `SELECT COUNT(*) as cnt
         FROM student_referrals
         WHERE (referrer_user_id = ? OR UPPER(referrer_code) = UPPER(?)) AND reward_unlocked = 1`
      )
        .bind(effectiveUserId, referralCode)
        .first();

      referralsCount = Number(stats?.cnt || 0);
      rewardUnlocked = referralsCount > 0;
    } catch {
      // Fallback
    }
  }

  return new Response(
    JSON.stringify({
      referralCode,
      shareUrl: `https://happybirth.pl/?kod=${referralCode}`,
      friendDiscountPercent: 10,
      friendDiscountedPricePln: '440,10 zł',
      rewardUnlocked,
      bonusUnlocked: rewardUnlocked,
      referralsCount,
      bonusPdfUrl: rewardUnlocked
        ? '/materialy/szybkie-i-odzywcze-obiady-15-min-happybirth.html'
        : '/materialy/podglad-obiady-15-min-happybirth.html',
      bonusTitle:
        'Szybkie i Odżywcze Obiady w 15 Minut dla Przyszłej Mamy i w Czasie Laktacji (E-book PDF)',
      tiers: buildDigitalTiers(referralsCount),
      shareMessage: `Z moim kodem ${referralCode} masz 10% zniżki (440,10 zł zamiast 489,00 zł) na szkołę rodzenia online HappyBirth.pl, a ja otrzymam w prezencie pakiet e-booków i plannerów dla mamy #współpraca https://happybirth.pl/?kod=${referralCode}`,
    }),
    { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
  );
}
