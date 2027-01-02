// Deduplicate simultaneous reads only. Completed quotes and failures must expire.
export function sharePending<T>(cache: Map<string, Promise<T>>, key: string, load: () => Promise<T>) {
  const current = cache.get(key);
  if (current) return current;
  const pending = load().finally(() => {
    if (cache.get(key) === pending) cache.delete(key);
  });
  cache.set(key, pending);
  return pending;
}

export function bestEuroOffer<T extends {currency: string; unitPrice: string}>(offers: T[]) {
  let best: T | undefined;
  for (const offer of offers) {
    const amount = Number(offer.unitPrice);
    if (offer.currency === 'EUR' && Number.isFinite(amount) && amount > 0 &&
        (!best || amount < Number(best.unitPrice))) best = offer;
  }
  return best;
}
