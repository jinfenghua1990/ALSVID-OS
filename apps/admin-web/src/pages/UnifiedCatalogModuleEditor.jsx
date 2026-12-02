import React,{useCallback,useEffect,useState} from 'react';
import {api} from '../api.js';
import {CatalogLayoutPanel} from './ProductDesignPanels.jsx';
import {DESIGN_LOCALES} from './design-module-registry.js';
import ProductTemplateReleaseReview from './ProductTemplateReleaseReview.jsx';
import CmsPublicationNotice from './CmsPublicationNotice.jsx';

export default function UnifiedCatalogModuleEditor({moduleId,locale,workspaceKey,onWorkspaceDirtyChange,onBack}){
 const [row,setRow]=useState(null),[products,setProducts]=useState([]),[publishedMap,setPublishedMap]=useState(new Map()),[comparisonFields,setComparisonFields]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState(''),[reviewPage,setReviewPage]=useState(null),[attempt,setAttempt]=useState(0);
 const [publication,setPublication]=useState(null);
 useEffect(()=>{let alive=true;setLoading(true);setError('');(async()=>{try{
   const [rows,allProducts]=await Promise.all([api.cmsPages({type:'product_template',locale,path:'/products'}),api.products(undefined,true,{lite:true})]);
   const page=rows.find(item=>item.pageType==='product_template'&&item.path==='/products'&&item.locale===locale)||null;
   const listings=new Map(),fields=new Set();let pageNumber=1,result;
   do{result=await api.catalogProducts(locale,pageNumber++);for(const item of result.items||[]){if(item.productId&&item.slug)listings.set(String(item.productId),item.slug);if(item.kind==='vehicle')for(const spec of Array.isArray(item.specifications)?item.specifications:[])if(typeof spec.label==='string'&&spec.label.trim())fields.add(spec.label.trim())}}while(result.hasMore&&pageNumber<=20);
   if(alive){setRow(page);setProducts(Array.isArray(allProducts)?allProducts:[]);setPublishedMap(listings);setComparisonFields([...fields].sort((a,b)=>a.localeCompare(b,locale)).slice(0,40))}
 }catch(e){if(alive)setError(e.message||'读取列表页装修资料失败')}finally{if(alive)setLoading(false)}})();return()=>{alive=false}},[locale,attempt]);
 const reportDirty=useCallback(value=>onWorkspaceDirtyChange?.(workspaceKey,value),[workspaceKey,onWorkspaceDirtyChange]);
 return <div className="udw-edit">
   <header className="udw-top"><div><h2>{moduleId==='ALSVID-L02'?'整车展示与快速购买':moduleId==='ALSVID-L03'?'配件与增值服务商品':moduleId==='ALSVID-L04'?'服务与支持':moduleId==='ALSVID-L05'?'车型对比':'分类导航'}</h2><small>{moduleId} · {DESIGN_LOCALES.find(([code])=>code===locale)?.[1]} · 列表页共享配置</small></div><button className="btn" onClick={onBack}>返回工作台</button></header>
   <p className="hint">沿用现有 `/products` 商品模板和 CMS 草稿版本。商品、SKU、库存及价格继续从真实商品数据读取；保存草稿后须完成三种语言与两种设备的真实预览审核才能发布。</p>
   {error&&<p className="error-text" role="alert">{error}</p>}{notice&&<p className="hint" role="status">{notice}</p>}
   <CmsPublicationNotice publication={publication}/>
   {loading?<p className="hint">正在读取列表页配置…</p>:row?<CatalogLayoutPanel moduleId={moduleId} row={row} locale={locale} products={products} publishedMap={publishedMap} comparisonFields={comparisonFields} publishEnabled notify={setNotice} onDirtyChange={reportDirty} onReview={setReviewPage} reviewOpen={Boolean(reviewPage)}/>:<p className="hint">当前语言尚无 `/products` 商品模板记录。请先在现有页面管理中建立模板；此处不会创建第二份装修数据。</p>}
   {reviewPage&&<ProductTemplateReleaseReview key={reviewPage.id+':'+reviewPage.revision} page={reviewPage} previewScope="listing" onClose={()=>setReviewPage(null)} onPublished={updated=>{setReviewPage(null);setNotice('');setPublication({message:'列表模板已发布。',cache:updated.storefrontRevalidate});setAttempt(value=>value+1)}}/>}
 </div>;
}
