'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Locale, Offer, ProductAvailability } from '@/lib/alsvid-api';
import { UI } from '@/lib/ui-text';
import { defaultShippingAddress, deliveryFromSavedAddress, type SavedShippingAddress } from '@/lib/saved-address.mjs';
import { guestCartKey, notifyCartChanged, readGuestCart } from './cart-storage';
import { openCartDrawerEvent } from './cart-drawer';
import { uuidv7 } from '@/lib/uuid';
import { trackEcomEvent } from '@/lib/ecom-events';
import { StickyPurchaseBar } from './sticky-purchase-bar';
import { PurchaseAccessories, accessoryCopy, type AccessoryChoice, type AccessoryQuotes } from './purchase-accessories';
import { amountCents, purchaseSubtotal, skuAvailability, type PurchaseQuote } from '@/lib/purchase-quote';

const copy = {
  de: { add: 'In den Warenkorb', adding: 'Wird hinzugefügt…', view: 'Warenkorb ansehen', error: 'Der Warenkorb konnte nicht aktualisiert werden. Bitte erneut versuchen.', priceUpdated: 'Der Preis wurde aktualisiert. Bitte prüfen Sie den neuen Preis und versuchen Sie es erneut.', unavailable: 'Diese Konfiguration ist derzeit nicht verfügbar. Bitte versuchen Sie es später erneut.', added: 'Zum Warenkorb hinzugefügt', configuration: 'Konfiguration auswählen', quantity: 'Menge', quantityLimit: 'Pro Konfiguration sind höchstens 100 Stück erlaubt.', limit: 'Der Warenkorb kann höchstens 50 verschiedene Artikel enthalten.' },
  en: { add: 'Add to cart', adding: 'Adding…', view: 'View cart', error: 'The cart could not be updated. Please try again.', priceUpdated: 'The price has changed. Review the updated price and try again.', unavailable: 'This configuration is currently unavailable. Please try again later.', added: 'Added to cart', configuration: 'Choose a configuration', quantity: 'Quantity', quantityLimit: 'You can add up to 100 units of each configuration.', limit: 'Your cart can contain up to 50 different items.' },
  zh: { add: '加入购物车', adding: '正在加入…', view: '查看购物车', error: '购物车更新失败，请重试。', priceUpdated: '商品价格已更新，请核对新价格后重试。', unavailable: '此配置暂不可购买，请稍后重试。', added: '已加入购物车', configuration: '选择配置', quantity: '数量', quantityLimit: '每种配置最多 100 件。', limit: '购物车最多容纳 50 种不同商品。' },
} satisfies Record<Locale, Record<string, string>>;

const recoveryUnavailableCopy: Record<Locale, string> = {
  zh: '暂时无法查询申请，请稍后重试。',
  en: 'The request could not be checked. Please try again later.',
  de: 'Die Anfrage kann derzeit nicht abgerufen werden. Bitte versuchen Sie es später erneut.',
};

const sessionStorageError: Record<Locale, string> = {
  zh: '浏览器暂不允许安全保存申请凭证，请启用会话存储后重试。',
  en: 'Your browser cannot securely save the request credentials. Enable session storage and try again.',
  de: 'Der Browser kann die Anmeldedaten nicht sicher speichern. Aktivieren Sie den Sitzungsspeicher und versuchen Sie es erneut.',
};

const guestOrderCopy = {
  zh: { email: '电子邮箱', note: '请妥善保存申请编号和访客找回码；离开此浏览器后，可在购物车页面输入两项信息找回。也可使用同一已验证邮箱登录，将申请认领到账号。', recoveryCode: '访客找回码', recoveryTitle: '找回访客申请', recoveryId: '申请编号', recoveryToken: '访客找回码', recoverySubmit: '查询申请', recoveryFailed: '未能找到申请，请核对编号和找回码。', unknown: '服务器尚未确认申请结果。请查询申请状态，或用相同请求安全重试。', check: '查询申请状态', retrySame: '使用相同申请重试', storageWarning: '订单已确认，但浏览器未能保存找回码。请立即抄下页面显示的订单编号和找回码。', claim: '认领到我的账号', claimed: '申请已认领到你的账号。', claimFailed: '认领失败，请使用已验证且邮箱相同的车主账号登录。' },
  en: { email: 'Email address', note: 'Save the request number and guest recovery code. You can enter both on the cart page to retrieve this request after leaving this browser. You can also sign in with the same verified email address to add it to your account.', recoveryCode: 'Guest recovery code', recoveryTitle: 'Retrieve a guest request', recoveryId: 'Request number', recoveryToken: 'Guest recovery code', recoverySubmit: 'Find request', recoveryFailed: 'The request could not be found. Check the request number and recovery code.', unknown: 'The server has not confirmed the request result. Check its status or safely retry the same request.', check: 'Check request status', retrySame: 'Retry the same request', storageWarning: 'Your order is confirmed, but this browser could not save the recovery code. Copy the order number and recovery code shown here now.', claim: 'Add request to my account', claimed: 'The request was added to your account.', claimFailed: 'The request could not be claimed. Sign in with the verified account using the same email address.' },
  de: { email: 'E-Mail-Adresse', note: 'Bewahren Sie Anfragenummer und Wiederherstellungscode auf. Sie können beide auf der Warenkorbseite eingeben, um die Anfrage nach dem Verlassen dieses Browsers abzurufen. Alternativ können Sie sich mit derselben verifizierten E-Mail-Adresse anmelden.', recoveryCode: 'Gast-Wiederherstellungscode', recoveryTitle: 'Gastanfrage abrufen', recoveryId: 'Anfragenummer', recoveryToken: 'Gast-Wiederherstellungscode', recoverySubmit: 'Anfrage suchen', recoveryFailed: 'Die Anfrage wurde nicht gefunden. Prüfen Sie Anfragenummer und Wiederherstellungscode.', unknown: 'Der Server hat das Ergebnis noch nicht bestätigt. Prüfen Sie den Status oder senden Sie dieselbe Anfrage sicher erneut.', check: 'Anfragestatus prüfen', retrySame: 'Dieselbe Anfrage erneut senden', storageWarning: 'Ihre Bestellung wurde bestätigt, aber der Browser konnte den Wiederherstellungscode nicht speichern. Kopieren Sie jetzt bitte Bestellnummer und Code von dieser Seite.', claim: 'Anfrage meinem Konto zuordnen', claimed: 'Die Anfrage wurde Ihrem Konto zugeordnet.', claimFailed: 'Die Anfrage konnte nicht zugeordnet werden. Verwenden Sie das verifizierte Konto mit derselben E-Mail-Adresse.' },
} satisfies Record<Locale, Record<string, string>>;

const COLOR_SWATCHES:Record<string,string>={BLK:'#222725',BLACK:'#222725',GRY:'#929997',GREY:'#929997',GRAY:'#929997',BLU:'#315f8a',BLUE:'#315f8a',SIL:'#c8ccca',SILVER:'#c8ccca',RED:'#a33b35',WHT:'#ffffff',WHITE:'#ffffff',GRN:'#4b7255',GREEN:'#4b7255'};
function colorSwatch(value:string){return COLOR_SWATCHES[value.trim().toUpperCase()]||''}

async function data(response: Response) {
  const body = await response.json().catch(() => null);
  if (!response.ok) throw Object.assign(new Error(body?.error || 'Request failed'), { status: response.status });
  return body;
}

async function loadPurchaseQuote(productId: string, locale: Locale, quantity = 1): Promise<PurchaseQuote> {
  const base = '/api/catalog/products/' + encodeURIComponent(productId);
  const query = '?lang=' + locale;
  const [offers, availability] = await Promise.all([
    fetch(base + '/offers' + query, { cache: 'no-store' }).then(data),
    fetch(base + '/availability' + query + '&quantity=' + quantity, { cache: 'no-store' }).then(data),
  ]);
  if (!Array.isArray(offers)) throw new Error('invalid quote');
  return { offers, availability };
}

function isTransientRequestFailure(cause: unknown) {
  const status = typeof cause === 'object' && cause !== null && 'status' in cause ? Number(cause.status) : 0;
  return status === 0 || status === 408 || status === 429 || status >= 500;
}

const orderRequestSignal = () => AbortSignal.timeout(15_000);

// Server-authoritative preview only. Never insert gifts as ordinary paid cart items.
export type PurchaseGiftPreview = {
  productId: string;
  sku: string;
  currency: string;
  quantity: number;
  gifts: {
    ruleId: string;
    sku: string;
    name: string;
    imageUrl?: string;
    quantity: number;
    condition: string;
    status: 'qualified' | 'shortfall' | 'unavailable';
    remainingAmount?: string;
  }[];
};

const giftCopy = {
  zh: { title: '购车赠品', qualified: '满足赠送条件', shortfall: '尚未满足赠送条件', remaining: '还差', unavailable: '赠品暂不可用', quantity: '数量' },
  en: { title: 'Gifts with purchase', qualified: 'Gift conditions met', shortfall: 'Gift conditions not yet met', remaining: 'Still needed:', unavailable: 'Gift currently unavailable', quantity: 'Quantity' },
  de: { title: 'Geschenke zum Kauf', qualified: 'Geschenkbedingungen erfüllt', shortfall: 'Geschenkbedingungen noch nicht erfüllt', remaining: 'Es fehlen noch:', unavailable: 'Geschenk derzeit nicht verfügbar', quantity: 'Menge' },
} satisfies Record<Locale, Record<string, string>>;

function PurchaseGiftSummary({ locale, preview }: { locale: Locale; preview: PurchaseGiftPreview }) {
  const t = giftCopy[locale];
  const format = (value: string) => new Intl.NumberFormat(locale === 'de' ? 'de-DE' : locale === 'zh' ? 'zh-CN' : 'en-IE', { style: 'currency', currency: preview.currency }).format(Number(value));
  return <section data-purchase-feature="gift-preview" aria-label={t.title} aria-live="polite" style={{display:'grid',gap:8,background:'transparent'}}>
    <strong>{t.title}</strong>
    {preview.gifts.map(gift => <div key={gift.ruleId+'|'+gift.sku} style={{display:'flex',alignItems:'center',gap:12}}>
      {gift.imageUrl && <img src={gift.imageUrl} alt="" width={64} height={64} style={{objectFit:'contain'}} />}
      <div style={{display:'grid',gap:3}}>
        <strong>{gift.name}</strong>
        <small>{t.quantity}: {gift.quantity}</small>
        <small>{gift.condition}</small>
        <small>{gift.status === 'qualified' ? t.qualified : gift.status === 'unavailable' ? t.unavailable : t.shortfall}{gift.status === 'shortfall' && gift.remainingAmount && /^\d{1,9}(?:\.\d{1,2})?$/.test(gift.remainingAmount) ? ' · '+t.remaining+' '+format(gift.remainingAmount) : ''}</small>
      </div>
    </div>)}
  </section>;
}

export function CartActions({ locale, productId, offers, availability, giftPreview, accessories = [], compact = false, sticky = false }: { locale: Locale; productId: string; offers: Offer[]; availability?: ProductAvailability | null; giftPreview?: PurchaseGiftPreview | null; accessories?: { productId: string; title: string }[]; compact?: boolean; sticky?: boolean }) {
  const router = useRouter();
  const t = copy[locale];
  const [selected, setSelected] = useState(() => offers[0] ? `${offers[0].sku}|${offers[0].currency}` : '');
  const [quantity, setQuantity] = useState(1);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [choices, setChoices] = useState<Record<string, AccessoryChoice>>({});
  const [quotes, setQuotes] = useState<AccessoryQuotes>({});
  const adding = useRef(false);
  const inlineOrder = useRef<HTMLButtonElement>(null);
  const cartHref = `/${locale}/cart`;
  const selectedOffer = offers.find(offer => `${offer.sku}|${offer.currency}` === selected) || offers[0];
  const selectedKey = selectedOffer ? `${selectedOffer.sku}|${selectedOffer.currency}` : '';
  const stock = selectedOffer ? skuAvailability(availability, selectedOffer.sku) : undefined;
  const validPrice = Boolean(selectedOffer && Number(amountCents(selectedOffer.unitPrice)) > 0);
  const requested = selectedOffer ? [{ productId, offer: selectedOffer, quantity }] : [];
  const accessoryChoices = Object.entries(choices);
  for (const [id, choice] of accessoryChoices) {
    const quote = quotes[id];
    if (!accessories.some(item => item.productId === id) || !quote || typeof quote !== 'object') continue;
    const offer = quote.offers.find(item => item.sku === choice.sku && item.currency === selectedOffer?.currency);
    if (offer && skuAvailability(quote.availability, offer.sku) === true) requested.push({ productId: id, offer, quantity: choice.quantity });
  }
  const subtotal = selectedOffer && requested.length === accessoryChoices.length + 1 ? purchaseSubtotal(requested, selectedOffer.currency) : null;
  const blocked = subtotal === null || stock !== true;
  const money=(value:string,currency:string)=>new Intl.NumberFormat(locale==='de'?'de-DE':locale==='zh'?'zh-CN':'en-IE',{style:'currency',currency}).format(Number(value));
  const price = selectedOffer && validPrice ? money(selectedOffer.unitPrice, selectedOffer.currency) : UI.priceOnRequest[locale];
  const subtotalPrice = subtotal !== null && selectedOffer ? money((subtotal / 100).toFixed(2), selectedOffer.currency) : null;
  const showSubtotal = !compact && (quantity > 1 || accessoryChoices.length > 0);
  const orderLabel = locale === 'de' ? 'Zur Bestellung' : locale === 'en' ? 'Continue to order' : '立即订购';

  useEffect(() => { setSelected(selectedKey); }, [selectedKey]);
  useEffect(() => { setQuantity(1); }, [productId]);

  const loadAccessory = async (id: string) => {
    setQuotes(current => ({ ...current, [id]: 'loading' }));
    try { const quote = await loadPurchaseQuote(id, locale); setQuotes(current => ({ ...current, [id]: quote })); }
    catch { setQuotes(current => ({ ...current, [id]: 'error' })); }
  };

  const selectAccessory = (id: string, choice: AccessoryChoice | null) => {
    setMessage('');
    setChoices(current => {
      const next = { ...current };
      if (choice) next[id] = choice;
      else delete next[id];
      return next;
    });
  };

  const add = async (direct=false) => {
    if (!selectedOffer || adding.current || blocked) return;
    adding.current = true;
    setBusy(true); setMessage('');
    try {
      const [freshQuotes, auth, currentProduct] = await Promise.all([
        Promise.all(requested.map(line => loadPurchaseQuote(line.productId, locale, line.quantity))),
        fetch('/api/auth/status',{cache:'no-store'}),
        accessoryChoices.length ? fetch(`/api/catalog/products/${encodeURIComponent(productId)}?lang=${locale}`, { cache: 'no-store' }).then(data) : null,
      ]);
      if (accessoryChoices.length) {
        setQuotes(current => {
          const next = { ...current };
          for (const [i, line] of requested.slice(1).entries()) {
            const previous = current[line.productId];
            const fresh = freshQuotes[i + 1];
            next[line.productId] = {
              offers: fresh.offers,
              availability: line.quantity > 1 && previous && typeof previous === 'object' ? previous.availability : fresh.availability,
            };
          }
          return next;
        });
        const fits = new Set<string>((currentProduct?.relatedAccessories || []).map((item: { productId: string }) => item.productId));
        if (accessoryChoices.some(([id]) => !fits.has(id))) throw new Error('fit changed');
      }
      for (const [i, line] of requested.entries()) {
        const quote = freshQuotes[i];
        const match = quote.offers.find(offer => offer.sku === line.offer.sku && offer.currency === line.offer.currency);
        if (!match || amountCents(match.unitPrice) !== amountCents(line.offer.unitPrice)) throw new Error('offer changed');
        if (skuAvailability(quote.availability, line.offer.sku) !== true) throw new Error('unavailable');
      }
      if(!auth.ok&&auth.status!==401&&auth.status!==403)throw new Error('auth unavailable');
      const user=auth.ok?(await auth.json())?.user:null;
      const serverCart=user?.role==='owner'?await data(await fetch('/api/portal/storefront/cart',{cache:'no-store'})):null;
      if(user?.role==='owner'&&(!Array.isArray(serverCart?.items)||!Number.isSafeInteger(serverCart?.revision)))throw new Error('invalid cart');
      const itemsToAdd: CartItem[] = requested.map(line => ({ productId: line.productId, sku: line.offer.sku, currency: line.offer.currency, quantity: line.quantity }));
      const merge=(rows:CartItem[])=>{
        const merged=new Map<string,CartItem>();
        for(const row of rows){
          const key=JSON.stringify([row.productId,row.sku,row.currency]);
          const count=row.quantity+(merged.get(key)?.quantity||0);
          if(count>100)throw new Error('maximum quantity');
          merged.set(key,{...row,quantity:count});
        }
        if(merged.size>50)throw new Error('maximum items');
        return [...merged.values()];
      };
      const guest:CartItem[]=readGuestCart();
      const combined=merge([...(serverCart?.items||[]),...guest,...itemsToAdd]);
      if(serverCart){
        // Do not clear guest items here; the existing cart-page merge flow handles them.
        const items=merge([...serverCart.items,...itemsToAdd]);
        await data(await fetch('/api/portal/storefront/cart',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:serverCart.revision,items})}));
      }else{
        // Guest selections are local; a catalog response is not a server cart acknowledgement.
        localStorage.setItem(guestCartKey,JSON.stringify(combined));
      }
      notifyCartChanged(); setMessage(t.added);
      for (const item of itemsToAdd) trackEcomEvent({ event: 'AddToCart', productId: item.productId, sku: item.sku, currency: item.currency });
      if(direct)window.location.assign(cartHref+'?step=checkout');
      else if(serverCart)window.dispatchEvent(new Event(openCartDrawerEvent));
    } catch (error) {
      if (error instanceof Error && error.message === 'offer changed') { setMessage(t.priceUpdated); router.refresh(); }
      else if (error instanceof Error && error.message === 'unavailable') setMessage(t.unavailable);
      else if (error instanceof Error && error.message === 'fit changed') { setMessage(accessoryCopy[locale].changed); router.refresh(); }
      else setMessage(error instanceof Error && error.message === 'maximum items' ? t.limit : error instanceof Error && error.message === 'maximum quantity' ? t.quantityLimit : t.error);
    }
    finally { adding.current = false; setBusy(false); }
  };
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('alsvid:purchase-config', { detail: { productId, selection: selectedKey, images: selectedOffer?.images || [] } }));
  }, [productId, selectedKey, selectedOffer?.images]);

  return <div className={'cart-actions purchase-controls'+(compact?' purchase-controls--compact':'')} id={compact?'purchase-controls-'+productId:'purchase-controls'}>
    <div className="purchase-price" aria-live="polite">{price}{validPrice&&selectedOffer?.referencePrice&&Number(selectedOffer.referencePrice)>Number(selectedOffer.unitPrice)&&<div className="price-reference"><del>{money(selectedOffer.referencePrice,selectedOffer.currency)}</del><small>{locale==='de'?'Niedrigster Preis der 30 Tage vor der Preisermäßigung':locale==='en'?'Lowest price in the 30 days before the reduction':'降价前30天最低售价'}</small></div>}</div>
    {offers.length>0&&<fieldset className="purchase-variants" disabled={busy}><legend>{t.configuration}</legend><div className="variant-options">{offers.map(offer=>{const key=offer.sku+'|'+offer.currency;return <label className={'variant-option'+(selectedKey===key?' selected':'')} key={key}><input type="radio" name={'configuration-'+productId} checked={selectedKey===key} onChange={()=>{setSelected(key);setMessage('')}}/><span className="variant-option__label"><strong><i className="variant-swatch" aria-hidden="true" style={colorSwatch(offer.color)?{backgroundColor:colorSwatch(offer.color)}:undefined}/>{offer.color||offer.sku}</strong><small>{offer.spec||offer.sku}</small></span></label>})}</div></fieldset>}
    <p className="availability" aria-live="polite">{stock===false?UI.outOfStock[locale]:stock===true?UI.inStockGermany[locale]:UI.availabilityUnknown[locale]}</p>
    {!compact&&<div className="purchase-qty"><span>{t.quantity}</span><div><button type="button" aria-label="−" disabled={busy||quantity<=1} onClick={()=>setQuantity(n=>Math.max(1,n-1))}>−</button><input aria-label={t.quantity} type="number" min="1" max="100" step="1" value={quantity} disabled={busy} onChange={e=>setQuantity(Number(e.target.value))}/><button type="button" aria-label="+" disabled={busy||quantity>=100} onClick={()=>setQuantity(n=>Math.min(100,n+1))}>+</button></div></div>}
    {!compact && selectedOffer && (accessories.length > 0 || accessoryChoices.length > 0) && <PurchaseAccessories accessories={accessories} locale={locale} currency={selectedOffer.currency} choices={choices} quotes={quotes} onLoad={loadAccessory} onChange={selectAccessory} onClear={() => { setChoices({}); setMessage(''); }} disabled={busy}/>}
    {showSubtotal && <p className="purchase-subtotal" aria-live="polite">{accessoryCopy[locale].subtotal} <strong>{subtotalPrice ?? '—'}</strong></p>}
    {/* Only display a current, server-provided quote for this exact selection. */}
    {giftPreview && giftPreview.productId === productId && giftPreview.sku === selectedOffer?.sku && giftPreview.currency === selectedOffer?.currency && giftPreview.quantity === quantity && giftPreview.gifts.length > 0 && <PurchaseGiftSummary locale={locale} preview={giftPreview}/>}
    <button className="button" type="button" onClick={()=>add()} disabled={busy||blocked}>{busy?t.adding:t.add}</button>
    {!compact&&<><button ref={inlineOrder} className="purchase-direct" type="button" onClick={()=>add(true)} disabled={busy||blocked}>{orderLabel}</button><Link className="cart-view-link" href={cartHref}>{t.view} →</Link><p className="purchase-disclaimer">{locale==='de'?'Unverbindliche Bestellanfrage; keine Online-Zahlung.':locale==='en'?'Non-binding order request; no online payment.':'非约束性订购申请，暂不在线收款。'}</p></>}
    {sticky && selectedOffer && !compact && <StickyPurchaseBar target={inlineOrder} price={showSubtotal ? `${accessoryCopy[locale].subtotal} ${subtotalPrice ?? '—'}` : price} label={busy ? t.adding : orderLabel} busy={busy} disabled={busy || blocked} message={message} onBuy={() => add(true)}/>}
    {message&&<p role="status">{message}</p>}
  </div>;
}

const cartCopy = {
  de: { title: 'Warenkorb', note: 'Dies ist eine unverbindliche Bestellanfrage. Bestand, Steuern und Versand werden noch bestätigt; eine Zahlung erfolgt nicht.', loading: 'Warenkorb wird geladen…', empty: 'Ihr Warenkorb ist leer.', browse: 'E-Bikes ansehen', login: 'Melden Sie sich mit einem freigeschalteten Kundenkonto an, um Ihre Bestellanfrage sicher zu senden.', loginButton: 'Anmelden und Anfrage senden', error: 'Warenkorb oder Produktdaten konnten nicht geladen werden.', mergeLimit: 'Der Warenkorb enthält zu viele Positionen oder Mengen zum Zusammenführen. Der Gastwarenkorb bleibt gespeichert.', retry: 'Erneut versuchen', remove: 'Entfernen', quantity: 'Anzahl', save: 'Menge speichern', subtotal: 'Zwischensumme', request: 'Bestellanfrage senden', name: 'Name', phone: 'Telefon', country: 'Land', city: 'Stadt', postalCode: 'Postleitzahl', address: 'Adresse', savedAddress: 'Gespeicherte Lieferadresse verwenden', chooseAddress: 'Adresse auswählen', success: 'Ihre Anfrage wurde übermittelt. ALSVID bestätigt Preis, Bestand und Lieferung.', submitError: 'Die Anfrage konnte nicht gesendet werden. Bitte prüfen Sie die Verbindung und versuchen Sie es erneut.', unavailable: 'Ein Produkt oder Preis ist nicht mehr verfügbar. Bitte entfernen Sie es und fügen Sie es erneut hinzu.' },
  en: { title: 'Your cart', note: 'This is a non-binding order request. Stock, taxes and shipping will be confirmed by ALSVID; no payment is taken.', loading: 'Loading your cart…', empty: 'Your cart is empty.', browse: 'Explore E-Bikes', login: 'Sign in with an approved owner account to securely send your order request.', loginButton: 'Sign in to send request', error: 'The cart or product details could not be loaded.', mergeLimit: 'This cart has too many items or units to merge. Your guest cart remains saved.', retry: 'Try again', remove: 'Remove', quantity: 'Quantity', save: 'Save quantity', subtotal: 'Items subtotal', request: 'Send order request', name: 'Name', phone: 'Phone', country: 'Country', city: 'City', postalCode: 'Postal code', address: 'Address', savedAddress: 'Use a saved shipping address', chooseAddress: 'Choose an address', success: 'Your request was sent. ALSVID will confirm price, stock and delivery.', submitError: 'The request could not be sent. Check your connection and try again.', unavailable: 'A product or price is no longer available. Remove it and add it again.' },
  zh: { title: '购物车', note: '此为不具约束力的订购申请，库存、税费与运费将由 ALSVID 确认，不会产生付款。', loading: '正在加载购物车…', empty: '购物车是空的。', browse: '浏览整车', login: '请使用已开通的车主账号登录，以安全提交订购申请。', loginButton: '登录并提交申请', error: '购物车或商品数据加载失败。', mergeLimit: '购物车条目或数量过多，无法合并。访客购物车仍已保留。', retry: '重试', remove: '移除', quantity: '数量', save: '保存数量', subtotal: '商品小计', request: '提交订购申请', name: '姓名', phone: '电话', country: '国家', city: '城市', postalCode: '邮编', address: '地址', savedAddress: '使用已保存的收货地址', chooseAddress: '选择地址', success: '申请已提交，ALSVID 将确认价格、库存与配送。', submitError: '申请发送失败，请检查网络后重试。', unavailable: '某商品或价格已不可用，请移除后重新添加。' },
} satisfies Record<Locale, Record<string, string>>;

const transactionCopy = {
  zh: { cart:'购物车', checkout:'结算', complete:'申请结果', next:'前往结算', back:'返回购物车', order:'申请编号', pending:'订购申请已受理 · 尚未付款', orders:'查看我的订单', shipping:'运费与税费待确认，暂不支持在线付款。', review:'确认商品及收货信息' },
  en: { cart:'Cart', checkout:'Checkout', complete:'Request result', next:'Continue to checkout', back:'Back to cart', order:'Request number', pending:'Order request received · not paid', orders:'View my orders', shipping:'Shipping and taxes await confirmation. Online payment is not available.', review:'Review items and delivery details' },
  de: { cart:'Warenkorb', checkout:'Kasse', complete:'Anfragestatus', next:'Zur Kasse', back:'Zurück zum Warenkorb', order:'Anfragenummer', pending:'Bestellanfrage erhalten · nicht bezahlt', orders:'Meine Bestellungen', shipping:'Versand und Steuern werden noch bestätigt. Online-Zahlung ist nicht verfügbar.', review:'Artikel und Lieferdaten prüfen' },
} as const;

type CartItem = { productId: string; sku: string; currency: string; quantity: number };
type CartProduct = { title: string; images: { url: string }[] };
type CartOffer = Offer;
type SavedAddress = SavedShippingAddress & { label: string };
type GuestOrderRequest = { id: string; token: string; delivery: Record<string, string>; items: (CartItem & { unitPrice: string })[] };
const guestOrderTokenKey = (id: string) => `alsvid-guest-order-token-v1:${id}`;
function newGuestOrderToken() {
  return [...crypto.getRandomValues(new Uint8Array(32))].map(value => value.toString(16).padStart(2, '0')).join('');
}

const orderStatuses:Record<Locale,Record<string,string>>={
 zh:{submitted:'申请已提交，尚未付款',quoted:'已报价',accepted:'报价已接受',allocated:'库存已分配，等待付款',partially_paid:'部分付款',paid:'已付款',shipped:'已发货',delivered:'已收货',cancelled:'订单已取消',declined:'报价已拒绝'},
 en:{submitted:'Request submitted, not paid',quoted:'Quote issued',accepted:'Quote accepted',allocated:'Stock allocated, awaiting payment',partially_paid:'Partially paid',paid:'Paid',shipped:'Shipped',delivered:'Delivered',cancelled:'Order cancelled',declined:'Quote declined'},
 de:{submitted:'Anfrage eingereicht, nicht bezahlt',quoted:'Angebot erstellt',accepted:'Angebot angenommen',allocated:'Bestand reserviert, Zahlung offen',partially_paid:'Teilweise bezahlt',paid:'Bezahlt',shipped:'Versandt',delivered:'Zugestellt',cancelled:'Bestellung storniert',declined:'Angebot abgelehnt'},
};
export function CartPage({ locale, initialStep = 1, initialOrderId }: { locale: Locale; initialStep?: 1 | 2; initialOrderId?: string }) {
  const t = cartCopy[locale];
  const [items, setItems] = useState<CartItem[]>([]);
  const [details, setDetails] = useState<Record<string, { product: CartProduct; offers: CartOffer[] }>>({});
  const [revision, setRevision] = useState(0);
  const [accountId, setAccountId] = useState('');
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState<'guest' | 'ownerOnly' | 'owner'>('guest');
  const [success, setSuccess] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3>(initialOrderId?3:initialStep);
  const [orderId, setOrderId] = useState('');
  const [submittedStatus, setSubmittedStatus] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestToken, setGuestToken] = useState('');
  const [guestStorageWarning, setGuestStorageWarning] = useState(false);
  const [pendingGuestOrder, setPendingGuestOrder] = useState<{ id: string; token: string } | null>(null);
  const pendingGuestRequest = useRef<{ payload: GuestOrderRequest; key: string } | null>(null);
  const [recoveryId, setRecoveryId] = useState('');
  const [recoveryToken, setRecoveryToken] = useState('');
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [recoveryError, setRecoveryError] = useState('');
  const [unclaimedGuestOrder, setUnclaimedGuestOrder] = useState(false);
  const [claimMessage, setClaimMessage] = useState('');
  const [claimBusy, setClaimBusy] = useState(false);
  const flow = transactionCopy[locale];
  const navigateStep = (next: 1 | 2 | 3) => {
    setStep(next);
    if(next!==3)window.history.replaceState(null,'','/'+locale+'/cart'+(next===2?'?step=checkout':''));
    window.scrollTo({top:0,behavior:'auto'});
  };
  const [delivery, setDelivery] = useState({ name: '', phone: '', country: '', city: '', postalCode: '', address: '' });
  const [quantities, setQuantities] = useState<Record<string, string>>({});

  const load = async () => {
    setLoading(true); setError('');
    try {
      if(initialOrderId){
        const auth=await fetch('/api/auth/status',{cache:'no-store',signal:orderRequestSignal()}).then(response=>response.ok?response.json():null).catch(()=>null);
        const token=sessionStorage.getItem(guestOrderTokenKey(initialOrderId));
        let order=null,owned=false;
        if(auth?.user?.role==='owner'){
          const response=await fetch('/api/portal/storefront/orders/'+encodeURIComponent(initialOrderId),{cache:'no-store',signal:orderRequestSignal()});
          if(response.ok){order=await response.json();owned=true}
        }
        if(!order&&token){order=await data(await fetch('/api/guest/storefront/orders/lookup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:initialOrderId,token}),signal:orderRequestSignal()}))}
        if(!order||order?.id!==initialOrderId||typeof order.status!=='string'){
          setRecoveryId(initialOrderId);setSuccess(false);setError('');return;
        }
        const hasOwnerAccount=auth?.user?.role==='owner';
        setOrderId(order.id);setGuestToken(!owned?token||'':'');setSubmittedStatus(order.status);setStatus(owned||hasOwnerAccount?'owner':'guest');setUnclaimedGuestOrder(!owned&&hasOwnerAccount);setSuccess(true);setStep(3);
        if(order.delivery){setDelivery(current=>({...current,...order.delivery}));setGuestEmail(order.delivery.email||'')}
        return;
      }
      const auth = await fetch('/api/auth/status', { cache: 'no-store', signal: orderRequestSignal() }).then(response => response.ok ? response.json() : null).catch(() => null);
      let current: CartItem[] = readGuestCart();
      if (auth?.user?.role === 'owner') {
        setStatus('owner'); setAccountId(String(auth.user.id));
        const addressesResponse = await fetch('/api/portal/consumer/addresses', { cache: 'no-store', signal: orderRequestSignal() }).catch(() => null);
        if (addressesResponse?.ok) {
          const addresses = await addressesResponse.json().catch(() => []);
          const rows: SavedAddress[] = Array.isArray(addresses) ? addresses : [];
          setSavedAddresses(rows);
          const defaultAddress = defaultShippingAddress(rows);
          if (defaultAddress) {
            setSelectedAddressId(defaultAddress.id);
            setDelivery(current => ({ ...current, ...deliveryFromSavedAddress(defaultAddress) }));
          }
        }
        const cart = await data(await fetch('/api/portal/storefront/cart', { cache: 'no-store', signal: orderRequestSignal() }));
        setRevision(cart.revision);
        const merged = new Map<string, CartItem>();
        for (const item of [...cart.items, ...current]) {
          const key = `${item.productId}|${item.sku}|${item.currency}`;
          const previous = merged.get(key);
          const quantity = item.quantity + (previous?.quantity || 0);
          if (quantity > 100) throw new Error('merge_limit');
          merged.set(key, { ...item, quantity });
        }
        if (merged.size > 50) throw new Error('merge_limit');
        current = [...merged.values()];
        if (readGuestCart().length) {
          const result = await data(await fetch('/api/portal/storefront/cart', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ revision: cart.revision, items: current }), signal: orderRequestSignal() }));
          current = result.items; setRevision(result.revision); localStorage.removeItem(guestCartKey);
        } else current = cart.items;
      } else {
        setStatus(auth?.user ? 'ownerOnly' : 'guest');
        if(!auth?.user){
          try{
            const token=sessionStorage.getItem('alsvid-guest-order-active-token-v1')||'';
            const id=token?sessionStorage.getItem(`alsvid-guest-order-request-v1:${token}`)||'':'';
            if(/^[0-9a-f]{64}$/i.test(token)&&/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))setPendingGuestOrder({id,token});
          }catch{}
        }
      }
      setItems(current);
      if (!current.length) setStep(previous => previous === 3 ? 3 : 1);
      notifyCartChanged();
      const ids = [...new Set(current.map((item: CartItem) => item.productId))];
      const rows = await Promise.all(ids.map(async productId => {
        const query = `?lang=${locale}`;
        const [productResponse, offersResponse] = await Promise.all([
          fetch(`/api/catalog/products/${encodeURIComponent(productId)}${query}`, { cache: 'no-store', signal: orderRequestSignal() }),
          fetch(`/api/catalog/products/${encodeURIComponent(productId)}/offers${query}`, { cache: 'no-store', signal: orderRequestSignal() }),
        ]);
        if (!productResponse.ok || !offersResponse.ok) throw new Error('unavailable');
        return [productId, { product: await productResponse.json(), offers: await offersResponse.json() }] as const;
      }));
      setDetails(Object.fromEntries(rows));
    } catch (cause: any) { setError(cause.message === 'merge_limit' ? t.mergeLimit : t.error); }
    finally { setLoading(false); }
  };

  useEffect(() => { void load(); }, [locale,initialOrderId]);
  useEffect(() => { setStep(initialOrderId?3:initialStep); }, [initialStep,initialOrderId]);
  const trackedCheckoutRef = useRef(false);
  useEffect(() => {
    if (step !== 2 || !items.length || trackedCheckoutRef.current) return;
    trackedCheckoutRef.current = true;
    trackEcomEvent({ event: 'BeginCheckout', productId: items[0]?.productId, sku: items[0]?.sku, currency: items[0]?.currency });
  }, [step, items]);

  const save = async (next: CartItem[]) => {
    setBusy(true); setError('');
    try {
      if (status === 'owner') {
        const result = await data(await fetch('/api/portal/storefront/cart', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ revision, items: next }), signal: orderRequestSignal() }));
        setRevision(result.revision); setItems(result.items);
        notifyCartChanged();
      } else {
        localStorage.setItem(guestCartKey, JSON.stringify(next)); setItems(next); notifyCartChanged();
      }
      setSuccess(false);
    } catch { setError(t.error); }
    finally { setBusy(false); }
  };

  const available = items.length > 0 && items.every(item => details[item.productId]?.offers.some(offer => offer.sku === item.sku && offer.currency === item.currency && Number(amountCents(offer.unitPrice)) > 0));
  const currencies = [...new Set(items.map(item => item.currency))];
  const totals = new Map<string, number>();
  for (const item of items) {
    const offer = details[item.productId]?.offers.find(row => row.sku === item.sku && row.currency === item.currency);
    const cents = offer && amountCents(offer.unitPrice);
    if (cents !== null && cents !== undefined) totals.set(item.currency, (totals.get(item.currency) || 0) + cents * item.quantity);
  }

  const sendGuestOrder = async (request: { payload: GuestOrderRequest; key: string }) => {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const result = await data(await fetch('/api/guest/storefront/orders/submit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request.payload), signal: AbortSignal.timeout(15_000) }));
      if (!result || result.id !== request.payload.id || typeof result.status !== 'string') throw new Error('unconfirmed');
      setGuestToken(request.payload.token);
      try{sessionStorage.setItem(guestOrderTokenKey(result.id),request.payload.token);sessionStorage.removeItem(request.key);sessionStorage.removeItem('alsvid-guest-order-active-token-v1')}catch{setGuestStorageWarning(true)}
      try{localStorage.removeItem(guestCartKey)}catch{}
      pendingGuestRequest.current = null;
      setPendingGuestOrder(null);
      setOrderId(result.id);setSubmittedStatus(result.status);setItems([]);setSuccess(true);setUnclaimedGuestOrder(false);navigateStep(3);window.history.replaceState(null,'','/'+locale+'/cart?order='+encodeURIComponent(result.id));notifyCartChanged();
    } catch (cause) {
      const status = typeof cause === 'object' && cause !== null && 'status' in cause ? Number(cause.status) : 0;
      if (status > 0 && status < 500 && status !== 409) {
        pendingGuestRequest.current = null;
        setPendingGuestOrder(null);
        setError(t.submitError);
        return;
      }
      setPendingGuestOrder({ id: request.payload.id, token: request.payload.token });
      setError('');
    } finally { setBusy(false); }
  };

  const checkPendingGuestOrder = async () => {
    if (!pendingGuestOrder || busy) return;
    setBusy(true); setError('');
    try {
      const order = await data(await fetch('/api/guest/storefront/orders/lookup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(pendingGuestOrder), signal: AbortSignal.timeout(15_000) }));
      if (order?.id !== pendingGuestOrder.id || typeof order.status !== 'string') throw new Error('invalid response');
      const recovered = pendingGuestOrder;
      pendingGuestRequest.current = null;
      setPendingGuestOrder(null);setOrderId(recovered.id);setGuestToken(recovered.token);setSubmittedStatus(order.status);setSuccess(true);setStatus('guest');setStep(3);setUnclaimedGuestOrder(false);
      try{sessionStorage.setItem(guestOrderTokenKey(recovered.id),recovered.token)}catch{setGuestStorageWarning(true)}
      if(order.delivery){setDelivery(current=>({...current,...order.delivery}));setGuestEmail(order.delivery.email||'')}
      window.history.replaceState(null,'','/'+locale+'/cart?order='+encodeURIComponent(recovered.id));
    } catch (cause) {
      setError(isTransientRequestFailure(cause) ? recoveryUnavailableCopy[locale] : guestOrderCopy[locale].recoveryFailed);
    } finally { setBusy(false); }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (busy || !available || currencies.length !== 1) return;
    setBusy(true); setError('');
    try {
      const guest=status!=='owner';
      let token='';
      let requestId='';
      let key='';
      try {
        token=guest?(sessionStorage.getItem('alsvid-guest-order-active-token-v1')||newGuestOrderToken()):'';
        if(guest)sessionStorage.setItem('alsvid-guest-order-active-token-v1',token);
        key = guest?`alsvid-guest-order-request-v1:${token}`:`alsvid-order-request-v1:${accountId}:${revision}`;
        requestId = sessionStorage.getItem(key)||'';
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) { requestId = uuidv7(); sessionStorage.setItem(key, requestId); }
      } catch {
        setError(sessionStorageError[locale]);
        return;
      }
      const requestItems = items.map(item => {
        const offer = details[item.productId]?.offers.find(row => row.sku === item.sku && row.currency === item.currency);
        if (!offer) throw new Error('unavailable');
        return { ...item, unitPrice: offer.unitPrice };
      });
      const payload=guest?{id:requestId,token,delivery:{...delivery,email:guestEmail},items:requestItems}:{id:requestId,cartRevision:revision,delivery,items:requestItems};
      if(guest){
        const request = { payload: payload as GuestOrderRequest, key };
        pendingGuestRequest.current = request;
        await sendGuestOrder(request);
        return;
      }
      const endpoint=guest?'/api/guest/storefront/orders/submit':'/api/portal/storefront/orders';
      const result = await data(await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: orderRequestSignal() }));
      if (!result || result.id !== requestId || typeof result.status !== 'string') throw new Error('invalid response');
      try{sessionStorage.removeItem(key);localStorage.removeItem(key)}catch{}
      setOrderId(result.id);setSubmittedStatus(result.status);setItems([]);setSuccess(true);setUnclaimedGuestOrder(false);navigateStep(3);window.history.replaceState(null,'','/'+locale+'/cart?order='+encodeURIComponent(result.id));notifyCartChanged();
    } catch (cause: any) { setError(cause.message === 'unavailable' ? t.unavailable : t.submitError); }
    finally { setBusy(false); }
  };

  const applySavedAddress = (id: string) => {
    const address = savedAddresses.find(item => item.id === id && item.addressType !== 'billing');
    if (!address) return;
    setSelectedAddressId(id);
    setDelivery(current => ({ ...current, ...deliveryFromSavedAddress(address) }));
  };

  const recoverGuestOrder=async(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault();if(recoveryBusy)return;setRecoveryBusy(true);setRecoveryError('');setError('');
    try{
      const id=recoveryId.trim();const token=recoveryToken.trim();
      const order=await data(await fetch('/api/guest/storefront/orders/lookup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,token}),signal:AbortSignal.timeout(15_000)}));
      if(order?.id!==id||typeof order.status!=='string')throw Error('invalid response');
      setGuestStorageWarning(false);setOrderId(id);setGuestToken(token);setSubmittedStatus(order.status);setSuccess(true);setStatus('guest');setStep(3);setUnclaimedGuestOrder(false);
      try{sessionStorage.setItem(guestOrderTokenKey(id),token)}catch{setGuestStorageWarning(true)}
      if(order.delivery){setDelivery(current=>({...current,...order.delivery}));setGuestEmail(order.delivery.email||'')}
      window.history.replaceState(null,'','/'+locale+'/cart?order='+encodeURIComponent(id));
    }catch(cause){setRecoveryError(isTransientRequestFailure(cause)?recoveryUnavailableCopy[locale]:guestOrderCopy[locale].recoveryFailed)}finally{setRecoveryBusy(false)}
  };

  const claimGuestOrder=async()=>{
    const token=guestToken;if(!token||!orderId||claimBusy)return;
    setClaimBusy(true);setClaimMessage('');
    try{const result=await data(await fetch(`/api/portal/storefront/orders/${encodeURIComponent(orderId)}/claim`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token}),signal:orderRequestSignal()}));if(result?.id!==orderId)throw Error('invalid response');try{sessionStorage.removeItem(guestOrderTokenKey(orderId))}catch{}setUnclaimedGuestOrder(false);setStatus('owner');setGuestToken('');setClaimMessage(guestOrderCopy[locale].claimed)}catch{setClaimMessage(guestOrderCopy[locale].claimFailed)}finally{setClaimBusy(false)}
  };

  const loginHref = `/${locale}/account?returnTo=${encodeURIComponent(`/${locale}/cart`)}`;
  const claimLoginHref = `/${locale}/account?returnTo=${encodeURIComponent(`/${locale}/cart?order=${orderId}`)}`;
  return <main className="container cart-page">
    <p className="eyebrow">ALSVID / {UI.cart[locale]}</p>
    <nav className="transaction-steps" aria-label={flow.review} style={{display:'flex',alignItems:'center',gap:'clamp(12px,4vw,48px)',margin:'0 0 28px',flexWrap:'wrap'}}>
      {([flow.cart,flow.checkout,flow.complete] as const).map((label,i)=><span key={label} aria-current={step===i+1?'step':undefined} style={{fontWeight:step===i+1?700:400,opacity:step===i+1?1:0.65}}>{i+1}. {label}{i<2?'  →':''}</span>)}
    </nav>
    <h1>{step===1?flow.cart:step===2?flow.checkout:flow.complete}</h1>{step!==3&&<p className="lede">{t.note}</p>}
    {loading && <p role="status">{t.loading}</p>}
    {!loading && status === 'ownerOnly' && items.length > 0 && <section className="cart-notice"><p>{t.login}</p><a className="button" href={loginHref}>{t.loginButton}</a></section>}
    {!loading && error && <p className="cart-error" role="alert">{error} <button type="button" onClick={() => void load()}>{t.retry}</button></p>}
    {!loading && pendingGuestOrder && !success && <section className="cart-notice" aria-live="polite"><h2>{guestOrderCopy[locale].unknown}</h2><p>{flow.order}: <strong>{pendingGuestOrder.id}</strong></p><p>{guestOrderCopy[locale].recoveryCode}: <strong>{pendingGuestOrder.token}</strong></p><button className="button" type="button" disabled={busy} onClick={() => void checkPendingGuestOrder()}>{guestOrderCopy[locale].check}</button><button className="cart-view-link" type="button" disabled={busy || !pendingGuestRequest.current} onClick={() => pendingGuestRequest.current && void sendGuestOrder(pendingGuestRequest.current)}>{guestOrderCopy[locale].retrySame}</button></section>}
    {!loading && !error && status !== 'ownerOnly' && success && step === 3 && <section className="cart-success" role="status"><h2>{orderStatuses[locale][submittedStatus]||submittedStatus}</h2>{submittedStatus==='submitted'&&<p>{t.success}</p>}<p>{flow.order}: <strong>{orderId}</strong></p>{guestToken&&<p>{guestOrderCopy[locale].recoveryCode}: <strong>{guestToken}</strong></p>}{guestStorageWarning&&<p role="alert">{guestOrderCopy[locale].storageWarning}</p>}{delivery.address&&<p>{delivery.name} · {delivery.address} · {delivery.postalCode} {delivery.city} · {delivery.country}</p>}{(status==='guest'||unclaimedGuestOrder)&&<p>{guestOrderCopy[locale].note}</p>}{claimMessage&&<p role="status">{claimMessage}</p>}{unclaimedGuestOrder&&<button className="button" type="button" disabled={claimBusy} onClick={()=>void claimGuestOrder()}>{claimBusy?'…':guestOrderCopy[locale].claim}</button>}{status==='guest'&&<a className="button" href={claimLoginHref}>{t.loginButton}</a>}{status==='owner'&&!unclaimedGuestOrder&&<Link className="button" href={`/${locale}/account`}>{flow.orders}</Link>}</section>}
    {!loading && !error && !success && !items.length && <><section className="cart-notice"><p>{t.empty}</p><a className="button" href={`/${locale}/e-bikes`}>{t.browse}</a></section><section className="cart-checkout"><h2>{guestOrderCopy[locale].recoveryTitle}</h2><form onSubmit={recoverGuestOrder}><label>{guestOrderCopy[locale].recoveryId}<input required maxLength={36} value={recoveryId} onChange={event=>setRecoveryId(event.target.value)} /></label><label>{guestOrderCopy[locale].recoveryToken}<input required minLength={64} maxLength={64} autoComplete="off" value={recoveryToken} onChange={event=>setRecoveryToken(event.target.value)} /></label><button className="button" disabled={recoveryBusy}>{recoveryBusy?'…':guestOrderCopy[locale].recoverySubmit}</button>{recoveryError&&<p role="alert">{recoveryError}</p>}</form></section></>}
    {!loading && !error && !success && items.length > 0 && <>
      {step===1&&<div className="cart-lines">{items.map((item, index) => {
        const product = details[item.productId]?.product;
        const offer = details[item.productId]?.offers.find(row => row.sku === item.sku && row.currency === item.currency);
        const key = `${item.productId}:${item.sku}:${item.currency}`;
        return <article className="cart-line" key={key}>
          {product?.images[0]?.url && <img src={product.images[0].url} alt="" />}
          <div className="cart-line-main"><h2>{product?.title || item.sku}</h2><p>{item.sku}{offer ? ` · ${offer.spec} · ${offer.color}` : ''}</p><strong>{offer ? `${offer.currency} ${offer.unitPrice}` : t.unavailable}</strong></div>
          <label>{t.quantity}<input type="number" min="1" max="100" value={quantities[key] ?? String(item.quantity)} onChange={event => setQuantities(current => ({ ...current, [key]: event.target.value }))} /></label>
          <div className="cart-line-actions"><button type="button" disabled={busy} onClick={() => { const quantity = Number(quantities[key] ?? item.quantity); if (Number.isSafeInteger(quantity) && quantity >= 1 && quantity <= 100) { void save(items.map((row, i) => i === index ? { ...row, quantity } : row)); setQuantities(current => { const next = { ...current }; delete next[key]; return next; }); } }}>{t.save}</button><button type="button" disabled={busy} onClick={() => void save(items.filter((_, i) => i !== index))}>{t.remove}</button></div>
        </article>;
      })}</div>}
      {step===2&&<section aria-label={flow.review}><h2>{flow.review}</h2>{items.map(item=><p key={`${item.productId}|${item.sku}|${item.currency}`}>{details[item.productId]?.product.title||item.sku} · {item.quantity} × {item.sku}</p>)}</section>}
      {available && [...totals.entries()].map(([currency, cents]) => <p className="cart-subtotal" key={currency}>{t.subtotal} · {currency} <strong>{(cents / 100).toFixed(2)}</strong></p>)}
      {step===1 && available && currencies.length===1 && <button className="button" type="button" disabled={busy||Object.keys(quantities).length>0} onClick={()=>navigateStep(2)}>{flow.next}</button>}
      {step===2 && <button type="button" className="cart-view-link" onClick={()=>navigateStep(1)} disabled={busy}>{flow.back}</button>}
      {step===2 && <p>{flow.shipping}</p>}
      {step===2 && status !== 'ownerOnly' && available && currencies.length === 1 && !pendingGuestOrder && <form className="cart-checkout" onSubmit={submit}><h2>{t.request}</h2>{status==='owner'&&savedAddresses.some(address=>address.addressType!=='billing')&&<label>{t.savedAddress}<select value={selectedAddressId} onChange={event=>{const id=event.target.value;setSelectedAddressId(id);if(id)applySavedAddress(id)}}><option value="">{t.chooseAddress}</option>{savedAddresses.filter(address=>address.addressType!=='billing').map(address=><option key={address.id} value={address.id}>{address.label||address.recipientName} · {address.city} · {address.countryCode}</option>)}</select></label>}{status==='guest'&&<label>{guestOrderCopy[locale].email}<input type="email" autoComplete="email" required maxLength={254} value={guestEmail} onChange={event=>setGuestEmail(event.target.value)} /></label>}{(Object.keys(delivery) as (keyof typeof delivery)[]).map(field => <label key={field}>{t[field]}<input required maxLength={field === 'address' ? 500 : field === 'phone' ? 80 : field==='postalCode'?40:field==='country'?100:120} value={delivery[field]} onChange={event => setDelivery(current => ({ ...current, [field]: event.target.value }))} /></label>)}<button className="button" disabled={busy}>{busy ? '…' : t.request}</button></form>}
    </>}
  </main>;
}
