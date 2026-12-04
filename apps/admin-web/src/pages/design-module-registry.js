// Stable IDs follow docs/storefront-module-ids.md; retired IDs are never reused.
const shell=(id,name,kind)=>({id:'ALSVID-'+id,name,kind,scope:'shared',path:'/site-shell/'+kind});
const item=(id,name,scope='page')=>({id:'ALSVID-'+id,name,scope});
export const SHELL_MODULES=[shell('G01','营销公告栏','announcement'),shell('G02','顶部导航栏','header'),item('G03','页面主体容器','structural'),shell('G04','公共页脚','footer')];
export const PRODUCT_COMPONENT_STYLES = {
  purchaseLayout: [
    ['standard', '标准双栏', '车图与选配均衡并排'],
    ['wide-gallery', '大图与选配侧栏', '车图占主宽，选配在侧栏'],
  ],
  coreLayout: [
    ['standard', '横排参数', '关键参数集中横排'],
    ['cards', '参数卡片', '每项参数独立卡片'],
  ],
  flatShowcaseLayout: [
    ['flat-full', '白底平铺全图版', '纯白极简双栏选购 + 多图平铺网格展示'],
    ['flat-compact', '白底平铺精简版', '纯白极简双栏选购与四格平铺缩略图'],
  ],
};

export const PAGE_MODULES={
 home:[
   item('H01','首页首屏'),
   item('H02','四款车型'),
   item('H03','技术参数'),
   item('H04','场景与品牌故事')
 ],
 list:[item('L01','分类导航'),item('L02','整车展示与快速购买'),item('L03','配件与增值服务商品'),item('L04','服务与支持'),item('L05','车型对比')],
 detail:[{...item('P00','商品专属吸顶导航','structural')},item('P01','车型选配与核心参数','product'),{...item('P01-01','交互式车型选配','product'),styleField:'purchaseLayout'},{...item('P01-02','四项核心参数','product'),styleField:'coreLayout'},{...item('P01-03','白底平铺商品展示','product'),styleField:'flatShowcaseLayout'},item('P02','商品主视觉与营销','product'),item('P04','沉浸式产品图文','product'),item('P05','完整技术参数','product'),item('P06','包装清单','product'),item('P07','产品下载','product'),item('P08','常见问题','product'),item('P09','售后保障','product'),item('P10','配送服务','product')],
 transaction:[],
};
// Display numbers are aliases. Stored IDs, anchors and release snapshots remain unchanged.
export const HOME_DISPLAY_MODULES = [['SY-01','首页首屏 KV'],['SY-02','产品视觉展示'],['SY-03','核心技术展示'],['SY-04','骑行场景展示'],['SY-05','品牌形象展示']];
export const PUBLIC_DESIGN_RELEASE_NOTE = '现有公共区域发布审核只展示首页。改全站公告、导航或页脚前，还需在测试站核对商品详情和购物车。';
export const PUBLIC_DESIGN_STANDARD = { id:'ALSVID-DESIGN-STANDARD', name:'全站设计规范', scope:'reference' };
export const PRODUCT_TEMPLATE_REFERENCE = [['MB-01','商品导航模板'],['MB-02','商品选配模板'],['MB-03','参数展示模板'],['MB-04','图文展示模板'],['MB-05','用户评价模板'],['MB-06','通用政策模板']];
export const PRODUCT_MANAGED_REFERENCE = [['XQ-01','商品专属导航栏'],['XQ-13','用户评价'],['XQ-14','退换货政策'],['XQ-15','其他说明']];
const DISPLAY_CODES = Object.freeze({
 'ALSVID-H01':'SY-01','ALSVID-H02':'SY-02','ALSVID-H03':'SY-03','ALSVID-H04':'SY-04',
 'ALSVID-L01':'SP-01','ALSVID-L02':'SP-02','ALSVID-L03':'SP-03','ALSVID-L04':'SP-04','ALSVID-L05':'SP-05',
 'ALSVID-P00':'XQ-01','ALSVID-P02-GALLERY':'XQ-02','ALSVID-P01-01':'XQ-03','ALSVID-P01-03':'XQ-03-01',
 'ALSVID-P01-02':'XQ-04','ALSVID-P02':'XQ-05','ALSVID-P04':'XQ-06','ALSVID-P05':'XQ-07','ALSVID-P06':'XQ-08',
 'ALSVID-P07':'XQ-09','ALSVID-P08':'XQ-10','ALSVID-P09':'XQ-11','ALSVID-P10':'XQ-12',
 'ALSVID-G01':'GG-01','ALSVID-G02':'GG-02','ALSVID-G04':'GG-03','ALSVID-DESIGN-STANDARD':'GG-04',
});
export function designDisplayCode(id){return DISPLAY_CODES[id] || id?.replace('ALSVID-','') || '';}
export function designModulesForScope(scope,page){
 if(scope==='listing')return PAGE_MODULES.list.map(module=>pageModule(module.id));
 if(scope==='public')return [...SHELL_MODULES.filter(module=>module.kind),PUBLIC_DESIGN_STANDARD];
 return modulesFor(page);
}
export const EDITABLE_PAGE_MODULES=[{id:'ALSVID-L01',name:'分类导航',scope:'page',editor:'catalog-layout',pageType:'product_template',path:'/products'}, {id:'ALSVID-L02',name:'整车展示与快速购买',scope:'page',editor:'catalog-layout',pageType:'product_template',path:'/products'}, {id:'ALSVID-L03',name:'配件与增值服务商品',scope:'page',editor:'catalog-layout',pageType:'product_template',path:'/products'}, {id:'ALSVID-L04',name:'服务与支持',scope:'page',editor:'catalog-layout',pageType:'product_template',path:'/products'}, {id:'ALSVID-L05',name:'车型对比',scope:'page',editor:'catalog-layout',pageType:'product_template',path:'/products'},...PAGE_MODULES.home.map(module=>({...module,editor:'homepage-block',pageType:'home',path:'/'})),...PAGE_MODULES.detail.slice(1).map(module=>({...module,editor:'product-listing'})),{...item('P02-GALLERY','白底主图与细节图库','product'),editor:'product-listing'}];
export const PRODUCT_WORKSPACE_GROUPS=[
 {title:'选购与活动',description:'常改的部分：大图旁的选配布局、主视觉和活动展示。SKU、售价和库存仍读商品系统。',modules:[
  {id:'ALSVID-P01-01',label:'车型选配'},
  {id:'ALSVID-P02-GALLERY',label:'白底主图与细节图库'},
  {id:'ALSVID-P02',label:'商品主视觉与活动展示'},
  {id:'ALSVID-P01-03',label:'平铺选购展示'},
 ]},
 {title:'固定商品资料',description:'只有车型资料或说明变化时才进入，不需要随活动重做。',modules:[
  {id:'ALSVID-P01-02',label:'四项核心参数'},
  {id:'ALSVID-P04',label:'详情图文'},
  {id:'ALSVID-P05',label:'完整技术参数'},
  {id:'ALSVID-P06',label:'包装清单'},
  {id:'ALSVID-P07',label:'产品下载'},
  {id:'ALSVID-P08',label:'常见问题'},
  {id:'ALSVID-P09',label:'售后保障'},
  {id:'ALSVID-P10',label:'配送服务'},
 ]},
];
export const DESIGN_LOCALES=[['zh','中文'],['en','英文'],['de','德文']];
export const DESIGN_DEVICES=[['desktop','PC'],['mobile','移动端']];
export function modulesFor(page){
 if(!Object.hasOwn(PAGE_MODULES,page))return [];
 const modules=['home','list','detail'].includes(page)?PAGE_MODULES[page].map(module=>pageModule(module.id)||module):PAGE_MODULES[page];
 return [...SHELL_MODULES.slice(0,1),...(page==='detail'?[]:SHELL_MODULES.slice(1,2)),...(page==='detail'?modules.slice(0,1):[]),SHELL_MODULES[2],...(page==='detail'?modules.slice(1):modules),SHELL_MODULES[3]];
}
export function shellModule(id){return SHELL_MODULES.find(m=>m.id===id&&m.kind)||null}
export function pageModule(id){return EDITABLE_PAGE_MODULES.find(m=>m.id===id)||null}
export function selectWebsiteListing(rows, slug) {
 return (Array.isArray(rows)?rows:[]).find(row=>row.channel==='website'&&(!slug||row.slug===slug))||null;
}
export function productModuleVisibility(moduleId=''){
 const all=!moduleId;
 return {
  purchase:all||moduleId==='ALSVID-P01'||moduleId==='ALSVID-P01-01',
  core:all||moduleId==='ALSVID-P01'||moduleId==='ALSVID-P01-02',
  flatShowcase:all||moduleId==='ALSVID-P01'||moduleId==='ALSVID-P01-03',
 };
}
export function editorKey(id,locale){if(!shellModule(id)||!DESIGN_LOCALES.some(([code])=>code===locale))return null;return id+':'+locale}
export function blankShell(kind){if(kind==='announcement')return {kind,enabled:false,text:'',href:''};if(kind==='header')return {kind,brand:'',links:[]};if(kind==='footer')return {kind,brand:'',groups:[]};throw Error('未知全局模块')}
export function shellValue(page,kind){
 const v=page?.draft?.siteShell||page?.published?.siteShell;
 if(v&&v.kind!==kind)throw Error('装修记录与模块不匹配');
 return v?JSON.parse(JSON.stringify(v)):blankShell(kind);
}
export function shellState(page){
 if(!page)return {published:'—',draft:'未创建',enabled:'未配置'};
 const hasDraft=Boolean(page.draft||page.hasDraft)&&(!page.publishedVersion||page.revision!==page.publishedRevision);
 const published=page.published?.siteShell;
 const enabled=page.status!=='active'?'停用':!page.publishedVersion?'未发布':published?.kind==='announcement'?(published.enabled?'启用':'关闭'):'已发布';
 return {published:page.publishedVersion?'v'+page.publishedVersion:'未发布',draft:hasDraft?'待发布':'—',enabled};
}
