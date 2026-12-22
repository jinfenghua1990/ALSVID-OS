'use client';

type EcomEventType = 'ViewProduct' | 'AddToCart' | 'BeginCheckout';

type TrackPayload = {
  event: EcomEventType;
  productId?: string;
  sku?: string;
  currency?: string;
  country?: string;
};

const UTM_STORAGE_KEY = 'alsvid_utm_v1';

function readUtm(): { utmSource?: string; utmMedium?: string; utmCampaign?: string } {
  if (typeof window === 'undefined') return {};
  try {
    const params = new URLSearchParams(window.location.search);
    const fresh = {
      utmSource: params.get('utm_source')?.trim().slice(0, 100) || '',
      utmMedium: params.get('utm_medium')?.trim().slice(0, 100) || '',
      utmCampaign: params.get('utm_campaign')?.trim().slice(0, 100) || '',
    };
    if (fresh.utmSource || fresh.utmMedium || fresh.utmCampaign) {
      sessionStorage.setItem(UTM_STORAGE_KEY, JSON.stringify(fresh));
      return fresh;
    }
    const saved = JSON.parse(sessionStorage.getItem(UTM_STORAGE_KEY) || 'null');
    if (saved && typeof saved === 'object') {
      return {
        utmSource: typeof saved.utmSource === 'string' ? saved.utmSource : undefined,
        utmMedium: typeof saved.utmMedium === 'string' ? saved.utmMedium : undefined,
        utmCampaign: typeof saved.utmCampaign === 'string' ? saved.utmCampaign : undefined,
      };
    }
  } catch {
    // sessionStorage unavailable
  }
  return {};
}

export function trackEcomEvent(payload: TrackPayload): void {
  if (typeof window === 'undefined') return;
  if (payload.event !== 'BeginCheckout' && !payload.productId) return;
  try {
    const utm = readUtm();
    const body = JSON.stringify({
      event: payload.event,
      ...(payload.productId ? { productId: payload.productId } : {}),
      ...(payload.sku ? { sku: payload.sku } : {}),
      ...(payload.currency ? { currency: payload.currency } : {}),
      ...(payload.country ? { country: payload.country } : {}),
      ...(utm.utmSource ? { utmSource: utm.utmSource } : {}),
      ...(utm.utmMedium ? { utmMedium: utm.utmMedium } : {}),
      ...(utm.utmCampaign ? { utmCampaign: utm.utmCampaign } : {}),
    });
    void fetch('/api/public/ecom-event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // telemetry must never break storefront flows
  }
}
