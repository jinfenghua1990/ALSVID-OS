import Link from 'next/link';
import Image from 'next/image';
import type { CatalogProduct, Locale, Offer, ProductAvailability } from '@/lib/alsvid-api';
import { catalogPrice } from '@/lib/format';
import { V2_MODELS, classicProductPath, lowestPrice, pickCoreSpecs, v2HomePath, v2ProductPath, type V2Model } from '@/lib/v2-models';
import { CartActions } from '@/components/cart-actions';
import { ProductGallery } from '@/components/product-gallery';
import { StickyPurchaseBar } from '@/components/sticky-purchase-bar';
import { v2Copy } from './v2-copy';
import './v2.css';

// 全新设计版产品页：全幅摄影 hero → 参数大数字 → 选配询价（复用原版
// CartActions 真实询价链路）→ 完整参数 → 其他车型。粘性购买栏与原版一致。
export function V2Product({
  locale,
  model,
  product,
  offers,
  availability,
}: {
  locale: Locale;
  model: V2Model;
  product: CatalogProduct;
  offers: Offer[];
  availability: ProductAvailability | null;
}) {
  const t = v2Copy[locale];
  const price = lowestPrice(offers.length ? offers : product.prices);
  const priceText = price ? catalogPrice(price.unitPrice, price.currency, locale) : '';
  const coreSpecs = pickCoreSpecs(product.specifications);
  const stats = coreSpecs.length >= 2 ? coreSpecs : t.stats;
  const others = V2_MODELS.filter((item) => item.key !== model.key);
  return (
    <main className="v2" data-design="v2-product">
      <section className={`v2-product-hero${model.dark ? ' v2-product-hero--dark' : ''}${model.heroFit === 'contain' ? ' v2-product-hero--contain' : ''}`}>
        <div className="v2-product-hero__media">
          <Image src={model.heroImage} alt={`ALSVID ${model.name}`} width={2048} height={1152} sizes="100vw" priority fetchPriority="high" />
        </div>
        <div className="v2-product-hero__copy">
          <p className="v2-eyebrow">ALSVID® · {model.name}</p>
          <h1>{product.title}</h1>
          <p className="v2-product-hero__tagline">{model.tagline[locale]}</p>
          <div className="v2-product-hero__row">
            <a className="v2-cta" href="#v2-configure">{t.configure}</a>
            <span className="v2-product-hero__price">
              {price ? (locale === 'zh' ? <><strong>{priceText}</strong> {t.from}</> : <>{t.from} <strong>{priceText}</strong></>) : t.priceOnRequest}
            </span>
            <Link className="v2-classic-link" href={classicProductPath(locale, model.slug)}>{t.classicProduct}</Link>
          </div>
        </div>
      </section>

      <section className="v2-stats" aria-label={t.statsNote}>
        <div className="v2-stats__grid">
          {stats.map((stat) => (
            <div className="v2-stat" key={`${stat.label}-${stat.value}`}>
              <strong>{stat.value}</strong>
              <span>{stat.label}</span>
            </div>
          ))}
        </div>
        <p className="v2-stats__note">{t.statsNote}</p>
      </section>

      <section className="v2-configure" id="v2-configure">
        <ProductGallery productId={product.productId} images={product.images} title={product.title} locale={locale} priority={false} />
        <div>
          <h2>{t.configureTitle}</h2>
          {product.description ? <p className="v2-configure__desc">{product.description}</p> : null}
          <div id="product-purchase">
            <CartActions locale={locale} productId={product.productId} productSlug={product.slug} offers={offers} availability={availability} />
          </div>
          <p className="v2-configure__desc" style={{ marginTop: 20 }}>{t.inquiryNote}</p>
        </div>
      </section>

      {product.specifications.length > 0 && (
        <section className="v2-specs">
          <h2>{t.specsTitle}</h2>
          <table>
            <tbody>
              {product.specifications.map((row, index) => (
                <tr key={`${row.label}-${index}`}>
                  <th scope="row">{row.label}</th>
                  <td>{row.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="v2-others">
        <h2>{t.othersTitle}</h2>
        <div className="v2-others__grid">
          {others.map((other) => (
            <Link className={`v2-other${other.dark ? ' v2-other--dark' : ''}`} key={other.key} href={v2ProductPath(locale, other.slug)}>
              <Image src={other.image} alt={`ALSVID ${other.name}`} width={900} height={560} sizes="(max-width:900px) 100vw, 33vw" />
              <span className="v2-other__copy">
                <strong>ALSVID {other.name}</strong>
                <span>{other.tagline[locale]}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <p className="v2-note">
        <Link className="v2-classic-link" href={v2HomePath(locale)}>{t.backToV2Home}</Link>
      </p>

      <StickyPurchaseBar locale={locale} productId={product.productId} initialPrice={priceText} model={`ALSVID ${model.name}`} revealAfterId="v2-configure" />
    </main>
  );
}
