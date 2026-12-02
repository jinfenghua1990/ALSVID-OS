import type { ReactNode } from 'react';
import type { CatalogProduct, Locale, Offer, ProductAvailability } from '@/lib/alsvid-api';
import { ProductGallery } from './product-gallery';
import { CartActions } from './cart-actions';
import { FavoriteButton } from './favorite-button';
import { ProductViewTracker } from './product-view-tracker';

export function ProductPurchaseSection({product,locale,offers,availability,galleryStyle='standard',showPurchase=true,children}:{product:CatalogProduct;locale:Locale;offers:Offer[];availability:ProductAvailability|null;galleryStyle?:'standard'|'immersive'|'mosaic'|'columns';showPurchase?:boolean;children?:ReactNode}){
 return <section className="product-p01" id="product-configurator" data-module-id="ALSVID-P01" data-module="info" style={{background:product.design?.background||'#eaeae6'}}>
  <ProductViewTracker productId={product.productId} sku={offers[0]?.sku} currency={offers[0]?.currency} />
  {showPurchase&&<div className="product-layout" data-module-id="ALSVID-P01-01">
   <ProductGallery key={product.productId} productId={product.productId} images={product.images} initialOffer={offers[0]} title={product.title} locale={locale} style={galleryStyle}/>
   <section>
    <p className="eyebrow">ALSVID / {product.model}</p>
    <h1>{product.title}</h1>
    <p className="lede">{product.description}</p>
    <div id="product-purchase">
     <CartActions key={product.productId + ':' + locale} locale={locale} productId={product.productId} offers={offers} availability={availability} sticky
      accessories={product.kind === 'vehicle' ? product.relatedAccessories?.map(({ productId, title }) => ({ productId, title })) : undefined}/>
     <FavoriteButton product={product} locale={locale}/>
    </div>
   </section>
  </div>}
  {children}
 </section>;
}
