import Link from 'next/link';
import Image from 'next/image';
import { publicApiUrl, type CatalogProduct, type Locale } from '@/lib/alsvid-api';
import { buildComparisonRows } from '@/lib/product-comparison';
import { catalogPrice } from '@/lib/format';
import { cleanProductText, cleanSpecText } from '@/lib/product-text';

const copy = {
  de: { title: 'Modelle im Vergleich', intro: 'Alle vier Modelle mit den derzeit veröffentlichten technischen Daten. Fehlende Angaben sind mit — gekennzeichnet.', feature: 'Merkmal', price: 'Preis', priceOnRequest: 'Preis auf Anfrage', from: 'Ab', detail: 'Details ansehen', current: 'Dieses Modell', empty: 'Derzeit sind keine Vergleichsdaten veröffentlicht.', swipe: '← Seitlich wischen, um alle Modelle zu sehen →' },
  en: { title: 'Compare the models', intro: 'All four models with their currently published specifications. Missing values are marked —.', feature: 'Feature', price: 'Price', priceOnRequest: 'Price on request', from: 'From', detail: 'View details', current: 'This model', empty: 'No comparison data is currently published.', swipe: '← Swipe sideways to see all models →' },
  zh: { title: '四款车型参数对比', intro: '四款车型当前已公开参数一览；未公开的参数标 —，不作推测。', feature: '对比项目', price: '价格', priceOnRequest: '询价', from: '起', detail: '查看详情', current: '当前车型', empty: '当前暂无已发布的对比参数。', swipe: '← 左右滑动查看全部车型 →' },
} as const;

// 四款车型参数对比表：只用目录已公开参数（并集行），缺的标 —，不编造。
// 列表页与详情页共用；详情页传入 currentSlug 高亮当前车型列。
export function ModelComparison({ products, locale, currentSlug }: { products: CatalogProduct[]; locale: Locale; currentSlug?: string }) {
  const t = copy[locale];
  const rows = buildComparisonRows(products);
  if (products.length < 2) return null;
  return (
    <section id="model-comparison" className="model-comparison" aria-labelledby="model-comparison-title">
      <h2 id="model-comparison-title">{t.title}</h2>
      <p className="model-comparison__intro">{t.intro}</p>
      {rows.length === 0 ? <p className="catalog-category-empty" role="status">{t.empty}</p> : (<>
        <p className="model-comparison__swipe-hint" aria-hidden="true">{t.swipe}</p><div className="model-comparison__wrap" tabIndex={0} role="region" aria-label={t.title}>
          <table className="model-comparison__table">
            <thead>
              <tr>
                <th scope="col">{t.feature}</th>
                {products.map(product => (
                  <th key={product.productId} scope="col" className={product.slug === currentSlug ? 'is-current' : undefined}>
                    <div className="model-comparison__card">
                      {product.images[0]?.url
                        ? <Image src={publicApiUrl(product.images[0].url)} alt={product.title} width={360} height={260} sizes="(max-width:720px) 40vw, 220px" />
                        : <span className="collection-image__placeholder" aria-hidden="true">{product.model || product.title}</span>}
                      <strong>{product.title}</strong>
                      {product.slug === currentSlug && <small className="model-comparison__current">{t.current}</small>}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="model-comparison__price-row">
                <th scope="row">{t.price}</th>
                {products.map(product => {
                  const eur = product.prices.find(price => price.currency === 'EUR');
                  return <td key={product.productId} className={'model-comparison__price' + (product.slug === currentSlug ? ' is-current' : '')}>{eur ? `${t.from} ${catalogPrice(eur.unitPrice, eur.currency, locale)}` : t.priceOnRequest}</td>;
                })}
              </tr>
              {rows.map(row => (
                <tr key={row.label}>
                  <th scope="row">{cleanProductText(row.label, locale)}</th>
                  {row.values.map((value, index) => (
                    <td key={products[index].productId} className={products[index].slug === currentSlug ? 'is-current' : undefined}>{value ? cleanSpecText(value, locale) : '—'}</td>
                  ))}
                </tr>
              ))}
              <tr>
                <th scope="row"><span className="sr-only">{t.detail}</span></th>
                {products.map(product => (
                  <td key={product.productId} className={product.slug === currentSlug ? 'is-current' : undefined}>
                    <Link className="compare-detail-link" href={`/${locale}/e-bikes/${encodeURIComponent(product.slug)}`}>{t.detail} →</Link>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div></>
      )}
    </section>
  );
}
