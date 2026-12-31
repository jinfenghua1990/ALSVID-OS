import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import './unified-design.css';

const LANG = { zh: '中文', en: '英文', de: '德文' };

export default function StorefrontListingReleaseReview({ listing, productKind = null, locale, targetRevision = null, previewAnchor, embed = true, onPublished, onClose }) {
  const [session,setSession]=useState(null),[origin,setOrigin]=useState(''),[active,setActive]=useState(0),[receipts,setReceipts]=useState({}),[busy,setBusy]=useState(false),[error,setError]=useState(''),[reload,setReload]=useState(0);
  const frame=useRef(null);
  const viewport=useRef(null);
  const [viewportWidth,setViewportWidth]=useState(0);
  const start=useCallback(async()=>{setBusy(true);setError('');setSession(null);setReceipts({});setActive(0);try{
    const [response,connection]=await Promise.all([api.startStorefrontListingReview(listing.id,locale,targetRevision),api.layoutStorefrontRevalidateStatus()]);
    const url=new URL(connection?.data?.storefrontPublicOrigin||'');
    if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error('前台预览地址无效');
    if(!Array.isArray(response.slots)||response.slots.length!==6||response.revision!==listing.revision)throw Error('六项预览会话不完整');
    const localeSlot = response.slots.findIndex(slot => slot.locale === locale && slot.device === 'desktop');
    if (previewAnchor && localeSlot >= 0) setActive(localeSlot);
    setOrigin(url.origin);setSession(response);
  }catch(e){setError(e.message||'无法启动商品预览')}finally{setBusy(false)}},[listing.id,listing.revision,locale,targetRevision,previewAnchor]);
  useEffect(() => { if (previewAnchor) void start(); }, [previewAnchor, start]);
  const slot=session?.slots[active],key=slot?`${slot.locale}:${slot.device}`:'';
  const frameWidth = slot?.device === 'mobile' ? 390 : 1200;
  const scale = previewAnchor && viewportWidth > 0 ? Math.min(1, viewportWidth / frameWidth) : 1;
  useEffect(() => {
    if (!previewAnchor || !session || !viewport.current) return;
    const observer = new ResizeObserver(([entry]) => setViewportWidth(entry.contentRect.width));
    observer.observe(viewport.current);
    return () => observer.disconnect();
  }, [previewAnchor, session]);
  useEffect(()=>{if(!session||!slot||!origin)return;const listener=event=>{
    if(event.source!==frame.current?.contentWindow||event.origin!==origin||event.data?.type!=='alsvid:storefront-listing-review-confirm'||event.data.session!==session.session||event.data.locale!==slot.locale||event.data.device!==slot.device||typeof event.data.receipt!=='string')return;
    setReceipts(old=>({...old,[key]:event.data.receipt}));
  };window.addEventListener('message',listener);return()=>window.removeEventListener('message',listener)},[session,slot,origin,key]);
  const publish=async()=>{if(!session||busy||session.slots.some(item=>!receipts[`${item.locale}:${item.device}`]))return;if(!window.confirm('确认将本次商品内容发布到正式网站？'))return;setBusy(true);setError('');try{
    const updated=await api.publishListing(listing.id,{revision:listing.revision,targetRevision,session:session.session,receipts:session.slots.map(item=>receipts[`${item.locale}:${item.device}`])});onPublished?.(updated);
  }catch(e){setError(e.message||'发布失败')}finally{setBusy(false)}};
  const publishDirect=async()=>{if(busy)return;if(!window.confirm('跳过六项预览，直接将本次商品内容发布到正式网站？'))return;setBusy(true);setError('');try{const updated=await api.publishListing(listing.id,{revision:listing.revision,targetRevision,directPublish:true});onPublished?.(updated)}catch(e){setError(e.message||'发布失败')}finally{setBusy(false)}};
  const resolvedKind = productKind || listing?.productKind || listing?.kind;
  const routeSegment = resolvedKind === 'part' ? 'products' : 'e-bikes';
  const src=slot&&origin?`${origin}/${slot.locale}/${routeSegment}/${encodeURIComponent(listing.slug)}?listingReviewToken=${encodeURIComponent(slot.token)}&parent=${encodeURIComponent(window.location.origin)}${previewAnchor ? '#' + encodeURIComponent(previewAnchor) : ''}`:'';
  const completed=Object.keys(receipts).length;
  const inline = Boolean(previewAnchor && embed);
  return <div style={inline ? { minWidth: 0 } : {position:'fixed',zIndex:10000,inset:0,overflow:'auto',padding:'2vh 2vw',background:'#172019a8'}}><section className="udw-review" role={inline ? undefined : 'dialog'} aria-modal={inline ? undefined : true} aria-label="商品发布审核" style={inline ? undefined : {maxWidth:1500,margin:'0 auto',background:'#fff'}}>
    <div className="udw-top"><h3>商品发布审核 · {completed}/6</h3><div className="udw-tabs"><button type="button" className="btn" disabled={busy} onClick={onClose}>关闭</button><button type="button" className="btn" disabled={busy} onClick={start}>{session?'重新开始':'加载六项预览'}</button><button type="button" className="btn" disabled={busy} onClick={publishDirect}>直接发布（跳过预览）</button><button type="button" className="btn primary" disabled={busy||completed!==6} onClick={publish}>确认发布</button></div></div>
    <p className="hint">{targetRevision?`本次将恢复商品历史版本 v${targetRevision}。`:'本次仅发布此商品的内容草稿。'}SKU、价格和库存保持独立；六项均须在真实商城中核对，内容更新后需重新审核。</p>{error&&<p role="alert" className="error-text">{error}</p>}
    {session&&slot&&<><div className="udw-tabs">{session.slots.map((item,index)=>{const itemKey=`${item.locale}:${item.device}`;return <button type="button" key={itemKey} className={'btn small'+(index===active?' primary':'')} onClick={()=>setActive(index)}>{LANG[item.locale]} {item.device==='desktop'?'PC':'移动端'} · {receipts[itemKey]?'已确认':'待确认'}</button>})}</div>
      <div className="udw-top"><small>{slot.draft?'本次商品草稿':'当前正式商品'} · {slot.device==='mobile'?'390px':'1200px'} 宽</small><button type="button" className="btn small" disabled={busy} onClick={()=>{setReceipts(old=>{const next={...old};delete next[key];return next});setReload(value=>value+1)}}>重新加载此项</button></div>
      <div ref={viewport} style={{height:'70vh',overflow:'auto',background:'#eee'}}>
        <div style={{width:frameWidth * scale, height:'100%', margin:'auto', position:'relative'}}>
          <iframe key={`${key}:${reload}`} ref={frame} title={`${LANG[slot.locale]} ${slot.device} 商品审核预览`} src={src} referrerPolicy="no-referrer" style={{position:'absolute',inset:'0 auto auto 0',width:frameWidth,height:`${100 / scale}%`,transform:`scale(${scale})`,transformOrigin:'top left',border:0,background:'#fff'}}/>
        </div>
      </div>
    </>}
  </section></div>;
}
