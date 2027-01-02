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

type Cart = { revision: number; items: CartLine[] };
type Transfer = { revision: number; guest: CartLine[]; items: CartLine[] };

export function ownerCartUrl(account: string) {
  if (!account) throw new Error('missing cart owner');
  return '/api/portal/storefront/cart?expectedAccountId=' + encodeURIComponent(account);
}

// Web Locks serialize across tabs. The fallback only serializes this page.
let queue: Promise<void> = Promise.resolve();
export async function withCartLock<T>(operation: () => Promise<T> | T): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks) {
    return await navigator.locks.request(guestCartKey, async () => await operation());
  }
  const pending = queue.then(operation);
  queue = pending.then(() => undefined, () => undefined);
  return await pending;
}

export function saveGuestChanges(before: CartLine[], next: CartLine[]) {
  const current = readGuestCart();
  if (JSON.stringify(before) !== JSON.stringify(current)) throw new Error('cart changed');
  localStorage.setItem(guestCartKey, JSON.stringify(next));
}

function addLines(rows: CartLine[]) {
  const merged = new Map<string, CartLine>();
  for (const row of rows) {
    const key = cartLineKey(row);
    const quantity = row.quantity + (merged.get(key)?.quantity ?? 0);
    if (quantity > 100) throw new Error('merge_limit');
    merged.set(key, { ...row, quantity });
  }
  if (merged.size > 50) throw new Error('merge_limit');
  return [...merged.values()];
}

// Record the exact replacement before sending. A lost response must not add the
// guest quantities again on top of a successful server write.
export type MergeReview = { owner: string; revision: number; guest: CartLine[]; server: CartLine[]; raw: string };
export class MergeConflict extends Error {
  readonly review: MergeReview;
  constructor(review: MergeReview) { super('cart merge needs review'); this.review = review; }
}
export async function mergeOwnerCart(owner: string, get: () => Promise<Cart>, put: (cart: Cart) => Promise<Cart>,
  decision?: { review: MergeReview; add: boolean }) {
  return withCartLock(async () => {
    const key = 'alsvid-cart-transfer-v1:' + owner;
    let cart = await get();
    if (!Number.isSafeInteger(cart?.revision) || !Array.isArray(cart.items)) throw new Error('invalid cart');
    const guest = readGuestCart();
    if (!guest.length) {
      try { localStorage.removeItem(key); } catch { /* Owner cart works without browser storage. */ }
      return cart;
    }
    const raw = localStorage.getItem(key);
    const previous: Transfer | null = raw ? JSON.parse(raw) : null;
    let transfer: Transfer;
    const review = decision?.review;
    const approved = review && review.owner === owner && review.revision === cart.revision &&
      review.raw === raw && matchesSubmittedCart(guest, review.guest);
    if (previous && cart.revision !== previous.revision && !(approved && decision?.add)) {
      if (!approved && (cart.revision !== previous.revision + 1 || !matchesSubmittedCart(cart.items, previous.items))) {
        throw new MergeConflict({ owner, revision: cart.revision, guest, server: cart.items, raw: raw! });
      }
      transfer = previous;
    } else {
      transfer = { revision: cart.revision, guest, items: addLines([...cart.items, ...guest]) };
      localStorage.setItem(key, JSON.stringify(transfer));
      try {
        cart = await put({ revision: transfer.revision, items: transfer.items });
      } catch (error) {
        if (!previous && (error as { status?: number })?.status === 409) localStorage.removeItem(key);
        throw error;
      }
      if (cart?.revision !== transfer.revision + 1 || !matchesSubmittedCart(cart.items, transfer.items)) {
        throw new Error('invalid cart acknowledgement');
      }
    }
    // Another tab may have added products while the PUT was in flight.
    const accepted = new Map(transfer.guest.map(row => [cartLineKey(row), row.quantity]));
    const remaining = readGuestCart().map(row => ({
      ...row, quantity: row.quantity - (accepted.get(cartLineKey(row)) ?? 0),
    })).filter(row => row.quantity > 0);
    if (remaining.length) localStorage.setItem(guestCartKey, JSON.stringify(remaining));
    else localStorage.removeItem(guestCartKey);
    localStorage.removeItem(key);
    return cart;
  });
}
