import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import CatalogPage from './pages/CatalogPage.jsx';
import PortalPage from './pages/PortalPage.jsx';
import SupplierPortalPage from './pages/SupplierPortalPage.jsx';
import HomePage from './pages/HomePage.jsx';
import CmsPublicPage from './pages/CmsPublicPage.jsx';
import DealerApplicationForm from './pages/DealerApplicationForm.jsx';
import LoginPage from './pages/LoginPage.jsx';
import ProductReferencePage from './pages/ProductReferencePage.jsx';
import PublicLocationsPage from './pages/PublicLocationsPage.jsx';
import DealerPartnershipPage from './pages/DealerPartnershipPage.jsx';
import LegacyCartPage from './pages/LegacyCartPage.jsx';
import { parseCatalogRoute } from './catalog-route.js';
import { parsePortalRoute } from './portal-route.js';
import { parseWebsiteProductRoute, parseUnmigratedWebsiteRoute, parseLegacyWebsiteHome, parsePublicLocationsRoute, parseDealerPartnershipRoute, legacyCatalogDestination } from './website-route.js';
import './styles.css';

const hostname = window.location.hostname.toLowerCase();
const portalRoute = parsePortalRoute(window.location.pathname, hostname);
const portalKind = portalRoute?.kind || null;
const publicHome = /^\/www(?:\/(?:zh|en|de))?\/?$/.test(window.location.pathname) || hostname.startsWith('www.');
const homeLang = window.location.pathname === '/www/de' ? 'de' : window.location.pathname === '/www/zh' ? 'zh' : window.location.pathname === '/www/en' ? 'en' : (navigator.language || '').toLowerCase().startsWith('zh') ? 'zh' : (navigator.language || '').toLowerCase().startsWith('de') ? 'de' : 'en';
async function authFetch(path, options) { try { return await fetch(path, options); } catch (_) { throw Error('无法连接账号服务，请检查网络后重试'); } }
async function authJson(response) { try { return await response.json(); } catch (_) { throw Error('账号服务返回异常，请稍后重试'); } }
function AuthGate(){
  const [status,setStatus]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const returnToValue=new URLSearchParams(window.location.search).get('returnTo');
  const ownerReturnTo=portalKind==='owner'&&/^\/catalog\/(?:zh|en|de)\?cart=1$/.test(returnToValue||'')?returnToValue:null;
  useEffect(()=>{let robots=document.head.querySelector('meta[name="robots"]');if(!robots){robots=document.createElement('meta');robots.name='robots';document.head.appendChild(robots)}robots.content='noindex,nofollow';document.title=portalKind==='owner'?'ALSVID 车主中心':portalKind==='dealer'?'ALSVID 经销商中心':portalKind==='supplier'?'ALSVID 供应商门户':'ALSVID 管理系统'},[]);
  useEffect(()=>{if(status?.user?.role==='owner'&&ownerReturnTo)window.location.replace(ownerReturnTo)},[status?.user?.role,ownerReturnTo]);
  const refresh=async()=>{const r=await authFetch('/api/auth/status');if(!r.ok)throw Error('无法连接账号服务，请稍后重试');setStatus(await authJson(r))};
  useEffect(()=>{refresh().catch(e=>setError(e.message))},[]);
  const submit=async (e,loginUsername,loginPassword,onAuthenticated)=>{e.preventDefault();setBusy(true);setError('');try{if(!status.initialized){const r=await authFetch('/api/auth/setup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:loginUsername,password:loginPassword})});const data=await authJson(r);if(!r.ok)throw Error(data.error||'设置失败')}const r=await authFetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:loginUsername,password:loginPassword})});const data=await authJson(r);if(!r.ok)throw Error(data.error||'登录失败');await onAuthenticated?.();if(data.user?.role==='owner'&&ownerReturnTo){window.location.replace(ownerReturnTo);return}await refresh()}catch(e){setError(e.message);await refresh().catch(()=>{})}finally{setBusy(false)}};
  const logout=async()=>{try{const r=await authFetch('/api/auth/logout',{method:'POST'});if(!r.ok)throw Error('退出登录失败，请重试');await refresh()}catch(e){window.alert(e.message||'退出登录失败，请重试')}};
  if(status?.user&&portalKind&&status.user.role!==portalKind)return <main style={{maxWidth:600,margin:'10vh auto',padding:24}}><h2>当前账号不属于此门户</h2><p>请使用对应的{portalKind==='supplier'?'供应商':portalKind==='owner'?'车主':'经销商'}账号登录。</p><a href="/">返回我的工作区</a> <button className="btn" onClick={logout}>退出并切换账号</button></main>;
  if(status?.user&&portalRoute&&!portalRoute.supported)return <main style={{maxWidth:600,margin:'10vh auto',padding:24}}><h2>该页面尚未迁移</h2><p>此功能暂不可从此入口访问。</p><a href={portalKind==='owner'?'/my':'/dealer'}>返回门户首页</a> <button type="button" onClick={logout}>退出登录</button></main>;
  if(status?.user)return <>{['owner','dealer'].includes(status.user.role)?<><PortalPage user={status.user} onLogout={logout} targetSection={portalRoute?.section}/><button onClick={logout} style={{position:'fixed',right:12,bottom:12,zIndex:1000}} className="btn">退出登录 · {status.user.username}</button></>:status.user.role==='supplier'?<SupplierPortalPage user={status.user} onLogout={logout}/>:<App user={status.user} onLogout={logout}/>}</>;
  if(!status)return <div className="hint" style={{padding:24}} />;
  if(portalKind&&!status.initialized)return <main style={{padding:24}}>门户尚未开通，请联系管理员。</main>;
  return <LoginPage status={status} error={error} busy={busy} onSubmit={submit} portalKind={portalKind}>{portalKind==='dealer'&&status.initialized&&<DealerApplicationForm/>}</LoginPage>;
}
const catalogRoute = parseCatalogRoute(window.location.pathname);
const websiteProductRoute = parseWebsiteProductRoute(window.location.pathname);
const legacyWebsiteHome = parseLegacyWebsiteHome(window.location.pathname);
const publicLocationsRoute = parsePublicLocationsRoute(window.location.pathname);
const dealerPartnershipRoute = parseDealerPartnershipRoute(window.location.pathname);
const legacyCatalog = legacyCatalogDestination(window.location.pathname, window.location.search, window.location.hash);
const legacyCart = window.location.pathname.match(/^\/(zh|en|de)\/(?:cart|checkout)\/?$/);
const unmigratedWebsiteRoute = parseUnmigratedWebsiteRoute(window.location.pathname);
const cmsRoute = window.location.pathname.match(/^\/www\/(zh|en|de)\/([a-z0-9][a-z0-9/-]*?)\/?$/);
const unavailableCopy = { zh: ['页面尚未迁移', '此页面暂不可用。', '返回官网'], en: ['Page not yet migrated', 'This page is temporarily unavailable.', 'Back to website'], de: ['Seite noch nicht migriert', 'Diese Seite ist vorübergehend nicht verfügbar.', 'Zur Website'] };
function UnmigratedWebsitePage({lang}) { const [title, message, back] = unavailableCopy[lang]; useEffect(()=>{document.title=`${title} · ALSVID`; let robots=document.querySelector('meta[name="robots"]'); if(!robots){robots=document.createElement('meta');robots.name='robots';document.head.appendChild(robots)} robots.content='noindex,nofollow'},[title]); return <main lang={lang} style={{maxWidth:600,margin:'10vh auto',padding:24}}><h1>{title}</h1><p>{message}</p><a href={`/www/${lang}`}>{back}</a></main>; }
function CatalogRedirect({destination}) { useEffect(()=>window.location.replace(destination),[destination]); return <a href={destination}>ALSVID →</a>; }
createRoot(document.getElementById('root')).render(catalogRoute ? <CatalogPage lang={catalogRoute.lang} productId={catalogRoute.productId} /> : websiteProductRoute ? <ProductReferencePage lang={websiteProductRoute.lang} product={websiteProductRoute.product} /> : legacyWebsiteHome ? <HomePage lang={legacyWebsiteHome.lang} /> : publicLocationsRoute ? <PublicLocationsPage {...publicLocationsRoute} /> : dealerPartnershipRoute ? <DealerPartnershipPage {...dealerPartnershipRoute} /> : legacyCatalog ? <CatalogRedirect destination={legacyCatalog} /> : legacyCart ? <LegacyCartPage lang={legacyCart[1]} /> : unmigratedWebsiteRoute ? <UnmigratedWebsitePage lang={unmigratedWebsiteRoute.lang} /> : portalRoute ? <AuthGate /> : cmsRoute ? <CmsPublicPage lang={cmsRoute[1]} path={`/${cmsRoute[2]}`} /> : publicHome ? <HomePage lang={homeLang} /> : <AuthGate />);
