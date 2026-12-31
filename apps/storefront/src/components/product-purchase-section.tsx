import type { ReactNode } from 'react';
import type { CatalogProduct, Locale, Offer, ProductAvailability, PurchaseLayout } from '@/lib/alsvid-api';
import { ProductGallery } from './product-gallery';
import { CartActions } from './cart-actions';
import { FavoriteButton } from './favorite-button';
import { ProductViewTracker } from './product-view-tracker';

export function ProductPurchaseSection({product,locale,offers,availability,galleryStyle='standard',showPurchase=true,layoutOverride,backgroundOverride,preview=false,galleryPriority=true,children}:{product:CatalogProduct;locale:Locale;offers:Offer[];availability:ProductAvailability|null;galleryStyle?:'standard'|'immersive'|'mosaic'|'columns';showPurchase?:boolean;layoutOverride?:PurchaseLayout;backgroundOverride?:string;preview?:boolean;galleryPriority?:boolean;children?:ReactNode}){
 const purchaseLayout = layoutOverride ?? (product.design?.purchaseLayout === 'wide-gallery' ? 'wide-gallery' : 'standard');
 return <section className="product-p01" id="product-configurator" data-module-id="ALSVID-P01" data-module="info" style={{background:backgroundOverride ?? (product.design?.background||'#eaeae6')}}>
  {!preview && <ProductViewTracker productId={product.productId} sku={offers[0]?.sku} currency={offers[0]?.currency} />}
  {showPurchase&&<div className="product-layout" data-module-id="ALSVID-P01-01" data-component-style={purchaseLayout}>
   <ProductGallery key={product.productId} productId={product.productId} images={product.images} title={product.title} locale={locale} style={galleryStyle} priority={galleryPriority}/>
   <section className="product-selection">
    <p className="eyebrow">ALSVID / {product.model}</p>
    <h1>{product.title}</h1>
    <p className="lede">{product.description}</p>
    <div id="product-purchase" inert={preview || undefined}><CartActions locale={locale} productId={product.productId} productSlug={product.slug} offers={offers} availability={availability}/><FavoriteButton product={product} locale={locale}/></div>
   </section>
  </div>}
  {children}
 </section>;
}
