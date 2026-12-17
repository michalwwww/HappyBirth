# HappyBirth · Dashboard Operacyjny Project Managera (SSOT)
**Stan na dzień:** 17 grudnia 2026 r.  
**Rola:** Technical & Commercial Project Manager  
**Gałąź wdrożeniowa:** `main` (`feature/michal-referral-tiers-and-consent-capi`: 3-progowy Program Poleceń Mam + Edge DRM + Consent-Gated Meta Pixel & Edge CAPI)  
**Tryb wdrożenia:** **PEŁNY TRYB PRODUKCYJNY (`LIVE MODE` — `acct_1UY4JZEH677qRgtB`, `cs_live_...`)** wdrożony z twardą izolacją subdomen na `https://happybirth.pl`, `https://strefa.happybirth.pl`, `https://partnerzy.happybirth.pl` oraz `https://afiliacja.happybirth.pl`.

---

## 1. Tablica Statusu Wdrożenia i Zamknięcia Luk (Ship Gate)

| ID | Zakres Operacyjny | Właściciel | Status | Weryfikacja Techniczna / DoD |
|:---|:---|:---:|:---:|:---|
| **A1–A3** | Parametry oferty: **489,00 zł brutto** (VAT 23% wliczony), **18 miesięcy (548 dni)** dostępu od zakupu, **8 modułów / 52 lekcje 4K (288 min)** | Michał / Antigravity | **WDROŻONE (PASS)** | Dane z odpisu KRS (`KLARSOLUTIONS Sp. z o.o.`, `KRS: 0001268396`, `NIP: 7812118273`, `REGON: 545782779`) i parametry oferty zsynchronizowane w całej aplikacji, regulaminie, `llms.txt` oraz `llms-full.txt`. |
| **A4 / SEC-01** | Wyłączenie publicznych kodów darmowych (`TEST`, `TEST100`, `FREE`, `100%`), blokada prowizji od `VIP100` / `0 PLN` oraz zabezpieczenie kodu diagnostycznego `2,00 PLN` | Michał / Antigravity | **WDROŻONE (PASS)** | Usunięto zahardkodowany `DIAGNOSTIC_PROMO_SHA256` z repozytorium i paczki klienta. Kod diagnostyczny wymaga łącznie: zmiennej `DIAGNOSTIC_PROMO_CODE` (>= 6 znaków, `timingSafeEqual`), sesji zespołu (`TEAM_WHITELIST_EMAILS`) lub `localhost` oraz limitu `< 10` transakcji w D1. |
| **A6 / V3** | Strona główna 1:1 v3 Macieja na `/` + `/wariant-1` (`/v1`, `/landing`) + `/program`, `/o-nas`, `/dla-ciebie`, `/kalkulator-macierzynski` + `sitemap.xml` + `llms.txt` | Maciej / Michał | **WDROŻONE (PASS)** | Wersja 1:1 v3 Macieja na `/` z 15 zdjęciami editorial AdOps-safe, Kalkulatorem Urlopu Macierzyńskiego 2026 oraz kompendium Standardu Opieki Okołoporodowej 2026 (Dz.U. 2025 poz. 1525). |
| **B2–B5 / DRM** | Pełny Edge + D1 Paywall na `strefa.happybirth.pl`, 4 lekcje pokazowe (`#1`, `#6`, `#26`, `#40`), DRM `/materialy/*` i podpisane Stream tokeny | Michał / Antigravity | **WDROŻONE (PASS)** | Cała subdomena `strefa.happybirth.pl` (poza `/login`, `/auth/callback`, 4 lekcjami pokazowymi oraz powrotem `cs_` ze Stripe) chroniona sesją HMAC-SHA256 (porównanie stałoczasowe `timingSafeEqualHex`) i weryfikacją aktywnego dostępu w D1 (`hasActiveCourseEntitlementD1`). |
| **C1–C4** | Strażnik 18 miesięcy (`548 dni`), Auto-Resume co 15s, Certyfikat PDF (`min. 80%`) i 3-progowy Boks Poleceń (`MAMA-IMIĘ`) | Michał / Antigravity | **WDROŻONE (PASS)** | Kod `MAMA-*` daje koleżance `-10%` (`440,10 zł`) i odblokowuje 3 progi prezentów z Edge DRM: 1) Obiady 15 min + Karty dla Taty (49 zł), 2) Teczka Urzędowa + Sen Noworodka (szum offline), 3) Atlas BLW 100 produktów + `+6 miesięcy` dostępu VIP (łącznie 24 mies.). |
| **CAPI / ADOPS** | Consent-Gated Meta Pixel (`NEXT_PUBLIC_META_PIXEL_ID`) + Edge Meta Conversions API (`Purchase`) | Michał / Antigravity | **WDROŻONE (PASS)** | Piksel inicjuje się wyłącznie na publicznych trasach `happybirth.pl` po wyrażeniu zgody `all` w `CookieBanner` (zero skryptów na `strefa.`, `partnerzy.`, `afiliacja.`). Edge webhook wysyła zdarzenia `Purchase` do Meta Graph API z pominięciem transakcji testowych i `0 PLN` oraz bez danych zdrowotnych. |
| **D1b–D4a** | Ścisła izolacja subdomen (`partnerzy.happybirth.pl` B2B + `afiliacja.happybirth.pl` 2-Tier Capped CPA `20–30% + 5% Broker`) + Panel Admina | Michał / Antigravity | **WDROŻONE (PASS)** | Na `happybirth.pl` ścieżki `/afiliacja*`, `/partnerzy*`, `/marketing*`, `/challenge*` zwracają `404 Not Found` (`noindex`). |
| **E1–E5 / B3** | Tarcza Prawna Art. 38 ust. 1 pkt 13 u.p.k., `/odstap-od-umowy`, MDR Licznik 5-1-1, RODO Art. 9, Ad-Bot Firewall i subdomenowy `robots.txt` | Michał / Antigravity | **WDROŻONE (PASS)** | Zero pikseli w `/strefa/*`, neutralne komunikaty edukacyjne MDR w liczniku, brak pytania o termin porodu w publicznych formularzach, dynamiczny `robots.txt` (`Disallow: /`) na `strefa.`, `partnerzy.` i `afiliacja.`. |
| **F2–F4** | Mikro-narzędzia Lead Magnet (`/plan-porodu`, `/kalkulator-wyprawki`, `/kalkulator-macierzynski`) i 4-mailowa sekwencja CRM z RFC 8058 | Michał / Antigravity | **WDROŻONE (PASS)** | Sekwencja `0h`, `+48h`, `+96h`, `+168h` przez Resend `scheduled_at`, weryfikowany HMAC przycisk wypisu (`/api/unsubscribe`). |
| **D1 DB (16 tabel)** | Pełny schemat 16 tabel Cloudflare D1 (`local` + `remote`) | Michał / Antigravity | **WDROŻONE (PASS)** | Zsynchronizowane 16 tabel: `users`, `enrollments`, `orders` (z `stripe_payment_intent`), `withdrawal_requests`, `lesson_progress`, `certificates`, `student_referrals`, `affiliates`, `affiliate_commissions`, `partnership_inquiries`, `auth_tokens`, `contraction_sessions`, `leads`, `affiliate_settings`, `affiliate_payouts`, `rate_limits`. |
| **STRIPE** | Produkcyjna bramka płatności (`LIVE MODE` — `acct_1UY4JZEH677qRgtB`, BLIK, Karty, Apple/Google Pay) | Michał / Antigravity | **WDROŻONE (LIVE PASS)** | Produkt główny (`prod_VZDFMnoll6uY6Q`, `price_1UY4pQEH677qRgtBYLHWVdfK` — 489,00 PLN inclusive), Order Bump (`prod_VZDFzNYoE5DbXf`, `price_1UY4pREH677qRgtBqCutkzSJ` — 49,00 PLN inclusive), bez tymczasowego automatycznego wystawiania faktur w sesji Checkout. |
| **RESEND** | Poczta transakcyjna dla domeny `happybirth.pl` (`DKIM`, `SPF`, `DMARC` — `Verified`) | Michał / Antigravity | **WDROŻONE (LIVE PASS)** | Klucz `RESEND_API_KEY` oraz nadawca `Szkoła Rodzenia HappyBirth <kontakt@happybirth.pl>` aktywne dla Magic Linków, potwierdzeń na trwałym nośniku oraz sekwencji CRM. |

---

## 2. Architektura Izolacji Subdomen (Anti-Ban & Security Firewall)

1. **`https://happybirth.pl` (Domena główna B2C / E-E-A-T / Meta & Google Ads Landing):**
   - Dostępne wyłącznie strony konsumenckie: `/`, `/wariant-1`, `/dla-ciebie`, `/program`, `/o-nas`, `/plan-porodu`, `/kalkulator-wyprawki`, `/kalkulator-macierzynski`, `/regulamin`, `/polityka-prywatnosci`, `/odstap-od-umowy`.
   - Ścieżki `/afiliacja`, `/partnerzy`, `/marketing`, `/challenge` (w tym `.html` i `.txt`) zwracają `404 Not Found`.
2. **`https://strefa.happybirth.pl` (Portal VOD i Narzędzia Medyczne Kursantki):**
   - Chroniona na Edge sesją HMAC-SHA256 (`hb_session`) i weryfikacją aktywnego dostępu w D1 (`hasActiveCourseEntitlementD1`), z wyjątkiem `/login`, `/auth/callback`, 4 bezpłatnych lekcji pokazowych (`01`, `06`, `26`, `40`) i powrotu `cs_` ze Stripe.
   - `robots.txt` zwraca `User-agent: * / Disallow: /`, nagłówek `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet` oraz zapora `403` dla crawlerów reklamowych (`Facebot`, `AdsBot-Google`, `Bytespider`).
   - Zero skryptów Meta Pixel / TikTok Pixel (ochrona danych o zdrowiu — Art. 9 RODO).
3. **`https://partnerzy.happybirth.pl` (Subdomena B2B dla Marek, Klinik i Pracodawców):**
   - Serwuje wyłącznie wizytówkę B2B na `/` (`robots.txt: Disallow: /`, `noindex`, blokada Ad-Botów `403`, każda inna ścieżka `404`).
4. **`https://afiliacja.happybirth.pl` (Subdomena Programu Prowizyjnego dla Położnych i Twórców):**
   - Serwuje wyłącznie stronę programu afiliacyjnego na `/` (`robots.txt: Disallow: /`, `noindex`, blokada Ad-Botów `403`, każda inna ścieżka `404`).
