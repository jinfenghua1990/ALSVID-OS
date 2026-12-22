'use client';

import { useEffect, useRef } from 'react';
import { trackEcomEvent } from '@/lib/ecom-events';

export function ProductViewTracker({ productId, sku, currency }: { productId: string; sku?: string; currency?: string }) {
  const trackedRef = useRef('');
  useEffect(() => {
    if (!productId || trackedRef.current === productId) return;
    trackedRef.current = productId;
    trackEcomEvent({ event: 'ViewProduct', productId, sku, currency });
  }, [productId, sku, currency]);
  return null;
}
