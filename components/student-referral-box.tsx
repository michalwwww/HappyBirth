'use client';

import React, { useState, useEffect } from 'react';
import { Gift, Copy, Check, Download, Sparkles, Heart, Users, Lock, Award } from 'lucide-react';
import { buildDigitalTiers, type ReferralDigitalTier } from '@/lib/referral-tiers';

const DEFAULT_DIGITAL_TIERS: ReferralDigitalTier[] = buildDigitalTiers(0);

/**
 * [C4] Wbudowany Boks Poleceń Koleżance w Panelu Mamy (Kursantki)
 * - 3-stopniowy ekosystem produktów cyfrowych za polecenia (0% tarcia podatkowego)
 * - Koleżanka otrzymuje 10% zniżki (440,10 zł zamiast 489,00 zł)
 * - Natychmiastowe (0 dni czekania) odblokowanie prezentów po opłaceniu kursu przez koleżankę
 * - Przycisk kopiujący wiadomość zawiera oznaczenie #współpraca zgodne z wytycznymi UOKiK
 */
export function StudentReferralBox() {
  const [referralCode, setReferralCode] = useState('MAMA-2026');
  const [referralsCount, setReferralsCount] = useState(0);
  const [tiers, setTiers] = useState<ReferralDigitalTier[]>(DEFAULT_DIGITAL_TIERS);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch('/api/referrals')
      .then((res) => res.json())
      .then((data) => {
        if (data?.referralCode) setReferralCode(data.referralCode);
        if (typeof data?.referralsCount === 'number') setReferralsCount(data.referralsCount);
        if (Array.isArray(data?.tiers) && data.tiers.length > 0) {
          setTiers(data.tiers);
        }
      })
      .catch(() => {});
  }, []);

  const shareText = `Z moim kodem ${referralCode} masz 10% zniżki (440,10 zł zamiast 489,00 zł) na szkołę rodzenia online HappyBirth.pl, a ja otrzymam w prezencie pakiet e-booków i plannerów dla mamy #współpraca https://happybirth.pl/?kod=${referralCode}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 3500);
    } catch {
      setCopied(true);
      setTimeout(() => setCopied(false), 3500);
    }
  };

  const progressPercent = Math.min(100, Math.round((referralsCount / 3) * 100));

  return (
    <section
      id="polec-kolezance"
      className="rounded-3xl border border-[color:var(--hb-linia)] bg-gradient-to-br from-[color:var(--hb-karta)] via-[#FBF2F2] to-[color:var(--hb-papier)] dark:from-[color:var(--hb-noc2)] dark:via-[color:var(--hb-papier)] dark:to-[color:var(--hb-papier)] p-6 sm:p-8 shadow-sm space-y-6"
    >
      {/* Nagłówek */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[color:var(--hb-linia)] pb-5">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[color:var(--hb-p1l)] text-[color:var(--hb-mag-t)] text-xs font-bold">
            <Gift className="w-3.5 h-3.5" />
            <span>Program Poleceń Mam: Zniżka -10% + 3 Prezenty Cyfrowe (Wartość 366 zł)</span>
          </div>
          <h3 className="font-brand-display text-xl sm:text-2xl font-bold text-[color:var(--hb-ink)]">
            Podaruj koleżankom 10% zniżki i odblokuj całą kolekcję narzędzi dla rodziców
          </h3>
          <p className="text-xs sm:text-sm text-[color:var(--hb-ink2)] max-w-3xl leading-relaxed">
            Z Twoim kodem każda koleżanka kupuje kurs za <strong>440,10 zł zamiast 489,00 zł (-10% zniżki)</strong>, a Ty natychmiast odblokowujesz kolejne pakiety cyfrowe oraz bonusy VIP (w tym Karty dla Taty i +6 miesięcy dostępu do kursu).
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="px-4 py-2.5 rounded-2xl bg-white dark:bg-[color:var(--hb-kosc)] border border-[color:var(--hb-linia)] text-center">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[color:var(--hb-ink3)]">
              Twój kod rabatowy (-10%)
            </div>
            <div className="font-mono font-bold text-lg text-[color:var(--hb-mag-t)] tracking-wider">
              {referralCode}
            </div>
          </div>
        </div>
      </div>

      {/* Sekcja kopiowania i pasek postępu 0..3 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 rounded-2xl bg-white dark:bg-[color:var(--hb-papier)] border border-[color:var(--hb-linia)] p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs gap-2 flex-wrap">
              <span className="font-bold text-[color:var(--hb-ink)] flex items-center gap-1.5">
                <Users className="w-4 h-4 text-[color:var(--hb-mag-t)]" />
                <span>Gotowa wiadomość ze zniżką -10% na WhatsApp / Messenger:</span>
              </span>
              <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                Zgodne z UOKiK (#współpraca)
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-[color:var(--hb-kosc)] dark:bg-[color:var(--hb-noc)] border border-[color:var(--hb-linia)] text-xs text-[color:var(--hb-ink2)] italic leading-relaxed select-all">
              „{shareText}”
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[color:var(--hb-mag)] hover:bg-[color:var(--hb-mag-h)] text-[color:var(--hb-cta-ink)] text-xs sm:text-sm font-bold transition-all cursor-pointer shadow-md"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Skopiowano wiadomość ze zniżką {referralCode}!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Kopiuj wiadomość z kodem -10% dla koleżanki</span>
                </>
              )}
            </button>

            <span className="text-xs text-[color:var(--hb-ink3)]">
              Skuteczne polecenia: <strong className="text-[color:var(--hb-ink)]">{referralsCount} / 3</strong>
            </span>
          </div>
        </div>

        {/* Pasek postępu VIP */}
        <div className="lg:col-span-4 rounded-2xl bg-[color:var(--hb-noc2)] text-white border border-[color:var(--hb-ink2)] p-5 flex flex-col justify-between space-y-3">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[color:var(--hb-zol)]">
              <Award className="w-3.5 h-3.5" />
              <span>Twój Status Ambasadorki</span>
            </div>
            <div className="text-2xl font-brand-display font-bold">
              {referralsCount >= 3
                ? 'Odblokowano Pełną Kolekcję (3/3)!'
                : referralsCount === 2
                  ? 'Próg 2/3 · Brakuje 1 do +6 mies. VIP'
                  : referralsCount === 1
                    ? 'Próg 1/3 · Odblokowano Obiady + Karty'
                    : 'Start: 0 / 3 poleceń'}
            </div>
            <p className="text-xs text-[#E8DEF0]/85 leading-relaxed">
              Każdy zakup z Twoim kodem automatycznie odblokowuje kolejny prezent w 0 sekund.
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="w-full h-2.5 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#DA0271] to-[#FCD705] transition-all duration-500"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] font-semibold text-[#E8DEF0]/80">
              <span>1: Obiady + Karty</span>
              <span>2: Teczka + Sen</span>
              <span>3: Atlas BLW + 6 msc</span>
            </div>
          </div>
        </div>
      </div>

      {/* Siatka 3 progów prezentów cyfrowych */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {tiers.map((item) => {
          const isTierUnlocked = item.unlocked || referralsCount >= item.requiredReferrals;
          return (
            <div
              key={item.tier}
              className={`rounded-2xl border p-5 flex flex-col justify-between space-y-4 transition-all ${
                isTierUnlocked
                  ? 'bg-[color:var(--hb-noc2)] text-white border-[color:var(--hb-zol)]/60 shadow-lg'
                  : 'bg-white dark:bg-[color:var(--hb-papier)] border-[color:var(--hb-linia)] text-[color:var(--hb-ink)]'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                      isTierUnlocked
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-[color:var(--hb-p1l)] text-[color:var(--hb-mag-t)]'
                    }`}
                  >
                    {item.badge}
                  </span>
                  <span
                    className={`text-[11px] font-bold ${
                      isTierUnlocked ? 'text-[color:var(--hb-zol)]' : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {item.perceivedValuePln}
                  </span>
                </div>

                <h4
                  className={`font-brand-display text-sm sm:text-base font-bold leading-snug ${
                    isTierUnlocked ? 'text-white' : 'text-[color:var(--hb-ink)]'
                  }`}
                >
                  {item.title}
                </h4>

                <p
                  className={`text-xs leading-relaxed ${
                    isTierUnlocked ? 'text-[#E8DEF0]/90' : 'text-[color:var(--hb-ink2)]'
                  }`}
                >
                  {item.description}
                </p>

                <div
                  className={`p-2.5 rounded-xl text-[11px] font-semibold flex items-center gap-1.5 ${
                    isTierUnlocked
                      ? 'bg-white/10 text-[color:var(--hb-zol)]'
                      : 'bg-[color:var(--hb-kosc)] dark:bg-[color:var(--hb-noc)] text-[color:var(--hb-mag-t)] border border-[color:var(--hb-linia)]'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.bonusBenefit}</span>
                </div>
              </div>

              {isTierUnlocked ? (
                <div className="pt-2 space-y-2">
                  <div className="text-xs text-emerald-300 font-semibold flex items-center gap-1.5">
                    <Heart className="w-3.5 h-3.5 fill-current" />
                    <span>Prezent odblokowany! Pobierz lub otwórz:</span>
                  </div>
                  <a
                    href={item.downloadUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[color:var(--hb-zol)] hover:opacity-95 text-[color:var(--hb-pil-ink)] font-bold text-xs transition-all"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Otwórz / Pobierz Pakiet PDF</span>
                  </a>
                </div>
              ) : (
                <div className="pt-2 space-y-2 border-t border-[color:var(--hb-linia)]">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[color:var(--hb-ink3)] flex-wrap">
                    <span className="flex items-center gap-1 font-medium">
                      <Lock className="w-3 h-3 text-[color:var(--hb-mag-t)]" />
                      <span>
                        Wymaga: <strong>{item.requiredReferrals}</strong>{' '}
                        {item.requiredReferrals === 1 ? 'poleconej koleżanki' : 'poleconych koleżanek'}
                      </span>
                    </span>
                    {item.previewUrl ? (
                      <a
                        href={item.previewUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-[color:var(--hb-mag-t)] hover:underline inline-flex items-center gap-1"
                      >
                        <Download className="w-3 h-3" />
                        <span>Zobacz bezpłatny podgląd →</span>
                      </a>
                    ) : (
                      <span className="font-semibold text-[color:var(--hb-ink3)]">
                        Odblokuje się automatycznie
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
