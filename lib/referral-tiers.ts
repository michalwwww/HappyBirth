export interface ReferralDigitalTier {
  tier: number;
  requiredReferrals: number;
  slug: string;
  badge: string;
  perceivedValuePln: string;
  title: string;
  description: string;
  downloadUrl: string;
  previewUrl?: string;
  bonusBenefit: string;
  unlocked: boolean;
}

/**
 * Współdzielona konfiguracja 3-stopniowego programu prezentów cyfrowych za polecenia mam [C4].
 */
export function buildDigitalTiers(referralsCount: number): ReferralDigitalTier[] {
  return [
    {
      tier: 1,
      requiredReferrals: 1,
      slug: 'ebook-obiady-15min-pdf',
      badge: 'Próg 1 · 1 Polecona Koleżanka',
      perceivedValuePln: 'Wartość: 79,00 zł + 49,00 zł → 0 zł',
      title:
        'E-book & Planner PDF: „Obiady w 15 Minut, Żelazna Rezerwa do Zamrażarki i Kulki Mocy w Laktacji” + Pakiet Kart dla Taty GRATIS',
      description:
        '8 szybkich obiadów bogatych w żelazo i DHA, 3 dania do zamrożenia przed porodem, nocne przekąski jedną ręką, plakat na lodówkę dla gości oraz darmowe odblokowanie Pakietu Kart Sytuacyjnych dla Taty.',
      downloadUrl: '/materialy/szybkie-i-odzywcze-obiady-15-min-happybirth.html',
      previewUrl: '/materialy/podglad-obiady-15-min-happybirth.html',
      bonusBenefit: 'Bonus: automatyczne odblokowanie Pakietu Kart dla Taty (wartość 49,00 zł)',
      unlocked: referralsCount >= 1,
    },
    {
      tier: 2,
      requiredReferrals: 2,
      slug: 'teczka-urzedowa-i-sen-noworodka-pdf',
      badge: 'Próg 2 · 2 Polecone Koleżanki',
      perceivedValuePln: 'Wartość: 89,00 zł → 0 zł',
      title:
        'Interaktywna Teczka Urzędowa Rodzica w 14 Dni po Porodzie (Kalkulator Dat + Wnioski) & Tabela Okien Aktywności Snu (0–6 mies.) z Szumem Offline',
      description:
        'Kalkulator terminów mObywatel / USC / PESEL / 800+ / ZUS ZCNA, gotowe wzory wniosków o urlop macierzyński (81,5%) i ojcowski (14 dni), tabela Wake Windows oraz generator różowego i brązowego szumu bez reklam.',
      downloadUrl: '/materialy/teczka-urzedowa-i-sen-noworodka-happybirth.html',
      bonusBenefit: 'Bonus: wbudowany generator szumu wód płodowych Web Audio (0 reklam, działa offline)',
      unlocked: referralsCount >= 2,
    },
    {
      tier: 3,
      requiredReferrals: 3,
      slug: 'atlas-rozszerzania-diety-100-produktow-pdf',
      badge: 'Próg 3 · 3 Polecone Koleżanki (Ambasadorka VIP)',
      perceivedValuePln: 'Wartość: 149,00 zł → 0 zł',
      title:
        'Wielki Atlas Rozszerzania Diety BLW (6–12 mies.): Plakat „100 Pierwszych Smaków Maluszka” + Przedłużenie Dostępu o +6 Miesięcy GRATIS',
      description:
        'Interaktywna tablica 100 produktów z zapisem w telefonie i wersją A4 na lodówkę, zasady bezpiecznego krojenia BLW, harmonogram wprowadzania 10 alergenów oraz wydłużenie ważności Twojego kursu z 18 do 24 miesięcy.',
      downloadUrl: '/materialy/atlas-rozszerzania-diety-100-produktow-happybirth.html',
      bonusBenefit: 'Bonus VIP: automatyczne przedłużenie dostępu do kursu o +6 miesięcy (łącznie 24 mies. / 730 dni)',
      unlocked: referralsCount >= 3,
    },
  ];
}
