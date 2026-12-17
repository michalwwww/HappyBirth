'use client';

import { useEffect, useRef } from 'react';

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
    _fbq?: unknown;
  }
}

const RESTRICTED_PREFIXES = [
  '/strefa',
  '/lekcja',
  '/lekcje',
  '/licznik',
  '/apteczka',
  '/partner',
  '/afiliacja',
  '/partnerzy',
  '/auth',
  '/materialy',
];

function isPublicMarketingSurface(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  if (
    host.startsWith('strefa.') ||
    host.startsWith('partnerzy.') ||
    host.startsWith('afiliacja.')
  ) {
    return false;
  }
  const path = window.location.pathname.toLowerCase();
  return !RESTRICTED_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

function hasFullCookieConsent(): boolean {
  try {
    const raw = localStorage.getItem('hb_cookie_consent');
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return parsed?.level === 'all';
  } catch {
    return false;
  }
}

/**
 * Consent-Gated Meta Pixel wyłącznie dla publicznych stron marketingowych happybirth.pl.
 * Kategorycznie zablokowany na subdomenach operacyjnych (strefa., partnerzy., afiliacja.)
 * oraz bez wyraźnej zgody Cookie Bannera ("Akceptuję wszystkie").
 */
export function PublicMetaPixel() {
  const pixelId = (process.env.NEXT_PUBLIC_META_PIXEL_ID || '').trim();
  const initializedRef = useRef(false);

  useEffect(() => {
    if (!pixelId || !/^\d{8,25}$/.test(pixelId)) return;
    if (!isPublicMarketingSurface()) return;

    const bootPixel = () => {
      if (initializedRef.current || !isPublicMarketingSurface()) return;
      initializedRef.current = true;

      if (!window.fbq) {
        const fbqStub: any = function (...args: unknown[]) {
          if (fbqStub.callMethod) {
            fbqStub.callMethod(...args);
          } else {
            fbqStub.queue.push(args);
          }
        };
        fbqStub.push = fbqStub;
        fbqStub.loaded = true;
        fbqStub.version = '2.0';
        fbqStub.queue = [];
        window.fbq = fbqStub;
        if (!window._fbq) window._fbq = fbqStub;

        const script = document.createElement('script');
        script.async = true;
        script.src = 'https://connect.facebook.net/en_US/fbevents.js';
        document.head.appendChild(script);
      }

      window.fbq?.('init', pixelId);
      window.fbq?.('track', 'PageView');
    };

    if (hasFullCookieConsent()) {
      bootPixel();
    }

    const onConsent = (event: Event) => {
      const custom = event as CustomEvent<string>;
      if (custom?.detail === 'all') {
        bootPixel();
      }
    };

    window.addEventListener('hb-cookie-consent', onConsent);
    return () => window.removeEventListener('hb-cookie-consent', onConsent);
  }, [pixelId]);

  return null;
}
