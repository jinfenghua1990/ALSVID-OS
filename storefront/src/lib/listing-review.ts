import type { CatalogProduct, Locale, StorefrontListingReviewPreview } from './alsvid-api';

/** Build a CatalogProduct overlay from a storefront listing release-review preview. */
export function buildListingReviewProduct({
  locale,
  reviewToken,
  listingReview,
  liveProduct,
  kind,
}: {
  locale: Locale;
  reviewToken: string;
  listingReview: StorefrontListingReviewPreview;
  liveProduct: CatalogProduct | null;
  kind: 'vehicle' | 'part';
}): CatalogProduct {
  const content = listingReview.document.languages[locale];
  const imageUrl = (id: string) => {
    if (!id) return '';
    if (listingReview.draft) {
      return `/api/catalog/products/${encodeURIComponent(listingReview.productId)}/images/${encodeURIComponent(id)}?reviewToken=${encodeURIComponent(reviewToken)}`;
    }
    const block = liveProduct?.detailBlocks?.find(
      (item) => item.imageId === id || item.videoId === id || item.backgroundImageId === id,
    );
    const visual = liveProduct?.design?.visual;
    return (
      liveProduct?.images.find((image) => image.id === id)?.url ||
      (block?.imageId === id || block?.videoId === id ? block.url : block?.backgroundUrl) ||
      (visual?.imageId === id || visual?.videoId === id ? visual.url : visual?.backgroundUrl) ||
      `/api/public/cms-media/${encodeURIComponent(id)}`
    );
  };

  const detailBlocks = (content.detailBlocks || []).map((block: Record<string, any>) => ({
    ...block,
    ...(block.type === 'image' || block.type === 'video'
      ? { url: imageUrl(block.type === 'video' ? block.videoId : block.imageId) }
      : {}),
    ...(block.backgroundImageId ? { backgroundUrl: imageUrl(block.backgroundImageId) } : {}),
  }));

  const design = content.design
    ? {
        ...content.design,
        visual: content.design.visual
          ? {
              ...content.design.visual,
              ...(content.design.visual.imageId || content.design.visual.videoId
                ? {
                    url: imageUrl(
                      content.design.visual.mediaType === 'video'
                        ? content.design.visual.videoId
                        : content.design.visual.imageId,
                    ),
                  }
                : {}),
            }
          : undefined,
      }
    : undefined;

  return {
    ...(liveProduct || {}),
    id: listingReview.slug,
    productId: listingReview.productId,
    slug: listingReview.slug,
    kind,
    model: listingReview.document.model || '',
    title: content.title,
    description: content.description,
    delivery: content.delivery || '',
    warranty: content.warranty || '',
    specifications: content.specifications || [],
    detailBlocks,
    design,
    languages: Object.keys(listingReview.document.languages || {}),
    images: (listingReview.document.mediaIds || []).map((id: string) => ({ id, url: imageUrl(id) })),
    prices: liveProduct?.prices || [],
    fitments: liveProduct?.fitments || [],
  };
}
