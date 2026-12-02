import type { Locale } from '@/lib/alsvid-api';
import { amountCents, skuAvailability, type PurchaseQuote } from '@/lib/purchase-quote';

export type AccessoryChoice = { sku: string; quantity: number };
export type AccessoryQuotes = Record<string, PurchaseQuote | 'loading' | 'error' | undefined>;

export const accessoryCopy = {
  de: { title: 'Passendes Zubehör', quote: 'Varianten und Preise laden', loading: 'Wird geladen…', none: 'Kein Zubehör hinzufügen', unavailable: 'Derzeit nicht verfügbar', refresh: 'Verfügbarkeit prüfen', quantity: 'Menge', subtotal: 'Artikel-Zwischensumme', clear: 'Zubehör abwählen', changed: 'Dieses Zubehör passt nicht mehr zu diesem Modell. Bitte ändern Sie Ihre Auswahl.' },
  en: { title: 'Compatible accessories', quote: 'Load variants and prices', loading: 'Loading…', none: 'No accessory', unavailable: 'Currently unavailable', refresh: 'Check availability', quantity: 'Quantity', subtotal: 'Items subtotal', clear: 'Clear accessories', changed: 'This accessory is no longer listed for this model. Please adjust your selection.' },
  zh: { title: '适配配件', quote: '读取规格和报价', loading: '正在读取…', none: '不选购此配件', unavailable: '当前不可选购', refresh: '查询库存', quantity: '数量', subtotal: '商品小计', clear: '取消所有配件', changed: '此配件已不在该车型的适配清单中，请调整选择。' },
};

export function PurchaseAccessories({ accessories, locale, currency, quotes, choices, onLoad, onChange, onClear, disabled }: {
  accessories: { productId: string; title: string }[];
  locale: Locale;
  currency: string;
  quotes: AccessoryQuotes;
  choices: Record<string, AccessoryChoice>;
  onLoad: (id: string) => void;
  onChange: (id: string, choice: AccessoryChoice | null) => void;
  onClear: () => void;
  disabled: boolean;
}) {
  const t = accessoryCopy[locale];
  const format = new Intl.NumberFormat(locale === 'de' ? 'de-DE' : locale === 'zh' ? 'zh-CN' : 'en-IE', { style: 'currency', currency });
  return <fieldset className="purchase-accessories" disabled={disabled}>
    <legend>{t.title}</legend>
    {accessories.map(({ productId, title }) => {
      const quote = quotes[productId];
      const choice = choices[productId];
      const offers = quote && typeof quote === 'object' ? quote.offers.filter(offer => offer.currency === currency && Number(amountCents(offer.unitPrice)) > 0) : [];
      const selected = offers.find(offer => offer.sku === choice?.sku);
      const available = (sku: string) => quote && typeof quote === 'object' && skuAvailability(quote.availability, sku) === true;
      const unavailable = choice ? !selected || !available(selected.sku) : !offers.some(offer => available(offer.sku));
      return <div key={productId} className="purchase-accessory">
        <strong>{title}</strong>
        {(!quote || typeof quote === 'string') ? <button type="button" disabled={quote === 'loading'} onClick={() => onLoad(productId)}>{quote === 'loading' ? t.loading : t.quote}</button> : <>
          <select aria-label={title} value={choice?.sku || ''} onChange={event => onChange(productId, event.target.value ? { sku: event.target.value, quantity: choice?.quantity ?? 1 } : null)}>
            <option value="">{t.none}</option>
            {choice && !selected && <option value={choice.sku} disabled>{choice.sku} · {t.unavailable}</option>}
            {offers.map(offer => <option key={offer.sku} value={offer.sku} disabled={!available(offer.sku)}>
              {offer.spec || offer.sku}{offer.color ? ` · ${offer.color}` : ''} · {format.format(Number(offer.unitPrice))}{available(offer.sku) ? '' : ` · ${t.unavailable}`}
            </option>)}
          </select>
          {choice && <input type="number" aria-label={`${title} · ${t.quantity}`} min={1} max={100} step={1} value={choice.quantity || ''} onChange={event => onChange(productId, { ...choice, quantity: Number(event.target.value) })}/>}
          {unavailable && <><small>{t.unavailable}</small><button type="button" onClick={() => onLoad(productId)}>{t.refresh}</button></>}
        </>}
        {quote === 'error' && <small role="status">{t.unavailable}</small>}
      </div>;
    })}
    {Object.keys(choices).length > 0 && <button type="button" onClick={onClear}>{t.clear}</button>}
  </fieldset>;
}
