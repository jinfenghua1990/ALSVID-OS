import type { ReactNode } from 'react';
import type { CatalogProduct, Locale, Offer, ProductAvailability } from '@/lib/alsvid-api';
import { ProductGallery } from './product-gallery';
import { CartActions } from './cart-actions';
import { FavoriteButton } from './favorite-button';

export function ProductPurchaseSection({product,locale,offers,availability,galleryStyle='standard',showPurchase=true,children}:{product:CatalogProduct;locale:Locale;offers:Offer[];availability:ProductAvailability|null;galleryStyle?:'standard'|'immersive'|'mosaic'|'columns';showPurchase?:boolean;children?:ReactNode}){
 return <section className="product-p01" id="product-configurator" data-module-id="ALSVID-P01" data-module="info" style={{background:product.design?.background||'#eaeae6'}}>
  {showPurchase&&<div className="product-layout" data-module-id="ALSVID-P01-01">
   <ProductGallery key={product.productId} productId={product.productId} images={product.images} title={product.title} locale={locale} style={galleryStyle}/>
   <section>
    <p className="eyebrow">ALSVID / {product.model}</p>
    <h1>{product.title}</h1>
    <p className="lede">{product.description}</p>
    <div id="product-purchase"><CartActions locale={locale} productId={product.productId} offers={offers} availability={availability}/><FavoriteButton product={product} locale={locale}/></div>
   </section>
  </div>}
  {children}
 </section>;
}
