'use client';

import { useEffect, useMemo, useState } from 'react';
import type { CatalogProduct, FlatShowcaseLayout, Locale, Offer, ProductAvailability } from '@/lib/alsvid-api';
import { CartActions } from './cart-actions';
import { FavoriteButton } from './favorite-button';
import { optimizedImageProps } from '@/lib/image-src';

const copy = {
  zh: {
    eyebrow: '白底平铺商品展示',
    stageTag: 'PNG 透明底棚拍展示',
    galleryTitle: '整车多视角与实拍细节全量平铺',
    gallerySub: '无需切换箭头，所有透明底图与产品实拍细节同屏铺平呈现。',
    highlights: '核心亮点',
    noImage: '暂无商品图片',
    viewPrefix: '视角',
    detailPrefix: '细节',
  },
  en: {
    eyebrow: 'MINIMALIST FLAT SHOWCASE',
    stageTag: 'TRANSPARENT STUDIO GALLERY',
    galleryTitle: 'Full Multi-Angle & Detail Flat Grid',
    gallerySub: 'Every available product angle and detail cutout laid out cleanly side by side.',
    highlights: 'Key Specifications',
    noImage: 'No image available',
    viewPrefix: 'View',
    detailPrefix: 'Detail',
  },
  de: {
    eyebrow: 'MINIMALISTISCHE FLACHANSICHT',
    stageTag: 'FREIGESTELLTE STUDIOGALERIE',
    galleryTitle: 'Alle Perspektiven & Detailansichten im Überblick',
    gallerySub: 'Alle verfügbaren Produktperspektiven und Detailaufnahmen übersichtlich nebeneinander.',
    highlights: 'Kerneigenschaften',
    noImage: 'Kein Bild verfügbar',
    viewPrefix: 'Ansicht',
    detailPrefix: 'Detail',
  },
} satisfies Record<Locale, Record<string, string>>;

function mediaSrc(url: string) {
  return /^https?:\/\//i.test(url) ? url : url.startsWith('/') ? url : `/${url}`;
}

export function ProductFlatShowcase({
  product,
  locale,
  offers,
  availability,
  layout = 'flat-full',
  preview = false,
  standalonePurchase = true,
}: {
  product: CatalogProduct;
  locale: Locale;
  offers: Offer[];
  availability: ProductAvailability | null;
  layout?: FlatShowcaseLayout;
  preview?: boolean;
  standalonePurchase?: boolean;
}) {
  const t = copy[locale];
  const [activeIndex, setActiveIndex] = useState(0);
  const [variantImages, setVariantImages] = useState<CatalogProduct['images'] | null>(null);

  useEffect(() => {
    setActiveIndex(0);
    setVariantImages(null);
  }, [product.productId]);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (detail?.productId !== product.productId) return;
      const next = Array.isArray(detail.images)
        ? detail.images.filter((item: unknown): item is { id: string; url: string } => Boolean(item && typeof (item as { url?: unknown }).url === 'string' && typeof (item as { id?: unknown }).id === 'string'))
        : [];
      setVariantImages(next.length ? next : null);
      setActiveIndex(0);
    };
    window.addEventListener('alsvid:purchase-config', handler);
    return () => window.removeEventListener('alsvid:purchase-config', handler);
  }, [product.productId]);

  const displayImages = variantImages?.length ? variantImages : product.images;
  const activeImage = displayImages[activeIndex] || displayImages[0];
  const topThumbs = displayImages.slice(0, 4);
  const highlightSpecs = (product.specifications || []).slice(0, 4);

  const flatCards = useMemo(() => {
    const seen = new Set<string>();
    const cards: { id: string; url: string; tag: string; title: string; caption?: string }[] = [];
    displayImages.forEach((img, index) => {
      if (!img.url || seen.has(img.url)) return;
      seen.add(img.url);
      cards.push({
        id: img.id || `gallery-${index}`,
        url: img.url,
        tag: `${String(cards.length + 1).padStart(2, '0')} · ${t.viewPrefix}`,
        title: `${product.title} · ${t.viewPrefix} ${index + 1}`,
      });
    });
    (product.detailBlocks || []).forEach((block, index) => {
      if (block.hidden || block.type !== 'image' || !block.url || seen.has(block.url)) return;
      seen.add(block.url);
      cards.push({
        id: block.imageId || `detail-${index}`,
        url: block.url,
        tag: `${String(cards.length + 1).padStart(2, '0')} · ${t.detailPrefix}`,
        title: block.title || block.alt || `${product.title} · ${t.detailPrefix} ${index + 1}`,
        caption: block.subtitle || block.caption,
      });
    });
    return cards;
  }, [displayImages, product.detailBlocks, product.title, t.detailPrefix, t.viewPrefix]);

  const TitleTag = standalonePurchase ? 'h1' : 'h2';

  return (
    <section
      id="product-flat-showcase"
      data-module-id="ALSVID-P01-03"
      data-component-style={layout}
      className="product-flat-showcase"
    >
      <div className="product-flat-showcase__inner">
        <div className="product-flat-showcase__top">
          <div className="product-flat-showcase__gallery">
            <div className="product-flat-showcase__stage">
              <div className="product-flat-showcase__stage-meta">
                <span>ALSVID {product.model || product.title}</span>
                <span>{t.stageTag}</span>
              </div>
              <div className="product-flat-showcase__main">
                {activeImage ? (
                  <img
                    {...optimizedImageProps(mediaSrc(activeImage.url), [828, 1200, 1920], '(max-width:720px) 92vw, 55vw')}
                    alt={`${product.title} ${activeIndex + 1}`}
                    loading="eager"
                    decoding="async"
                  />
                ) : (
                  <div className="product-flat-showcase__empty">{t.noImage}</div>
                )}
              </div>
            </div>

            {topThumbs.length > 0 && (
              <div className="product-flat-showcase__thumbs" role="list">
                {topThumbs.map((img, index) => (
                  <button
                    key={img.id || index}
                    type="button"
                    className={`product-flat-showcase__thumb${index === activeIndex ? ' is-active' : ''}`}
                    aria-label={`${product.title} ${index + 1}`}
                    aria-pressed={index === activeIndex}
                    onClick={() => setActiveIndex(index)}
                  >
                    <img {...optimizedImageProps(mediaSrc(img.url), [640], '160px')} alt="" loading="lazy" decoding="async" />
                    <span>{String(index + 1).padStart(2, '0')}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="product-flat-showcase__panel">
            <div className="product-flat-showcase__badge">{t.eyebrow}</div>
            <p className="product-flat-showcase__eyebrow">ALSVID / {product.model || product.title}</p>
            <TitleTag className="product-flat-showcase__title">{product.title}</TitleTag>
            {product.description && <p className="product-flat-showcase__desc">{product.description}</p>}

            {highlightSpecs.length > 0 && (
              <div className="product-flat-showcase__highlights" aria-label={t.highlights}>
                {highlightSpecs.map((spec, index) => (
                  <div key={`${spec.label}-${index}`} className="product-flat-showcase__highlight">
                    <span>{spec.label}</span>
                    <strong>{spec.value}</strong>
                  </div>
                ))}
              </div>
            )}

            <div
              id={standalonePurchase ? 'product-purchase' : undefined}
              className="product-flat-showcase__actions"
              inert={preview || undefined}
            >
              <CartActions
                locale={locale}
                productId={product.productId}
                productSlug={product.slug}
                offers={offers}
                availability={availability}
              />
              <FavoriteButton product={product} locale={locale} />
            </div>
          </div>
        </div>

        {layout === 'flat-full' && flatCards.length > 1 && (
          <div className="product-flat-showcase__grid-wrap">
            <header className="product-flat-showcase__grid-head">
              <div>
                <p>{t.eyebrow}</p>
                <h3>{t.galleryTitle}</h3>
              </div>
              <small>{t.gallerySub}</small>
            </header>
            <div className="product-flat-showcase__grid">
              {flatCards.map((card) => (
                <article key={card.id} className="product-flat-showcase__card">
                  <div className="product-flat-showcase__card-media">
                    <img {...optimizedImageProps(mediaSrc(card.url), [640, 828, 1200], '(max-width:720px) 92vw, 33vw')} alt={card.title} loading="lazy" decoding="async" />
                    <span className="product-flat-showcase__card-tag">{card.tag}</span>
                  </div>
                  <div className="product-flat-showcase__card-body">
                    <h4>{card.title}</h4>
                    {card.caption && <p>{card.caption}</p>}
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
