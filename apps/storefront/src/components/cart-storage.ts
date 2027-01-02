export const guestCartKey = 'alsvid-guest-cart-v1';
export const cartChangedEvent = 'alsvid-cart-changed';

export function readGuestCart() {
  try {
    const rows = JSON.parse(localStorage.getItem(guestCartKey) || '[]');
    return Array.isArray(rows) ? rows.filter((row: any) => row && typeof row.productId === 'string' && typeof row.sku === 'string' && ['EUR', 'CNY'].includes(row.currency) && Number.isSafeInteger(row.quantity) && row.quantity > 0 && row.quantity <= 100).slice(0, 50) : [];
  } catch { return []; }
}

export function guestCartQuantity() {
  return readGuestCart().reduce((total, item) => total + item.quantity, 0);
}

export function notifyCartChanged() {
  window.dispatchEvent(new Event(cartChangedEvent));
}

type CartLine = { productId: string; sku: string; currency: string; quantity: number };
export const cartLineKey = (item: CartLine) => JSON.stringify([item.productId, item.sku, item.currency]);

// A pending order may be confirmed after the customer changed another tab's bag.
export function matchesSubmittedCart(current: CartLine[], submitted: CartLine[]) {
  if (!Array.isArray(submitted) || !current.length || current.length !== submitted.length) return false;
  const quantities = new Map(current.map(item => [cartLineKey(item), item.quantity]));
  return submitted.every(item => item && quantities.get(cartLineKey(item)) === item.quantity
    && quantities.delete(cartLineKey(item))) && quantities.size === 0;
}

export function clearPendingGuestRequest(storage: Storage, id: string, token: string) {
  const key = `alsvid-guest-order-request-v1:${token}`;
  if (storage.getItem(key) !== id) return;
  storage.removeItem(key);
  if (storage.getItem('alsvid-guest-order-active-token-v1') === token) {
    storage.removeItem('alsvid-guest-order-active-token-v1');
  }
}

export function cartLineState(items: CartLine[], drafts: Record<string, string>) {
  const active = new Set(items.map(cartLineKey));
  return Object.fromEntries(Object.entries(drafts).filter(([key]) => active.has(key)));
}

export function catalogLineMissing(productStatus: number, offersStatus: number) {
  // Transient failures must show retry, never suggest deleting a valid product.
  const missing = (status: number) => status === 404 || status === 410;
  const known = (status: number) => missing(status) || (status >= 200 && status < 300);
  if (!known(productStatus) || !known(offersStatus)) throw new Error('catalog unavailable');
  return missing(productStatus) || missing(offersStatus);
}
