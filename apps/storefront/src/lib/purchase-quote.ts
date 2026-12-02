import type { Offer, ProductAvailability } from './alsvid-api';

export type PurchaseQuote = { offers: Offer[]; availability: ProductAvailability | null };

export function amountCents(value: string) {
  if (typeof value !== 'string' || !/^\d{1,9}(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ''] = value.split('.');
  return Number(whole) * 100 + Number((fraction + '00').slice(0, 2));
}

export function skuAvailability(availability: ProductAvailability | null | undefined, sku: string) {
  return availability?.items?.length
    ? availability.items.find(item => item.sku === sku)?.available
    : availability?.available;
}

export function purchaseSubtotal(lines: { offer: Offer; quantity: number }[], currency: string) {
  let total = 0;
  for (const { offer, quantity } of lines) {
    const cents = amountCents(offer.unitPrice);
    if (!cents || offer.currency !== currency || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 100) return null;
    total += cents * quantity;
  }
  return total;
}
