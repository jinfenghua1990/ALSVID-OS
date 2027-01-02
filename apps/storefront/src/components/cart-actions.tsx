'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { Locale, Offer, ProductAvailability } from '@/lib/alsvid-api';
import { UI } from '@/lib/ui-text';
import { defaultShippingAddress, deliveryFromSavedAddress, type SavedShippingAddress } from '@/lib/saved-address.mjs';
import { ownerCartUrl, withCartLock, MergeConflict, type MergeReview, mergeOwnerCart, saveGuestChanges, cartLineKey, cartLineState, catalogLineMissing, matchesSubmittedCart, clearPendingGuestRequest, guestCartKey, notifyCartChanged, readGuestCart } from './cart-storage';
import { openCartDrawerEvent } from './cart-drawer';
import { uuidv7 } from '@/lib/uuid';
import { currencyMajor, currencyMinor } from '@/lib/format';
import { trackEcomEvent } from '@/lib/ecom-events';
import { colorSwatch, humanColor, mapOfferColors, presentOffers } from '@/lib/offer-presentation';
import { isValidEmail, quantityErrorKind } from '@/lib/form-validation.mjs';

const copy = {
  de: { add: 'Zur Anfrage hinzufügen', adding: 'Wird hinzugefügt…', view: 'Anfrage ansehen', error: 'Der Warenkorb konnte nicht aktualisiert werden. Bitte erneut versuchen.', priceUpdated: 'Der Preis wurde aktualisiert. Bitte prüfen Sie den neuen Preis und versuchen Sie es erneut.', unavailable: 'Diese Konfiguration ist derzeit nicht verfügbar. Bitte versuchen Sie es später erneut.', added: 'Zur Anfrage hinzugefügt', configuration: 'Konfiguration auswählen', quantity: 'Menge', decrease: 'Menge verringern', increase: 'Menge erhöhen', quantityLimit: 'Pro Konfiguration sind höchstens 100 Stück erlaubt.', quantityHint: 'Bitte eine Menge zwischen 1 und 100 eingeben.', qtyEmpty: 'Bitte eine Menge eingeben.', qtyInteger: 'Bitte eine ganze Zahl eingeben.', qtyMin: 'Die Menge muss mindestens 1 sein.', qtyMax: 'Höchstens 100 Stück pro Konfiguration.', limit: 'Der Warenkorb kann höchstens 50 verschiedene Artikel enthalten.' },
  en: { add: 'Add to request', adding: 'Adding…', view: 'View request', error: 'The cart could not be updated. Please try again.', priceUpdated: 'The price has changed. Review the updated price and try again.', unavailable: 'This configuration is currently unavailable. Please try again later.', added: 'Added to your request', configuration: 'Choose a configuration', quantity: 'Quantity', decrease: 'Decrease quantity', increase: 'Increase quantity', quantityLimit: 'You can add up to 100 units of each configuration.', quantityHint: 'Enter a quantity between 1 and 100.', qtyEmpty: 'Enter a quantity.', qtyInteger: 'Enter a whole number.', qtyMin: 'Quantity must be at least 1.', qtyMax: 'At most 100 units per configuration.', limit: 'Your cart can contain up to 50 different items.' },
  zh: { add: '加入订购申请', adding: '正在加入…', view: '查看申请', error: '购物车更新失败，请重试。', priceUpdated: '商品价格已更新，请核对新价格后重试。', unavailable: '此配置暂不可购买，请稍后重试。', added: '已加入订购申请', configuration: '选择配置', quantity: '数量', decrease: '减少数量', increase: '增加数量', quantityLimit: '每种配置最多 100 件。', quantityHint: '请输入 1 到 100 之间的数量。', qtyEmpty: '请输入数量。', qtyInteger: '数量须为整数。', qtyMin: '数量至少为 1。', qtyMax: '每种配置最多 100 件。', limit: '购物车最多容纳 50 种不同商品。' },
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

const SPEC_LABELS:Record<string,string>={ULT:'Ultra',STD:'Standard',PRO:'Pro',MAX:'Max',PLUS:'Plus'};
function humanSpec(value:string){return SPEC_LABELS[value.trim().toUpperCase()]||value}

async function data(response: Response) {
  const body = await response.json().catch(() => null);
  if (!response.ok) throw Object.assign(new Error(body?.error || 'Request failed'), { status: response.status, code: body?.code });
  return body;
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
  const format = (value: string) => currencyMajor(Number(value), preview.currency, locale);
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

export function CartActions({ locale, productId, productSlug, offers: rawOffers, availability, giftPreview, compact = false }: { locale: Locale; productId: string; productSlug?: string; offers: Offer[]; availability?: ProductAvailability | null; giftPreview?: PurchaseGiftPreview | null; compact?: boolean }) {
  // 呈现层颜色纠正（A1 Ultra 灰紫、隐藏 GRN / L1 Pro 紫）；原 SKU 不变，询价不受影响。
  const offers = useMemo(() => presentOffers(productSlug, rawOffers), [productSlug, rawOffers]);
  const router = useRouter();
  const t = copy[locale];
  const [selected, setSelected] = useState(() => offers[0] ? `${offers[0].sku}|${offers[0].currency}` : '');
  const [quantity, setQuantity] = useState(1);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [messageIsError, setMessageIsError] = useState(false);
  const cartHref = `/${locale}/cart`;
  const selectedOffer = useMemo(() => offers.find(offer => `${offer.sku}|${offer.currency}` === selected), [offers, selected]);
  const stock=selectedOffer?availability?.items?.find(item=>item.sku===selectedOffer.sku)?.available??(availability?.items?.length?undefined:availability?.available):undefined;
  const blocked=!selectedOffer||stock!==true;
  const money=(value:string,currency:string)=>currencyMajor(Number(value),currency,locale);

  const offersKey = offers.map(offer => `${offer.sku}|${offer.currency}`).join(',');
  useEffect(() => {
    setSelected(offers[0] ? `${offers[0].sku}|${offers[0].currency}` : '');
  }, [productId, offersKey]);
  useEffect(() => { setQuantity(1); }, [productId]);

  const add = async (direct=false) => {
    if (!selectedOffer || busy || blocked || !Number.isSafeInteger(quantity)||quantity<1||quantity>100) return;
    setBusy(true); setMessage(''); setMessageIsError(false);
    try {
      const base='/api/catalog/products/'+encodeURIComponent(productId), query='?lang='+locale;
      const [freshOffers,freshStock,auth]=await Promise.all([
        fetch(base+'/offers'+query,{cache:'no-store',signal:orderRequestSignal()}).then(data),
        fetch(base+'/availability'+query,{cache:'no-store',signal:orderRequestSignal()}).then(data),
        fetch('/api/auth/status',{cache:'no-store',signal:orderRequestSignal()}),
      ]);
      const fresh=Array.isArray(freshOffers)&&freshOffers.find((offer:Offer)=>offer.sku===selectedOffer.sku&&offer.currency===selectedOffer.currency);
      if(!fresh||!(Number(amountCents(fresh.unitPrice))>0)||fresh.unitPrice!==selectedOffer.unitPrice)throw new Error('offer changed');
      const freshItemAvailable=freshStock?.items?.find((item:{sku:string;available:boolean|null})=>item.sku===selectedOffer.sku)?.available;
      const freshAvailable=freshItemAvailable??(freshStock?.items?.length?undefined:freshStock?.available);
      if(freshAvailable!==true)throw new Error('unavailable');
      if(!auth.ok&&auth.status!==401&&auth.status!==403)throw new Error('auth unavailable');
      const user=auth.ok?(await auth.json())?.user:null;
      const serverCart=user?.role==='owner'?await data(await fetch(ownerCartUrl(String(user.id)),{cache:'no-store',signal:orderRequestSignal()})):null;
      if(user?.role==='owner'&&(!Array.isArray(serverCart?.items)||!Number.isSafeInteger(serverCart?.revision)))throw new Error('invalid cart');
      const requested:CartItem={productId,sku:selectedOffer.sku,currency:selectedOffer.currency,quantity};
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
      // 「Anfrage fortsetzen」是继续已有申请：同配置已在袋中时只跳转，
      // 不静默再加一件；不在袋中才按所选数量加入。
      const alreadyInBag=[...(serverCart?.items||[]),...guest].some(row=>row.productId===productId&&row.sku===selectedOffer.sku&&row.currency===selectedOffer.currency);
      if(!(direct&&alreadyInBag)){
        const combined=merge([...(serverCart?.items||[]),...guest,requested]);
        if(serverCart){
          // Do not clear guest items here; the existing cart-page merge flow handles them.
          const items=merge([...serverCart.items,requested]);
          await data(await fetch('/api/portal/storefront/cart',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({expectedAccountId:String(user.id),revision:serverCart.revision,items}),signal:orderRequestSignal()}));
        }else{
          // Guest selections are local; a catalog response is not a server cart acknowledgement.
          await withCartLock(async () => saveGuestChanges(guest, combined));
        }
        notifyCartChanged();
        trackEcomEvent({ event: 'AddToCart', productId, sku: selectedOffer.sku, currency: selectedOffer.currency });
      }
      setMessage(t.added);
      if(direct)window.location.assign(cartHref+'?step=checkout');
      else window.dispatchEvent(new Event(openCartDrawerEvent));
    } catch (error) { setMessageIsError(true); if(error instanceof Error&&error.message==='offer changed'){setMessage(t.priceUpdated);router.refresh()}else if(error instanceof Error&&error.message==='unavailable')setMessage(t.unavailable);else setMessage(error instanceof Error && error.message === 'maximum items' ? t.limit : error instanceof Error && error.message === 'maximum quantity' ? t.quantityLimit : t.error); }
    finally { setBusy(false); }
  };
  // 粘性栏与主区一致：价格报当前数量的总价，数量一并同步。
  useEffect(()=>{const cents=selectedOffer?amountCents(selectedOffer.unitPrice):null;const validQuantity=Number.isSafeInteger(quantity)&&quantity>=1&&quantity<=100;window.dispatchEvent(new CustomEvent('alsvid:purchase-config',{detail:{productId,price:selectedOffer&&cents!==null?money(((cents*(validQuantity?quantity:1))/100).toFixed(2),selectedOffer.currency):'',quantity:validQuantity?quantity:1,disabled:!selectedOffer||blocked||busy||!validQuantity,images:selectedOffer?.images||[]}}))},[productId,selectedOffer?.sku,selectedOffer?.unitPrice,selectedOffer?.currency,blocked,busy,quantity,locale]);
  // mode:'add'（粘性栏「加入询价」）与主区加入钮一致：按主区数量加入并开抽屉；
  // 无 mode 的旧调用保持直达 checkout 的「继续询价」语义。
  useEffect(()=>{const handler=(event:Event)=>{const detail=(event as CustomEvent).detail;if(detail?.productId===productId)void add(detail.mode!=='add')};window.addEventListener('alsvid:purchase-now',handler);return()=>window.removeEventListener('alsvid:purchase-now',handler)},[productId,selectedOffer,blocked,busy,quantity]);

  return <div className={'cart-actions purchase-controls'+(compact?' purchase-controls--compact':'')} id={compact?'purchase-controls-'+productId:'purchase-controls'}>
    <div className="purchase-price" aria-live="polite">{selectedOffer?money(selectedOffer.unitPrice,selectedOffer.currency):UI.priceOnRequest[locale]}{selectedOffer?.referencePrice&&Number(selectedOffer.referencePrice)>Number(selectedOffer.unitPrice)&&<div className="price-reference"><del>{money(selectedOffer.referencePrice,selectedOffer.currency)}</del><small>{locale==='de'?'Niedrigster Preis der 30 Tage vor der Preisermäßigung':locale==='en'?'Lowest price in the 30 days before the reduction':'降价前30天最低售价'}</small></div>}</div>
    {offers.length>0&&<fieldset className="purchase-variants"><legend>{t.configuration}</legend><div className="variant-options">{offers.map(offer=>{const key=offer.sku+'|'+offer.currency;return <label className={'variant-option'+(selected===key?' selected':'')} key={key}><input type="radio" name={'configuration-'+productId} checked={selected===key} onChange={()=>setSelected(key)}/><span className="variant-option__label"><strong><i className="variant-swatch" aria-hidden="true" style={colorSwatch(offer.color)?{backgroundColor:colorSwatch(offer.color)}:undefined}/>{offer.color?humanColor(offer.color,locale):humanSpec(offer.spec||offer.sku)}</strong><small>{offer.spec?humanSpec(offer.spec):offer.sku}</small></span></label>})}</div><p className="variant-color-note">{locale==='de'?'Die dargestellte Farbe kann je nach Bildschirm leicht abweichen. Die finale Farbe wird im Angebot bestätigt.':locale==='en'?'The colour shown may vary slightly by screen. The final colour is confirmed in the quote.':'屏幕显示的颜色可能略有差异；最终颜色以报价确认为准。'}</p></fieldset>}
    <p className="availability" aria-live="polite">{stock===false?UI.outOfStock[locale]:stock===true?UI.inStockGermany[locale]:UI.availabilityUnknown[locale]}</p>
    {!compact&&<div className="purchase-qty"><span>{t.quantity}</span><div><button type="button" aria-label={t.decrease} disabled={quantity<=1} onClick={()=>setQuantity(n=>Math.max(1,n-1))}>−</button><input aria-label={t.quantity} aria-invalid={quantityErrorKind(quantity)?true:undefined} aria-describedby={quantityErrorKind(quantity)?'purchase-qty-error-'+productId:undefined} type="number" inputMode="numeric" min="1" max="100" step="1" value={Number.isNaN(quantity)?'':quantity} onChange={e=>setQuantity(e.target.value===''?NaN:Number(e.target.value))}/><button type="button" aria-label={t.increase} disabled={quantity>=100} onClick={()=>setQuantity(n=>Number.isSafeInteger(n)?Math.min(100,n+1):1)}>+</button></div>{quantityErrorKind(quantity)&&<small id={'purchase-qty-error-'+productId} className="purchase-qty-error" role="alert">{t[({empty:'qtyEmpty',integer:'qtyInteger',min:'qtyMin',max:'qtyMax'} as const)[quantityErrorKind(quantity)!]]}</small>}</div>}
    {/* Only display a current, server-provided quote for this exact selection. */}
    {giftPreview && giftPreview.productId === productId && giftPreview.sku === selectedOffer?.sku && giftPreview.currency === selectedOffer?.currency && giftPreview.quantity === quantity && giftPreview.gifts.length > 0 && <PurchaseGiftSummary locale={locale} preview={giftPreview}/>}
    <button className="button" type="button" onClick={()=>add()} disabled={busy||!selectedOffer||blocked||!Number.isSafeInteger(quantity)||quantity<1||quantity>100}>{busy?t.adding:t.add}</button>
    {!compact&&<><button className="purchase-direct" type="button" onClick={()=>add(true)} disabled={busy||!selectedOffer||blocked||!Number.isSafeInteger(quantity)||quantity<1||quantity>100}>{locale==='de'?'Anfrage fortsetzen':locale==='en'?'Continue request':'继续订购申请'}</button><Link className="cart-view-link" href={cartHref}>{t.view} →</Link><p className="purchase-disclaimer">{locale==='de'?'Unverbindliche Bestellanfrage; keine Online-Zahlung.':locale==='en'?'Non-binding order request; no online payment.':'非约束性订购申请，暂不在线收款。'}</p></>}
    {message&&<p role={messageIsError?'alert':'status'}>{message}</p>}
  </div>;
}

const cartCopy = {
  de: { title: 'Ihre Anfrage', note: 'Dies ist eine unverbindliche Bestellanfrage. Bestand, Steuern und Versand werden noch bestätigt; eine Zahlung erfolgt nicht.', loading: 'Anfrage wird geladen…', empty: 'Ihre Anfrage ist leer.', browse: 'E-Bikes ansehen', login: 'Melden Sie sich mit einem freigeschalteten Kundenkonto an, um Ihre Bestellanfrage sicher zu senden.', loginButton: 'Anmelden und Anfrage senden', error: 'Anfrage oder Produktdaten konnten nicht geladen werden.', mergeLimit: 'Die Anfrage enthält zu viele Positionen oder Mengen zum Zusammenführen. Die Gastanfrage bleibt gespeichert.', retry: 'Erneut versuchen', remove: 'Entfernen', quantity: 'Anzahl', save: 'Menge speichern', subtotal: 'Zwischensumme', request: 'Bestellanfrage senden', name: 'Name', phone: 'Telefon', country: 'Land', city: 'Stadt', postalCode: 'Postleitzahl', address: 'Adresse', savedAddress: 'Gespeicherte Lieferadresse verwenden', chooseAddress: 'Adresse auswählen', success: 'Ihre Anfrage wurde übermittelt. ALSVID bestätigt Preis, Bestand und Lieferung.', submitError: 'Die Anfrage konnte nicht gesendet werden. Bitte prüfen Sie die Verbindung und versuchen Sie es erneut.', unavailable: 'Ein Produkt oder Preis ist nicht mehr verfügbar. Bitte entfernen Sie es und fügen Sie es erneut hinzu.', quantityHint: 'Bitte eine Menge zwischen 1 und 100 eingeben und speichern.', saveFirst: 'Bitte zuerst die geänderte Menge speichern.', fieldsRequired: 'Bitte alle Felder ausfüllen (keine reinen Leerzeichen).', noteLabel: 'Anmerkung (optional)', phoneInvalid: 'Bitte eine gültige Telefonnummer eingeben (mindestens 7 Ziffern).', postalInvalid: 'Bitte eine gültige Postleitzahl eingeben (Deutschland: 5 Ziffern).', requiredField: 'Bitte ausfüllen.', emailInvalid: 'Bitte eine gültige E-Mail-Adresse eingeben.', formInvalid: 'Bitte prüfen Sie die markierten Felder.', qtyEmpty: 'Bitte eine Menge eingeben und speichern.', qtyInteger: 'Die Menge muss eine ganze Zahl sein.', qtyMin: 'Die Menge muss mindestens 1 sein. Zum Entfernen „Entfernen“ wählen.', qtyMax: 'Höchstens 100 Stück pro Konfiguration.', recoveryIdRequired: 'Bitte die Anfragenummer eingeben.', recoveryTokenInvalid: 'Der Wiederherstellungscode hat 64 Zeichen. Bitte vollständig eingeben.' },
  en: { title: 'Your request', note: 'This is a non-binding order request. Stock, taxes and shipping will be confirmed by ALSVID; no payment is taken.', loading: 'Loading your request…', empty: 'Your request bag is empty.', browse: 'Explore E-Bikes', login: 'Sign in with an approved owner account to securely send your order request.', loginButton: 'Sign in to send request', error: 'The request or product details could not be loaded.', mergeLimit: 'This request has too many items or units to merge. Your guest request remains saved.', retry: 'Try again', remove: 'Remove', quantity: 'Quantity', save: 'Save quantity', subtotal: 'Items subtotal', request: 'Send order request', name: 'Name', phone: 'Phone', country: 'Country', city: 'City', postalCode: 'Postal code', address: 'Address', savedAddress: 'Use a saved shipping address', chooseAddress: 'Choose an address', success: 'Your request was sent. ALSVID will confirm price, stock and delivery.', submitError: 'The request could not be sent. Check your connection and try again.', unavailable: 'A product or price is no longer available. Remove it and add it again.', quantityHint: 'Enter a quantity between 1 and 100, then save.', saveFirst: 'Save the changed quantity first.', fieldsRequired: 'Please complete every field (spaces alone do not count).', noteLabel: 'Note (optional)', phoneInvalid: 'Please enter a valid phone number (at least 7 digits).', postalInvalid: 'Please enter a valid postal code (Germany: 5 digits).', requiredField: 'This field is required.', emailInvalid: 'Please enter a valid email address.', formInvalid: 'Please check the highlighted fields.', qtyEmpty: 'Enter a quantity, then save.', qtyInteger: 'Quantity must be a whole number.', qtyMin: 'Quantity must be at least 1. Use Remove to delete this item.', qtyMax: 'At most 100 units per configuration.', recoveryIdRequired: 'Enter the request number.', recoveryTokenInvalid: 'The recovery code is 64 characters. Please enter it in full.' },
  zh: { title: '询价袋', note: '此为不具约束力的订购申请，库存、税费与运费将由 ALSVID 确认，不会产生付款。', loading: '正在加载询价袋…', empty: '询价袋是空的。', browse: '浏览整车', login: '请使用已开通的车主账号登录，以安全提交订购申请。', loginButton: '登录并提交申请', error: '询价袋或商品数据加载失败。', mergeLimit: '询价袋条目或数量过多，无法合并。访客询价袋仍已保留。', retry: '重试', remove: '移除', quantity: '数量', save: '保存数量', subtotal: '商品小计', request: '提交订购申请', name: '姓名', phone: '电话', country: '国家', city: '城市', postalCode: '邮编', address: '地址', savedAddress: '使用已保存的收货地址', chooseAddress: '选择地址', success: '申请已提交，ALSVID 将确认价格、库存与配送。', submitError: '申请发送失败，请检查网络后重试。', unavailable: '某商品或价格已不可用，请移除后重新添加。', quantityHint: '请输入 1 到 100 之间的数量后保存。', saveFirst: '请先保存已修改的数量。', fieldsRequired: '请完整填写所有字段（不能只填空格）。', noteLabel: '备注（可选）', phoneInvalid: '请输入有效电话号码（至少 7 位数字）。', postalInvalid: '请输入有效邮编（德国为 5 位数字）。', requiredField: '此项必填。', emailInvalid: '请输入有效的电子邮箱。', formInvalid: '请检查标红的字段。', qtyEmpty: '请输入数量后保存。', qtyInteger: '数量须为整数。', qtyMin: '数量至少为 1；如需删除请点“移除”。', qtyMax: '每种配置最多 100 件。', recoveryIdRequired: '请输入申请编号。', recoveryTokenInvalid: '访客找回码为 64 位，请完整输入。' },
} satisfies Record<Locale, Record<string, string>>;

const cartIssues = {
  zh: { mixed: '每份申请只能使用一种币种，请移除其他币种的商品。', unavailable: '请移除已下架或价格不可用的商品，再继续申请。', remove: '移除所有不可用商品', changed: '商品或价格已变更，请重新加载并核对后再提交。' },
  en: { mixed: 'Each request must use one currency. Remove items in other currencies to continue.', unavailable: 'Remove unavailable items or items without a valid price to continue.', remove: 'Remove all unavailable items', changed: 'Items or prices have changed. Reload and review your request before submitting.' },
  de: { mixed: 'Pro Anfrage ist nur eine Währung möglich. Entfernen Sie Artikel in anderen Währungen.', unavailable: 'Entfernen Sie nicht verfügbare Artikel und Artikel ohne gültigen Preis.', remove: 'Alle nicht verfügbaren Artikel entfernen', changed: 'Artikel oder Preise haben sich geändert. Laden Sie die Seite neu und prüfen Sie Ihre Anfrage.' },
};
const transactionCopy = {
  zh: { cart:'询价袋', checkout:'确认申请', complete:'申请结果', next:'继续订购申请', back:'返回询价袋', order:'申请编号', pending:'订购申请已受理 · 尚未付款', orders:'查看我的订单', shipping:'运费与税费待确认，暂不支持在线付款。', review:'确认商品及收货信息' },
  en: { cart:'Request bag', checkout:'Review request', complete:'Request result', next:'Continue request', back:'Back to request bag', order:'Request number', pending:'Order request received · not paid', orders:'View my orders', shipping:'Shipping and taxes await confirmation. Online payment is not available.', review:'Review items and delivery details' },
  de: { cart:'Anfrage', checkout:'Anfrage prüfen', complete:'Anfragestatus', next:'Anfrage fortsetzen', back:'Zurück zur Anfrage', order:'Anfragenummer', pending:'Bestellanfrage erhalten · nicht bezahlt', orders:'Meine Bestellungen', shipping:'Versand und Steuern werden noch bestätigt. Online-Zahlung ist nicht verfügbar.', review:'Artikel und Lieferdaten prüfen' },
} as const;

type CartItem = { productId: string; sku: string; currency: string; quantity: number };
type CartProduct = { title: string; slug?: string; images: { url: string }[] };
type CartOffer = Offer;
type SavedAddress = SavedShippingAddress & { label: string };
type GuestOrderRequest = { id: string; token: string; delivery: Record<string, string>; items: (CartItem & { unitPrice: string })[] };
function amountCents(value: string) {
  if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ''] = value.split('.');
  return Number(whole!) * 100 + Number((fraction + '00').slice(0, 2));
}

const guestOrderTokenKey = (id: string) => `alsvid-guest-order-token-v1:${id}`;
const checkoutDraftKey = 'alsvid-cart-checkout-draft-v1';
function newGuestOrderToken() {
  return [...crypto.getRandomValues(new Uint8Array(32))].map(value => value.toString(16).padStart(2, '0')).join('');
}

const orderStatuses:Record<Locale,Record<string,string>>={
 zh:{submitted:'申请已提交，尚未付款',quoted:'已报价',accepted:'报价已接受',allocated:'库存已分配，等待付款',partially_paid:'部分付款',paid:'已付款',shipped:'已发货',delivered:'已收货',cancelled:'订单已取消',declined:'报价已拒绝'},
 en:{submitted:'Request submitted, not paid',quoted:'Quote issued',accepted:'Quote accepted',allocated:'Stock allocated, awaiting payment',partially_paid:'Partially paid',paid:'Paid',shipped:'Shipped',delivered:'Delivered',cancelled:'Order cancelled',declined:'Quote declined'},
 de:{submitted:'Anfrage eingereicht, nicht bezahlt',quoted:'Angebot erstellt',accepted:'Angebot angenommen',allocated:'Bestand reserviert, Zahlung offen',partially_paid:'Teilweise bezahlt',paid:'Bezahlt',shipped:'Versandt',delivered:'Zugestellt',cancelled:'Bestellung storniert',declined:'Angebot abgelehnt'},
};
export function CartPage({ locale, initialStep = 1, initialOrderId, visualOnly = false }: { locale: Locale; initialStep?: 1 | 2; initialOrderId?: string; visualOnly?: boolean }) {
  const t = cartCopy[locale];
  const [items, setItems] = useState<CartItem[]>([]);
  const [details, setDetails] = useState<Record<string, { product: CartProduct; offers: CartOffer[] }>>({});
  const [revision, setRevision] = useState(0);
  const [mergeReview, setMergeReview] = useState<MergeReview | null>(null);
  const [accountId, setAccountId] = useState('');
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [loading, setLoading] = useState(!visualOnly);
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
  const pendingGuestRequest = useRef<{ payload: GuestOrderRequest } | null>(null);
  const [recoveryId, setRecoveryId] = useState('');
  const [recoveryToken, setRecoveryToken] = useState('');
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [recoveryError, setRecoveryError] = useState('');
  const [unclaimedGuestOrder, setUnclaimedGuestOrder] = useState(false);
  const [claimMessage, setClaimMessage] = useState('');
  const [claimBusy, setClaimBusy] = useState(false);
  const flow = transactionCopy[locale];
  // 步骤切换入浏览器历史（pushState）：后退回上一步而非离开购物车，
  // 前进回下一步；组件不卸载，表单不丢。成功页仍 replace 成订单 URL。
  const successRef = useRef(false);
  successRef.current = success;
  const navigateStep = (next: 1 | 2 | 3) => {
    setStep(next);
    if(next!==3)window.history.pushState({alsvidCartStep:next},'','/'+locale+'/cart'+(next===2?'?step=checkout':''));
    window.scrollTo({top:0,behavior:'auto'});
  };
  useEffect(() => {
    if (visualOnly || initialOrderId) return;
    window.history.replaceState({alsvidCartStep:initialStep},'',window.location.href);
    const onPopState = (event: PopStateEvent) => {
      if (successRef.current) return;
      const params = new URLSearchParams(window.location.search);
      if (params.has('order')) return;
      const stateStep = (event.state as {alsvidCartStep?: number} | null)?.alsvidCartStep;
      setStep(stateStep===2||params.get('step')==='checkout'?2:1);
      window.scrollTo({top:0,behavior:'auto'});
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [locale, initialStep, initialOrderId, visualOnly]);
  const [delivery, setDelivery] = useState({ name: '', phone: '', country: '', city: '', postalCode: '', address: '', note: '' });
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [lineErrors, setLineErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [recoveryErrors, setRecoveryErrors] = useState<{ id?: string; token?: string }>({});
  // 表单草稿存 sessionStorage（仅本标签页会话）：后退离开再回来/刷新不丢已填内容，
  // 提交成功后清除。已恢复的草稿优先于默认收货地址，不被覆盖。
  const [draftReady, setDraftReady] = useState(false);
  const hasDraftRef = useRef(false);
  const clearCheckoutDraft = () => { hasDraftRef.current = false; try { sessionStorage.removeItem(checkoutDraftKey); } catch {} };
  useEffect(() => {
    if (visualOnly || initialOrderId) { setDraftReady(true); return; }
    try {
      const raw = sessionStorage.getItem(checkoutDraftKey);
      if (raw) {
        const draft = JSON.parse(raw) as { delivery?: Record<string, string>; guestEmail?: string; quantities?: Record<string, string> };
        if (draft.delivery) setDelivery(current => ({ ...current, ...Object.fromEntries(Object.entries(draft.delivery!).filter(([k, v]) => k in current && typeof v === 'string')) }));
        if (typeof draft.guestEmail === 'string') setGuestEmail(draft.guestEmail);
        if (draft.quantities && typeof draft.quantities === 'object') setQuantities(Object.fromEntries(Object.entries(draft.quantities).filter(([, v]) => typeof v === 'string')));
        hasDraftRef.current = Boolean(draft.guestEmail?.trim() || Object.values(draft.delivery || {}).some(v => typeof v === 'string' && v.trim()));
      }
    } catch {}
    setDraftReady(true);
  }, [visualOnly, initialOrderId]);
  useEffect(() => {
    if (!draftReady || visualOnly || success) return;
    try {
      const empty = !guestEmail.trim() && !Object.values(delivery).some(v => v.trim()) && !Object.keys(quantities).length;
      if (empty) sessionStorage.removeItem(checkoutDraftKey);
      else sessionStorage.setItem(checkoutDraftKey, JSON.stringify({ delivery, guestEmail, quantities }));
    } catch {}
  }, [draftReady, visualOnly, success, delivery, guestEmail, quantities]);
  // 全字段自定义三语校验：红框 + 字段下就近提示，提交时汇总并聚焦首个错误字段；
  // 表单 noValidate，不再出现随浏览器语言的原生气泡。
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const phoneValid = (value: string) => { const v = value.trim(); return /^\+?[0-9][0-9\s\-()\/]{5,30}$/.test(v) && v.replace(/\D/g, '').length >= 7; };
  const postalValid = (value: string, country: string) => { const v = value.trim(); return /^(de|deutschland|germany|德国)$/i.test(country.trim()) ? /^\d{5}$/.test(v) : /^[A-Za-z0-9][A-Za-z0-9\s-]{2,11}$/.test(v); };
  const fieldMessage = (field: string, value: string, country = delivery.country) => {
    const v = value.trim();
    if (!v) return t.requiredField;
    if (field === 'email') return isValidEmail(v) ? '' : t.emailInvalid;
    if (field === 'phone') return phoneValid(v) ? '' : t.phoneInvalid;
    if (field === 'postalCode') return postalValid(v, country) ? '' : t.postalInvalid;
    return '';
  };
  const validateField = (field: string, value: string, country = delivery.country) => {
    const message = fieldMessage(field, value, country);
    setFieldErrors(current => { const next = { ...current }; if (message) next[field] = message; else delete next[field]; return next; });
    return !message;
  };
  useEffect(() => { if (formError && !Object.keys(fieldErrors).length) setFormError(''); }, [fieldErrors, formError]);
  const qtyMessage = (raw: string) => { const kind = quantityErrorKind(raw); return kind ? t[({empty:'qtyEmpty',integer:'qtyInteger',min:'qtyMin',max:'qtyMax'} as const)[kind]] : ''; };
  const money=(cents:number,currency:string)=>currencyMinor(cents,currency,locale);

  const load = async (decision?: { review: MergeReview; add: boolean }) => {
    if (visualOnly) return; // No account/cart reads or guest-to-owner merge in visual review.
    setMergeReview(null);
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
      // 登录态故障不能装成访客：401/403 才 guest，5xx/网络错误进 error 态重试
      const authResponse = await fetch('/api/auth/status', { cache: 'no-store', signal: orderRequestSignal() });
      if (!authResponse.ok && authResponse.status !== 401 && authResponse.status !== 403) throw new Error('auth unavailable');
      const auth = authResponse.ok ? await authResponse.json() : null;
      let current: CartItem[] = readGuestCart();
      if (auth?.user?.role === 'owner') {
        setStatus('owner'); setAccountId(String(auth.user.id));
        const addressesResponse = await fetch('/api/portal/consumer/addresses', { cache: 'no-store', signal: orderRequestSignal() }).catch(() => null);
        if (addressesResponse?.ok) {
          const addresses = await addressesResponse.json().catch(() => []);
          const rows: SavedAddress[] = Array.isArray(addresses) ? addresses : [];
          setSavedAddresses(rows);
          const defaultAddress = defaultShippingAddress(rows);
          if (defaultAddress && !hasDraftRef.current) {
            setSelectedAddressId(defaultAddress.id);
            setDelivery(current => ({ ...current, ...deliveryFromSavedAddress(defaultAddress) }));
          }
        }
        const cart = await mergeOwnerCart(String(auth.user.id),
          async () => data(await fetch(ownerCartUrl(String(auth.user.id)), { cache: 'no-store', signal: orderRequestSignal() })),
          async body => data(await fetch('/api/portal/storefront/cart', {
            method: 'PUT', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({...body, expectedAccountId:String(auth.user.id)}), signal: orderRequestSignal(),
          })), decision);
        current = cart.items;
        setRevision(cart.revision);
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
      setQuantities(previous => cartLineState(current, previous));
      setLineErrors(previous => cartLineState(current, previous));
      if (!current.length) setStep(previous => previous === 3 ? 3 : 1);
      notifyCartChanged();
      const ids = [...new Set(current.map((item: CartItem) => item.productId))];
      const rows = await Promise.all(ids.map(async productId => {
        const query = `?lang=${locale}`;
        const [productResponse, offersResponse] = await Promise.all([
          fetch(`/api/catalog/products/${encodeURIComponent(productId)}${query}`, { cache: 'no-store', signal: orderRequestSignal() }),
          fetch(`/api/catalog/products/${encodeURIComponent(productId)}/offers${query}`, { cache: 'no-store', signal: orderRequestSignal() }),
        ]);
        if (catalogLineMissing(productResponse.status, offersResponse.status)) return null;
        const product = await productResponse.json();
        return [productId, { product, offers: mapOfferColors(product?.slug, await offersResponse.json() as Offer[]) }] as const;
      }));
      setDetails(Object.fromEntries(rows.filter(row => row !== null)));
    } catch (cause: any) {
      if (cause instanceof MergeConflict) setMergeReview(cause.review);
      setError(cause.message === 'merge_limit' ? t.mergeLimit : t.error);
    }
    finally { setLoading(false); }
  };

  useEffect(() => { void load(); }, [locale,initialOrderId,visualOnly]);
  useEffect(() => { if (!success) setStep(initialOrderId?3:initialStep); }, [initialStep,initialOrderId,success]);
  const trackedCheckoutRef = useRef(false);
  useEffect(() => {
    if (step !== 2 || !items.length || trackedCheckoutRef.current) return;
    trackedCheckoutRef.current = true;
    trackEcomEvent({ event: 'BeginCheckout', productId: items[0]?.productId, sku: items[0]?.sku, currency: items[0]?.currency });
  }, [step, items]);

  const save = async (next: CartItem[], savedKey?: string) => {
    setBusy(true); setError('');
    try {
      if (status === 'owner') {
        const result = await data(await fetch('/api/portal/storefront/cart', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expectedAccountId:accountId, revision, items: next }), signal: orderRequestSignal() }));
        setRevision(result.revision); setItems(result.items);
        notifyCartChanged();
      } else {
        await withCartLock(async () => saveGuestChanges(items, next)); setItems(next); notifyCartChanged();
      }
      const remaining = next.filter(item => cartLineKey(item) !== savedKey);
      setQuantities(previous => cartLineState(remaining, previous));
      setLineErrors(previous => cartLineState(remaining, previous));
      setSuccess(false);
    } catch { setError(t.error); }
    finally { setBusy(false); }
  };

  const validItems = items.filter(item => details[item.productId]?.offers.some(offer => offer.sku === item.sku && offer.currency === item.currency && Number(amountCents(offer.unitPrice)) > 0));
  const available = items.length > 0 && validItems.length === items.length;
  const hasDraftQuantity = Object.keys(quantities).length > 0;
  const currencies = [...new Set(items.map(item => item.currency))];
  const totals = new Map<string, number>();
  for (const item of items) {
    const offer = details[item.productId]?.offers.find(row => row.sku === item.sku && row.currency === item.currency);
    const cents = offer && amountCents(offer.unitPrice);
    if (cents !== null && cents !== undefined) totals.set(item.currency, (totals.get(item.currency) || 0) + cents * item.quantity);
  }

  const sendGuestOrder = async (request: { payload: GuestOrderRequest }) => {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const result = await data(await fetch('/api/guest/storefront/orders/submit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request.payload), signal: AbortSignal.timeout(15_000) }));
      if (!result || result.id !== request.payload.id || typeof result.status !== 'string') throw new Error('unconfirmed');
      setGuestToken(request.payload.token);
      try{sessionStorage.setItem(guestOrderTokenKey(result.id),request.payload.token);clearPendingGuestRequest(sessionStorage,result.id,request.payload.token)}catch{setGuestStorageWarning(true)}
      try{if(matchesSubmittedCart(readGuestCart(), request.payload.items)) localStorage.removeItem(guestCartKey)}catch{}
      pendingGuestRequest.current = null;
      setPendingGuestOrder(null);
      clearCheckoutDraft();
      setOrderId(result.id);setSubmittedStatus(result.status);setItems([]);setSuccess(true);setUnclaimedGuestOrder(false);navigateStep(3);window.history.replaceState(null,'','/'+locale+'/cart?order='+encodeURIComponent(result.id));notifyCartChanged();
    } catch (cause) {
      const status = typeof cause === 'object' && cause !== null && 'status' in cause ? Number(cause.status) : 0;
      const changed = status === 409 && cause instanceof Error && 'code' in cause && cause.code === 'CART_CHANGED';
      if (changed || (status >= 400 && status < 500 && status !== 409 && status !== 408)) {
        try { clearPendingGuestRequest(sessionStorage, request.payload.id, request.payload.token); } catch { setGuestStorageWarning(true); }
        pendingGuestRequest.current = null;
        setPendingGuestOrder(null);
        setError(changed ? cartIssues[locale].changed : t.submitError);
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
      setPendingGuestOrder(null);clearCheckoutDraft();setOrderId(recovered.id);setGuestToken(recovered.token);setSubmittedStatus(order.status);setSuccess(true);setStatus('guest');setStep(3);setUnclaimedGuestOrder(false);
      try {
        sessionStorage.setItem(guestOrderTokenKey(recovered.id), recovered.token);
        clearPendingGuestRequest(sessionStorage, recovered.id, recovered.token);
      } catch { setGuestStorageWarning(true); }
      if (matchesSubmittedCart(readGuestCart(), order.items)) {
        try { localStorage.removeItem(guestCartKey); notifyCartChanged(); } catch {}
      }
      if(order.delivery){setDelivery(current=>({...current,...order.delivery}));setGuestEmail(order.delivery.email||'')}
      window.history.replaceState(null,'','/'+locale+'/cart?order='+encodeURIComponent(recovered.id));
    } catch (cause) {
      // After a reload the original payload is gone. Keep its id and token
      // for idempotent submission, even if the original request is still in flight.
      if (!pendingGuestRequest.current && cause instanceof Error && 'status' in cause && cause.status === 404) {
        setPendingGuestOrder(null);
        return;
      }
      setError(isTransientRequestFailure(cause) ? recoveryUnavailableCopy[locale] : guestOrderCopy[locale].recoveryFailed);
    } finally { setBusy(false); }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (busy || pendingGuestOrder || hasDraftQuantity || !available || currencies.length !== 1) return;
    // required 挡不住纯空格：先 trim 再校验，提交的也是 trim 后的值。
    const trimmedDelivery=Object.fromEntries(Object.entries(delivery).map(([k,v])=>[k,v.trim()])) as typeof delivery;
    const trimmedEmail=guestEmail.trim();
    const {note:deliveryNote,...requiredDelivery}=trimmedDelivery;
    const errors: Record<string, string> = {};
    const checkOrder = [...(status==='guest'?['email']:[]),'name','phone','country','city','postalCode','address'];
    for (const field of checkOrder) {
      const message = fieldMessage(field, field==='email'?trimmedEmail:trimmedDelivery[field as keyof typeof trimmedDelivery], trimmedDelivery.country);
      if (message) errors[field] = message;
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length) {
      setFormError(t.formInvalid);
      const first = checkOrder.find(field => errors[field]);
      window.setTimeout(() => document.getElementById('cart-field-'+first)?.focus(), 0);
      return;
    }
    setDelivery(trimmedDelivery); if(status==='guest')setGuestEmail(trimmedEmail);
    setBusy(true); setError(''); setFormError('');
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
      const deliveryPayload=deliveryNote?trimmedDelivery:requiredDelivery;
      const payload=guest?{id:requestId,token,delivery:{...deliveryPayload,email:trimmedEmail},items:requestItems}:{id:requestId,cartRevision:revision,delivery:deliveryPayload,items:requestItems};
      if(guest){
        const request = { payload: payload as GuestOrderRequest };
        pendingGuestRequest.current = request;
        await sendGuestOrder(request);
        return;
      }
      const endpoint=guest?'/api/guest/storefront/orders/submit':'/api/portal/storefront/orders';
      const result = await data(await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: orderRequestSignal() }));
      if (!result || result.id !== requestId || typeof result.status !== 'string') throw new Error('invalid response');
      try{sessionStorage.removeItem(key);localStorage.removeItem(key)}catch{}
      clearCheckoutDraft();
      setOrderId(result.id);setSubmittedStatus(result.status);setItems([]);setSuccess(true);setUnclaimedGuestOrder(false);navigateStep(3);window.history.replaceState(null,'','/'+locale+'/cart?order='+encodeURIComponent(result.id));notifyCartChanged();
    } catch (cause: any) { setError(cause.message === 'unavailable' ? t.unavailable : t.submitError); }
    finally { setBusy(false); }
  };

  const applySavedAddress = (id: string) => {
    const address = savedAddresses.find(item => item.id === id && item.addressType !== 'billing');
    if (!address) return;
    setSelectedAddressId(id);
    setFieldErrors({});
    setDelivery(current => ({ ...current, ...deliveryFromSavedAddress(address) }));
  };

  const recoverGuestOrder=async(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault();if(recoveryBusy)return;
    const id=recoveryId.trim();const token=recoveryToken.trim();
    const errors: { id?: string; token?: string } = {};
    if (!id) errors.id = t.recoveryIdRequired;
    if (!/^[0-9a-f]{64}$/i.test(token)) errors.token = t.recoveryTokenInvalid;
    setRecoveryErrors(errors);
    if (Object.keys(errors).length) { window.setTimeout(() => document.getElementById(errors.id?'cart-recovery-id':'cart-recovery-token')?.focus(), 0); return; }
    setRecoveryBusy(true);setRecoveryError('');setError('');
    try{
      const order=await data(await fetch('/api/guest/storefront/orders/lookup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,token}),signal:AbortSignal.timeout(15_000)}));
      if(order?.id!==id||typeof order.status!=='string')throw Error('invalid response');
      setGuestStorageWarning(false);clearCheckoutDraft();setOrderId(id);setGuestToken(token);setSubmittedStatus(order.status);setSuccess(true);setStatus('guest');setStep(3);setUnclaimedGuestOrder(false);
      try{sessionStorage.setItem(guestOrderTokenKey(id),token);clearPendingGuestRequest(sessionStorage,id,token)}catch{setGuestStorageWarning(true)}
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
  return <main className="container cart-page flow-page">
    <p className="eyebrow flow-eyebrow">ALSVID / {UI.cart[locale]}</p>
    <ol className="transaction-steps" aria-label={flow.review}>
      {([flow.cart,flow.checkout,flow.complete] as const).map((label,i)=><li key={label} className={step===i+1?'is-current':step>i+1?'is-done':undefined} aria-current={step===i+1?'step':undefined}><span className="transaction-step__num" aria-hidden="true">{step>i+1?'✓':i+1}</span><span className="transaction-step__label">{label}</span></li>)}
    </ol>
    <h1>{step===1?flow.cart:step===2?flow.checkout:flow.complete}</h1>{step!==3&&<p className="lede">{t.note}</p>}
    {loading && <div className="flow-skeleton" role="status" aria-busy="true"><p>{t.loading}</p><span aria-hidden="true"/><span aria-hidden="true"/></div>}
    {!loading && status === 'ownerOnly' && items.length > 0 && <section className="cart-notice"><p>{t.login}</p><a className="button" href={loginHref}>{t.loginButton}</a></section>}
    {!loading && mergeReview && <section className="cart-notice" role="alert">
      <p>{{ zh:'账号购物车已变化，请核对数量。下列数量依次为账号、访客。', en:'Cart changed. Check quantities below (account / guest).', de:'Warenkorb geändert. Mengen prüfen (Konto / Gast).' }[locale]}</p>
      {mergeReview.guest.map(line=><p key={cartLineKey(line)}>{line.sku} ({line.currency}) · {mergeReview.server.find(row=>cartLineKey(row)===cartLineKey(line))?.quantity ?? 0} / {line.quantity}</p>)}
      <button type="button" onClick={()=>void load({review:mergeReview,add:false})}>{{zh:'保留账号数量，移除已提交的访客数量',en:'Keep account quantities and remove submitted guest quantities',de:'Kontomenge behalten und übermittelte Gastmenge entfernen'}[locale]}</button>
      <button type="button" onClick={()=>void load({review:mergeReview,add:true})}>{{zh:'把访客数量加到账号',en:'Add guest quantities to account',de:'Gastmenge zum Konto hinzufügen'}[locale]}</button>
    </section>}
    {!loading && error && !mergeReview && <p className="cart-error" role="alert">{error} <button type="button" onClick={() => void load()}>{t.retry}</button></p>}
    {!loading && pendingGuestOrder && !success && <section className="cart-notice" aria-live="polite"><h2>{guestOrderCopy[locale].unknown}</h2><p>{flow.order}: <strong>{pendingGuestOrder.id}</strong></p><p>{guestOrderCopy[locale].recoveryCode}: <strong>{pendingGuestOrder.token}</strong></p><button className="button" type="button" disabled={busy} onClick={() => void checkPendingGuestOrder()}>{guestOrderCopy[locale].check}</button><button className="cart-view-link" type="button" disabled={busy || !pendingGuestRequest.current} onClick={() => pendingGuestRequest.current && void sendGuestOrder(pendingGuestRequest.current)}>{guestOrderCopy[locale].retrySame}</button></section>}
    {!loading && !error && status !== 'ownerOnly' && success && step === 3 && <section className="cart-success" role="status"><h2>{orderStatuses[locale][submittedStatus]||submittedStatus}</h2>{submittedStatus==='submitted'&&<p>{t.success}</p>}<p>{flow.order}: <strong>{orderId}</strong></p>{guestToken&&<p>{guestOrderCopy[locale].recoveryCode}: <strong>{guestToken}</strong></p>}{guestStorageWarning&&<p role="alert">{guestOrderCopy[locale].storageWarning}</p>}{delivery.address&&<p>{delivery.name} · {delivery.address} · {delivery.postalCode} {delivery.city} · {delivery.country}</p>}{delivery.note&&<p>{t.noteLabel}: {delivery.note}</p>}{(status==='guest'||unclaimedGuestOrder)&&<p>{guestOrderCopy[locale].note}</p>}{claimMessage&&<p role="status">{claimMessage}</p>}{unclaimedGuestOrder&&<button className="button" type="button" disabled={claimBusy} onClick={()=>void claimGuestOrder()}>{claimBusy?'…':guestOrderCopy[locale].claim}</button>}{status==='guest'&&<a className="button" href={claimLoginHref}>{locale==='de'?'Anmelden, um die Anfrage zuzuordnen':locale==='en'?'Sign in to link this request':'登录并关联此申请'}</a>}{status==='owner'&&!unclaimedGuestOrder&&<Link className="button" href={`/${locale}/account`}>{flow.orders}</Link>}</section>}
    {!loading && !error && !success && !items.length && <><section className="cart-notice cart-empty"><p>{t.empty}</p><a className="button" href={`/${locale}/e-bikes`}>{t.browse}</a></section><section className="cart-checkout cart-recovery"><h2>{guestOrderCopy[locale].recoveryTitle}</h2><form noValidate onSubmit={recoverGuestOrder}><label>{guestOrderCopy[locale].recoveryId}<input id="cart-recovery-id" aria-required="true" aria-invalid={recoveryErrors.id?true:undefined} aria-describedby={recoveryErrors.id?'cart-recovery-id-error':undefined} maxLength={36} autoComplete="off" autoCapitalize="none" spellCheck={false} value={recoveryId} onChange={event=>{setRecoveryId(event.target.value);if(recoveryErrors.id)setRecoveryErrors(current=>({...current,id:event.target.value.trim()?undefined:t.recoveryIdRequired}))}} />{recoveryErrors.id&&<small id="cart-recovery-id-error" className="cart-field-error" role="alert">{recoveryErrors.id}</small>}</label><label>{guestOrderCopy[locale].recoveryToken}<input id="cart-recovery-token" aria-required="true" aria-invalid={recoveryErrors.token?true:undefined} aria-describedby={recoveryErrors.token?'cart-recovery-token-error':undefined} maxLength={64} autoComplete="off" autoCapitalize="none" spellCheck={false} value={recoveryToken} onChange={event=>{setRecoveryToken(event.target.value);if(recoveryErrors.token)setRecoveryErrors(current=>({...current,token:/^[0-9a-f]{64}$/i.test(event.target.value.trim())?undefined:t.recoveryTokenInvalid}))}} />{recoveryErrors.token&&<small id="cart-recovery-token-error" className="cart-field-error" role="alert">{recoveryErrors.token}</small>}</label><button className="button" disabled={recoveryBusy}>{recoveryBusy?'…':guestOrderCopy[locale].recoverySubmit}</button>{recoveryError&&<p role="alert">{recoveryError}</p>}</form></section></>}
    {!loading && !error && !success && step !== 3 && items.length > 0 && <>
      {step===1&&<div className="cart-lines">{items.map((item, index) => {
        const product = details[item.productId]?.product;
        const offer = details[item.productId]?.offers.find(row => row.sku === item.sku && row.currency === item.currency);
        const key = cartLineKey(item);
        return <article className="cart-line" key={key}>
          {product?.images[0]?.url && (product.images[0].url.startsWith('/') ? <Image src={product.images[0].url} alt="" width={240} height={200} sizes="120px" loading="eager" /> : <img src={product.images[0].url} alt="" width={120} height={100} loading="eager" />)}
          <div className="cart-line-main"><h2>{product?.title || item.sku}</h2><p>{[offer?.spec?humanSpec(offer.spec):'',offer?.color?humanColor(offer.color,locale):''].filter(Boolean).join(' · ') || item.sku}</p><strong>{offer && Number(amountCents(offer.unitPrice))>0 ? money(amountCents(offer.unitPrice)!, offer.currency) : t.unavailable}</strong></div>
          <label className="cart-qty">{t.quantity}<input type="number" disabled={busy} inputMode="numeric" min="1" max="100" step="1" aria-invalid={lineErrors[key]?true:undefined} aria-describedby={lineErrors[key]?'cart-qty-error-'+index:undefined} value={quantities[key] ?? String(item.quantity)} onBlur={event => { if (key in quantities) setLineErrors(current => ({ ...current, [key]: qtyMessage(event.target.value) })); }} onChange={event => { const value = event.target.value; setQuantities(current => ({ ...current, [key]: value })); if (lineErrors[key]) setLineErrors(current => ({ ...current, [key]: qtyMessage(value) })); }} />{lineErrors[key]&&<small id={'cart-qty-error-'+index} className="cart-field-error" role="alert">{lineErrors[key]}</small>}</label>
          <div className="cart-line-actions"><button type="button" disabled={busy} onClick={() => { const raw = quantities[key] ?? String(item.quantity); const message = qtyMessage(raw); if (!message) { void save(items.map((row, i) => i === index ? { ...row, quantity: Number(raw) } : row), key); } else setLineErrors(current => ({ ...current, [key]: message })); }}>{t.save}</button><button type="button" disabled={busy} onClick={() => void save(items.filter((_, i) => i !== index))}>{t.remove}</button></div>
        </article>;
      })}</div>}
      {step===2&&<section className="cart-review" aria-label={flow.review}><h2>{flow.review}</h2>{items.map(item=>{const offer=details[item.productId]?.offers.find(row=>row.sku===item.sku&&row.currency===item.currency);const cents=offer?amountCents(offer.unitPrice):null;return <p className="cart-review__row" key={`${item.productId}|${item.sku}|${item.currency}`}>{details[item.productId]?.product.title||item.sku}{offer?.spec?` · ${humanSpec(offer.spec)}`:''}{offer?.color?` · ${humanColor(offer.color,locale)}`:''} · {item.quantity} × {cents!==null&&offer?money(cents,offer.currency):item.sku}</p>})}</section>}
      {!available && <section className="cart-notice" role="status">
        <p>{cartIssues[locale].unavailable}</p>
        {step === 1 && items.length - validItems.length > 1 && <button type="button" disabled={busy} onClick={() => void save(validItems)}>{cartIssues[locale].remove}</button>}
      </section>}
      {currencies.length > 1 && <p className="cart-notice" role="status">{cartIssues[locale].mixed}</p>}
      {step === 2 && hasDraftQuantity && <p role="status">{t.saveFirst}</p>}
      {available && [...totals.entries()].map(([currency, cents]) => <p className="cart-subtotal" key={currency}>{t.subtotal} <strong>{money(cents, currency)}</strong></p>)}
      {step===1 && available && currencies.length===1 && <><button className="button flow-cta" type="button" disabled={busy||Object.keys(quantities).length>0} onClick={()=>navigateStep(2)}>{flow.next}</button>{Object.keys(quantities).length>0 && <p role="status">{t.saveFirst}</p>}</>}
      {step===2 && <button type="button" className="cart-view-link" onClick={()=>navigateStep(1)} disabled={busy}>{flow.back}</button>}
      {step===2 && <p className="cart-shipping-note">{flow.shipping}</p>}
      {step===2 && status !== 'ownerOnly' && available && currencies.length === 1 && !pendingGuestOrder && !hasDraftQuantity && <form className="cart-checkout" noValidate onSubmit={submit}><h2>{t.request}</h2>{formError&&<p className="cart-error cart-form-summary" role="alert" style={{gridColumn:'1/-1',margin:0}}>{formError}</p>}{status==='owner'&&savedAddresses.some(address=>address.addressType!=='billing')&&<label>{t.savedAddress}<select value={selectedAddressId} onChange={event=>{const id=event.target.value;setSelectedAddressId(id);if(id)applySavedAddress(id)}}><option value="">{t.chooseAddress}</option>{savedAddresses.filter(address=>address.addressType!=='billing').map(address=><option key={address.id} value={address.id}>{address.label||address.recipientName} · {address.city} · {address.countryCode}</option>)}</select></label>}{status==='guest'&&<label>{guestOrderCopy[locale].email}<input id="cart-field-email" type="email" inputMode="email" autoComplete="email" aria-required="true" aria-invalid={fieldErrors.email?true:undefined} aria-describedby={fieldErrors.email?'cart-email-error':undefined} maxLength={254} value={guestEmail} onBlur={event=>{if(event.target.value.trim()||fieldErrors.email)validateField('email',event.target.value)}} onChange={event=>{setGuestEmail(event.target.value);if(fieldErrors.email)validateField('email',event.target.value)}} />{fieldErrors.email&&<small id="cart-email-error" className="cart-field-error" role="alert">{fieldErrors.email}</small>}</label>}{((Object.keys(delivery) as (keyof typeof delivery)[]).filter(field=>field!=='note')).map(field => <label key={field}>{t[field]}<input id={'cart-field-'+field} aria-required="true" type={field==='phone'?'tel':'text'} inputMode={field==='phone'?'tel':field==='postalCode'?'text':undefined} autoComplete={{name:'name',phone:'tel',country:'country-name',city:'address-level2',postalCode:'postal-code',address:'street-address'}[field]} maxLength={field === 'address' ? 500 : field === 'phone' ? 80 : field==='postalCode'?40:field==='country'?100:120} value={delivery[field]} aria-invalid={fieldErrors[field]?true:undefined} aria-describedby={fieldErrors[field]?'cart-'+field+'-error':undefined} onBlur={event=>{const value=event.target.value;if(value.trim()||fieldErrors[field])validateField(field,value);if(field==='country'&&delivery.postalCode.trim())validateField('postalCode',delivery.postalCode,value)}} onChange={event => { const value=event.target.value; setDelivery(current => ({ ...current, [field]: value })); if(fieldErrors[field])validateField(field,value); if(field==='country'&&fieldErrors.postalCode)validateField('postalCode',delivery.postalCode,value); }} />{fieldErrors[field]&&<small id={'cart-'+field+'-error'} className="cart-field-error" role="alert">{fieldErrors[field]}</small>}</label>)}<label style={{gridColumn:'1/-1'}}>{t.noteLabel}<textarea name="note" rows={3} maxLength={1000} value={delivery.note} onChange={event=>setDelivery(current=>({...current,note:event.target.value}))} /></label><button className="button flow-cta" disabled={busy}>{busy ? '…' : t.request}</button></form>}
    </>}
  </main>;
}
