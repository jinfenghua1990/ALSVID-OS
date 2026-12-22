import CatalogOrders from './CatalogOrders.jsx';
import CatalogCart from './CatalogCart.jsx';
import {addCartItem,loadCartContext,saveCartContext} from '../storefront-cart.js';
import {setPageMetadata} from '../seo.js';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BlocksRenderer } from './cms-blocks.jsx';
import './catalog.css';

const copy = {
  zh: { title: '探索 ALSVID', subtitle: '产品目录', all: '全部产品', vehicle: '整车', part: '零配件', empty: '该语言暂无已发布产品。', emptyVehicle: '该语言暂无已发布的整车。', emptyPart: '该语言暂无已发布的零配件。', noMatches: '没有找到匹配的产品。', searchPlaceholder: '搜索名称、型号、SKU 或产品说明', searchButton: '搜索', clearSearch: '清除搜索', loading: '正在加载产品…', error: '暂时无法加载产品，请稍后重试。', missing: '该产品尚未发布此语言的内容，或已下架。', retry: '重试', details: '查看详情', back: '返回产品目录', specs: '产品参数', prev: '上一页', next: '下一页', noImage: '暂无产品图片', priceLoading: '正在加载价格…', priceError: '价格暂时无法加载。', noPrices: '该商品当前没有已发布价格。', from: '起' },
  en: { title: 'Explore ALSVID', subtitle: 'Product catalogue', all: 'All products', vehicle: 'Bikes', part: 'Parts', empty: 'No products have been published in this language yet.', emptyVehicle: 'No bikes have been published in this language yet.', emptyPart: 'No parts have been published in this language yet.', noMatches: 'No matching products found.', searchPlaceholder: 'Search names, models, SKUs or descriptions', searchButton: 'Search', clearSearch: 'Clear search', loading: 'Loading products…', error: 'Products could not be loaded. Please try again.', missing: 'This product is unavailable in this language or has been unpublished.', retry: 'Retry', details: 'View details', back: 'Back to catalogue', specs: 'Specifications', prev: 'Previous', next: 'Next', noImage: 'No product image', priceLoading: 'Loading prices…', priceError: 'Prices could not be loaded right now.', noPrices: 'No prices are currently published for this product.', from: 'from' },
  de: { title: 'ALSVID entdecken', subtitle: 'Produktkatalog', all: 'Alle Produkte', vehicle: 'Fahrräder', part: 'Ersatzteile', empty: 'In dieser Sprache sind noch keine Produkte veröffentlicht.', emptyVehicle: 'In dieser Sprache sind noch keine Fahrräder veröffentlicht.', emptyPart: 'In dieser Sprache sind noch keine Ersatzteile veröffentlicht.', noMatches: 'Keine passenden Produkte gefunden.', searchPlaceholder: 'Namen, Modelle, SKUs oder Beschreibungen suchen', searchButton: 'Suchen', clearSearch: 'Suche löschen', loading: 'Produkte werden geladen…', error: 'Produkte konnten nicht geladen werden. Bitte versuchen Sie es erneut.', missing: 'Dieses Produkt ist in dieser Sprache nicht verfügbar oder wurde entfernt.', retry: 'Erneut versuchen', details: 'Details ansehen', back: 'Zurück zum Katalog', specs: 'Technische Daten', prev: 'Zurück', next: 'Weiter', noImage: 'Kein Produktbild', priceLoading: 'Preise werden geladen…', priceError: 'Preise konnten gerade nicht geladen werden.', noPrices: 'Für dieses Produkt sind derzeit keine Preise veröffentlicht.', from: 'ab' },
};
export default function CatalogPage({ lang, productId }) {
  const t = copy[lang], params = new URLSearchParams(window.location.search);
  const parsedPage = Number(params.get('page') || 1), page = Number.isSafeInteger(parsedPage) && parsedPage > 0 && parsedPage <= 10000 ? parsedPage : 1;
  const requestedKind=params.get('kind'),selectedKind=['vehicle','part'].includes(requestedKind)?requestedKind:'';
  const requestedSearch=params.get('q')||'',search=requestedSearch.trim().slice(0,120);
  const [searchDraft,setSearchDraft]=useState(requestedSearch);
  const home=`/catalog/${lang}`;
  const listingPath=(targetPage=1,targetKind=selectedKind,targetSearch=search)=>{const query=new URLSearchParams();if(targetPage>1)query.set('page',String(targetPage));if(targetKind)query.set('kind',targetKind);if(targetSearch)query.set('q',targetSearch);const value=query.toString();return `${home}${value?`?${value}`:''}`};
  const contextQuery=new URLSearchParams();if(page>1)contextQuery.set('page',String(page));if(selectedKind)contextQuery.set('kind',selectedKind);if(search)contextQuery.set('q',search);
  const [offers, setOffers] = useState([]), [offersLoading,setOffersLoading]=useState(false), [offersError,setOffersError]=useState(''), [offerAttempt,setOfferAttempt]=useState(0), [cartMessage,setCartMessage]=useState(''), [cartNeedsLogin,setCartNeedsLogin]=useState(false), [cartSaving,setCartSaving]=useState(false);
  const showCart=params.get('cart')==='1',showOrders=params.get('orders')==='1';
  const cartBusy=useRef(false);
  const addToCart=async offer=>{if(cartBusy.current)return;cartBusy.current=true;setCartSaving(true);setCartNeedsLogin(false);try{const context=await loadCartContext();await saveCartContext(context,addCartItem(context.items,{productId,sku:offer.sku,currency:offer.currency}));setCartMessage(lang==='zh'?'已加入云端购物车':lang==='de'?'Zum Cloud-Warenkorb hinzugefügt':'Added to your cloud cart')}catch(e){setCartNeedsLogin(e.status===401);setCartMessage(e.status===401?(lang==='zh'?'请先登录已开通的车主账号，购物车会保存在云端。':lang==='de'?'Bitte melden Sie sich mit einem freigeschalteten Kundenkonto an. Ihr Warenkorb wird in der Cloud gespeichert.':'Sign in with an active owner account to save your cart in the cloud.') : e.status===403?(lang==='zh'?'此功能仅对已开通的车主账号开放，请联系管理员。':lang==='de'?'Diese Funktion ist nur für freigeschaltete Kundenkonten verfügbar.':'This feature is available to approved owner accounts only.') : e.status===409?(lang==='zh'?'购物车或商品已更新，请重试':lang==='de'?'Warenkorb oder Produkt wurde geändert. Bitte erneut versuchen.':'Cart or product changed. Please try again.'):(lang==='zh'?'无法保存云端购物车，请检查网络或商品数量上限。':lang==='de'?'Cloud-Warenkorb konnte nicht gespeichert werden. Bitte Verbindung und Mengenlimits prüfen.':'Could not save the cloud cart. Check your connection or item limits.'))}finally{cartBusy.current=false;setCartSaving(false)}};
  const [data, setData] = useState(null), [error, setError] = useState(''), [attempt, setAttempt] = useState(0), [template, setTemplate] = useState(null);
  useEffect(() => {
    let active = true;
    setTemplate(null);
    if (!productId) return () => { active = false; };
    fetch(`/api/cms/product-template?locale=${encodeURIComponent(lang)}`).then(r => r.ok ? r.json() : null).then(row => { if (active) setTemplate(row); }).catch(() => {});
    return () => { active = false; };
  }, [productId, lang]);
  const templateBlocks = useMemo(() => (template?.blocks || []).map(block => {
    if (block.componentKey === 'specs' && !block.bindings?.productId) return { ...block, bindings: { ...block.bindings, productId }, data: { specifications: data?.specifications || [] } };
    if (block.componentKey === 'productGallery' && !(block.bindings?.productIds || []).length) return { ...block, data: { products: data ? [{ id: productId, kind: data.kind, title: data.title, image: data.images?.[0] }] : [] } };
    return block;
  }), [template, data, productId]);
  useEffect(() => {
    const controller = new AbortController();
    setData(null); setError('');
    const query=new URLSearchParams({lang,page:String(page)});if(selectedKind)query.set('kind',selectedKind);if(search)query.set('q',search);
    const url = productId ? `/api/catalog/products/${encodeURIComponent(productId)}?lang=${lang}` : `/api/catalog/products?${query}`;
    fetch(url, { signal: controller.signal }).then(async r => { if (!r.ok) throw Error(r.status === 404 ? t.missing : t.error); return r.json(); }).then(setData).catch(e => { if (e.name !== 'AbortError') setError(e.message); });
    return () => controller.abort();
  }, [productId, lang, page, selectedKind, search, attempt]);
  useEffect(()=>{let active=true;setOffers([]);setOffersError('');if(!productId){setOffersLoading(false);return()=>{active=false}}setOffersLoading(true);fetch(`/api/catalog/products/${encodeURIComponent(productId)}/offers?lang=${lang}`).then(r=>{if(!r.ok)throw Error('price request failed');return r.json()}).then(rows=>{if(active)setOffers(rows)}).catch(()=>{if(active)setOffersError(t.priceError)}).finally(()=>{if(active)setOffersLoading(false)});return()=>{active=false}},[productId,lang,offerAttempt,t]);
  useEffect(() => {
    const route = productId ? `/catalog/${lang}/${encodeURIComponent(productId)}` : `/catalog/${lang}${page>1?`?page=${page}`:''}`;
    const hasIndexableContent = productId ? Boolean(data) : Boolean(data?.items?.length);
    const alternates = [];
    setPageMetadata({
      lang,
      title: data?.title || (productId ? t.missing : t.title),
      description: data?.description || `${t.title} — ${t.subtitle}`,
      path: route,
      image: data?.images?.[0]?.url,
      alternates,
      robots: showCart || showOrders || error || !productId && (selectedKind || requestedKind && !selectedKind || search || !hasIndexableContent) ? 'noindex,nofollow' : 'index,follow',
    });
  }, [lang, data, productId, page, selectedKind, requestedKind, search, showCart, showOrders, error, t]);
  return <div className="catalog-site">
    <header className="catalog-header"><a href={home} className="catalog-brand"><img className="alsvid-brand-logo" src="/alsvid-logo.png" alt="ALSVID" /><span>{t.subtitle}</span></a><nav><a href={`${home}?orders=1`}>{lang==='zh'?'我的订单申请':lang==='de'?'Meine Anfragen':'My requests'}</a><a href={`${home}?cart=1`}>{lang==='zh'?'购物车':lang==='de'?'Warenkorb':'Cart'}</a></nav></header>
    <main>
      {showOrders ? <CatalogOrders lang={lang}/> : showCart ? <CatalogCart lang={lang}/> : error ? <section className="catalog-state" role="alert"><p>{error}</p><button onClick={() => setAttempt(n => n + 1)}>{t.retry}</button> <a href={home}>{t.back}</a></section> : !data ? <p className="catalog-state" role="status">{t.loading}</p> : productId ? <>
        <a className="catalog-back" href={listingPath(page,selectedKind,search)}>← {t.back}</a><article className="catalog-product"><div className="catalog-gallery">{data.images.length ? data.images.map((image, i) => <img key={image.id} src={image.url} alt={`${data.title} ${i + 1}`} />) : <div className="catalog-no-image">{t.noImage}</div>}</div><div><p className="catalog-eyebrow">{t[data.kind]} {data.model && ` / ${data.model}`}</p><h1>{data.title}</h1><p className="catalog-description">{data.description}</p><div><h2>{lang==='zh'?'公开价格':lang==='de'?'Preise':'Prices'}</h2>{offersLoading?<p role="status">{t.priceLoading}</p>:offersError?<p role="alert">{offersError} <button type="button" onClick={()=>setOfferAttempt(value=>value+1)}>{t.retry}</button></p>:offers.length?offers.map(o=><p key={o.sku+o.currency}>{o.spec} · {o.color} — {o.currency} {o.unitPrice} <button type="button" disabled={cartSaving} onClick={()=>addToCart(o)}>{lang==='zh'?'加入购物车':lang==='de'?'In den Warenkorb':'Add to cart'}</button></p>):<p className="hint" />}{cartMessage&&<p role="status">{cartMessage}</p>}{cartNeedsLogin&&<p><a href={`/my?returnTo=${encodeURIComponent(`${home}?cart=1`)}`}>{lang==='zh'?'登录车主账号':lang==='de'?'Beim Kundenkonto anmelden':'Sign in to your owner account'} ↗</a></p>}</div>          {data.specifications.length > 0 && <><h2>{t.specs}</h2><dl>{data.specifications.map((row, i) => <div key={i}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}</dl></>}</div></article>
        {templateBlocks.length > 0 && <BlocksRenderer blocks={templateBlocks} lang={lang}/>}
      </> : <><section className="catalog-intro"><p className="catalog-eyebrow">ALSVID / {t.subtitle}</p><h1>{t.title}</h1><form className="catalog-search" role="search" onSubmit={e=>{e.preventDefault();window.location.assign(listingPath(1,selectedKind,searchDraft.trim().slice(0,120)))}}><input type="search" maxLength={120} aria-label={t.searchPlaceholder} placeholder={t.searchPlaceholder} value={searchDraft} onChange={e=>setSearchDraft(e.target.value)}/><button type="submit">{t.searchButton}</button>{search&&<a href={listingPath(1,selectedKind,'')}>{t.clearSearch}</a>}</form><nav className="catalog-filters" aria-label={t.subtitle}>{[['',t.all],['vehicle',t.vehicle],['part',t.part]].map(([kind,label])=><a key={kind||'all'} href={listingPath(1,kind)} aria-current={selectedKind===kind?'page':undefined}>{label}</a>)}</nav></section>{data.items.length ? <div className="catalog-grid">{data.items.map(product => <a className="catalog-card" key={product.id} href={`${home}/${encodeURIComponent(product.id)}${contextQuery.toString()?`?${contextQuery}`:''}`}><div className="catalog-card-image">{product.images[0] ? <img src={product.images[0].url} alt={product.title} loading="lazy" /> : <div className="catalog-no-image">{t.noImage}</div>}</div><div className="catalog-card-copy"><p className="catalog-eyebrow">{t[product.kind]} {product.model && ` / ${product.model}`}</p><h2>{product.title}</h2>{product.prices?.length?product.prices.map(price=><p className="catalog-card-price" key={price.currency}>{price.currency} {price.unitPrice} {t.from}</p>):<p className="catalog-card-price catalog-card-price--empty">{t.noPrices}</p>}<span>{t.details} ↗</span></div></a>)}</div> : <p className="catalog-state">{search?t.noMatches:selectedKind==='vehicle'?t.emptyVehicle:selectedKind==='part'?t.emptyPart:t.empty}</p>}<nav className="catalog-pagination" aria-label={t.subtitle}>{page > 1 && <a href={listingPath(page-1)}>← {t.prev}</a>}{data.hasMore && <a href={listingPath(page+1)}> {t.next} →</a>}</nav></>}
    </main><footer className="catalog-footer"><img className="alsvid-brand-logo" src="/alsvid-logo.png" alt="ALSVID" /><span>{t.subtitle}</span></footer>
  </div>;
}
