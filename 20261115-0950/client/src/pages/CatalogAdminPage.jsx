import StorefrontOrdersAdmin from './StorefrontOrdersAdmin.jsx';
import StorefrontReviewsAdmin from './StorefrontReviewsAdmin.jsx';
import StorefrontPageAdmin from './StorefrontPageAdmin.jsx';
import AssetLibrary from './AssetLibrary.jsx';
import CmsPageManager from './CmsPageManager.jsx';
import ShopOverview, { ShopPageHead } from './ShopOverview.jsx';
import ShopProductList from './ShopProductList.jsx';
import React, { Suspense, lazy, startTransition, useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';

const StorefrontBuilderAdmin = lazy(() => import('./StorefrontBuilderAdmin.jsx'));

export default function CatalogAdminPage({ user, active = true, workspaceKey, onWorkspaceDirtyChange, section = 'overview', onSectionChange, onOpenProduct, onCreateProduct }) {
  const [publishedIds,setPublishedIds]=useState(()=>new Set());
  const [pageView,setPageView]=useState('homepage');
  const [products, setProducts] = useState([]);
  const [builderDirty,setBuilderDirty]=useState(false),[homepageDirty,setHomepageDirty]=useState(false),[cmsDirty,setCmsDirty]=useState(false),[ordersDirty,setOrdersDirty]=useState(false),[reviewsDirty,setReviewsDirty]=useState(false);
  const productsLoadVersion=useRef(0);
  const reportWorkspaceDirty=useCallback(value=>onWorkspaceDirtyChange?.(workspaceKey,value),[onWorkspaceDirtyChange,workspaceKey]);
  useEffect(()=>{reportWorkspaceDirty(builderDirty||homepageDirty||cmsDirty||ordersDirty||reviewsDirty)},[builderDirty,homepageDirty,cmsDirty,ordersDirty,reviewsDirty,reportWorkspaceDirty]);
  const reloadProducts=useCallback(()=>{const version=++productsLoadVersion.current;return api.products().then(rows=>{if(version===productsLoadVersion.current)setProducts(rows);return rows}).catch(()=>[])},[]);
  useEffect(() => { if(!active)return;const version=++productsLoadVersion.current;api.products().then(rows=>{if(version===productsLoadVersion.current)setProducts(rows)}).catch(()=>{});return()=>{productsLoadVersion.current++}; }, [active]);
  useEffect(() => { if(!active||section!=='products')return;let cancelled=false;api.catalogProducts('zh').then(result=>{if(!cancelled)setPublishedIds(new Set((result.items||[]).map(item=>String(item.id))))}).catch(()=>{});return()=>{cancelled=true}; }, [active,section,products]);
  if (section === 'overview') return <ShopOverview active={active} onNavigate={onSectionChange}/>;
  if (section === 'media') return <>
    <ShopPageHead />
    <AssetLibrary active={active} user={user}/>
  </>;
  if (section === 'orders') return <div className="shop-work">
    <ShopPageHead />
    <StorefrontOrdersAdmin active={active} onDirtyChange={setOrdersDirty} onGotoReviews={()=>onSectionChange?.('reviews')}/>
  </div>;
  if (section === 'reviews') return <div className="shop-work">
    <ShopPageHead />
    <StorefrontReviewsAdmin active={active} onDirtyChange={setReviewsDirty}/>
  </div>;
  if (section === 'pages' && pageView === 'builder') return <>
    <ShopPageHead actions={<button type="button" className="btn" onClick={() => setPageView('homepage')}>← 返回页面管理</button>} />
    <Suspense fallback={<p className="hint" />}><StorefrontBuilderAdmin active={active} user={user} onDirtyChange={setBuilderDirty}/></Suspense>
  </>;
  if (section === 'pages') return <>
    <ShopPageHead actions={<button type="button" className="btn small primary" onClick={() => startTransition(() => setPageView('builder'))}>首页可视化装修</button>} />
    <CmsPageManager active={active} user={user} onDirtyChange={setCmsDirty}/>
    <div className="mt16"><StorefrontPageAdmin active={active} user={user} onDirtyChange={setHomepageDirty}/></div>
  </>;
  return <div className="shop-work">
    <ShopPageHead actions={<>
      <button type="button" className="btn small" onClick={()=>onSectionChange?.('media')}>上传图片</button>
      <a className="btn small" href="/catalog/zh" target="_blank" rel="noreferrer">打开官网 ↗</a>
      <details className="shop-newwrap">
        <summary className="btn small primary">＋ 新建商品</summary>
        <div className="shop-menu">
          <button type="button" onClick={()=>onCreateProduct?.('vehicle')}><b>新建整车</b><span className="hint" /></button>
          <button type="button" onClick={()=>onCreateProduct?.('part')}><b>新建零配件</b><span className="hint" /></button>
        </div>
      </details>
    </>} />
    <ShopProductList products={products} publishedIds={publishedIds} user={user} onOpenProduct={onOpenProduct} onGotoMedia={()=>onSectionChange?.('media')} onRefresh={reloadProducts}/>
  </div>;
}
