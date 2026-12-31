import React,{useEffect,useRef,useState} from 'react';
import {api} from '../api.js';

const lang={zh:'中文',en:'英文',de:'德文'};
const pages={home:'首页',product:'商品详情',cart:'购物车'};
const devices={desktop:'PC',mobile:'移动端'};
const keyOf=slot=>slot.context+':'+slot.locale+':'+slot.device;
const requiredKeys=new Set(Object.keys(pages).flatMap(context=>Object.keys(lang).flatMap(locale=>Object.keys(devices).map(device=>keyOf({context,locale,device})))));

export default function ShellReleaseReview({page,onPublished,onClose}){
 const [session,setSession]=useState(null),[origin,setOrigin]=useState(''),[active,setActive]=useState(0),[receipts,setReceipts]=useState({}),[busy,setBusy]=useState(false),[error,setError]=useState(''),[reload,setReload]=useState(0);
 const frame=useRef(null),alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[]);
 const start=async()=>{
   setBusy(true);setError('');setSession(null);setReceipts({});setActive(0);
   try{
     const [response,connection]=await Promise.all([api.startShellReview(page.id,page.revision),api.layoutStorefrontRevalidateStatus()]);
     const url=new URL(connection?.data?.storefrontPublicOrigin||'');
     if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error('前台预览地址无效');
     if(!Array.isArray(response.slots)||response.slots.length!==requiredKeys.size||response.revision!==page.revision||
       new Set(response.slots.map(keyOf)).size!==requiredKeys.size||
       response.slots.some(s=>!requiredKeys.has(keyOf(s))||typeof s.token!=='string'||!s.token))throw Error('跨页面预览会话不完整，请确认后台与前台版本一致');
     if(alive.current){setOrigin(url.origin);setSession(response)}
   }catch(e){if(alive.current)setError(e.message||'无法启动预览')}
   finally{if(alive.current)setBusy(false)}
 };
 const slot=session?.slots[active],key=slot?keyOf(slot):'';
 useEffect(()=>{
   if(!session||!slot||!origin)return;
   const listener=e=>{
     if(e.source!==frame.current?.contentWindow||e.origin!==origin||e.data?.type!=='alsvid:shell-review-confirm'||e.data.session!==session.session||e.data.locale!==slot.locale||e.data.device!==slot.device||e.data.context!==slot.context||typeof e.data.receipt!=='string')return;
     setReceipts(old=>({...old,[key]:e.data.receipt}));
   };
   window.addEventListener('message',listener);
   return()=>window.removeEventListener('message',listener);
 },[session,slot,origin,key]);
 const publish=async()=>{
   if(!session||busy||session.slots.some(s=>!receipts[keyOf(s)]))return;
   if(!window.confirm('确认将本语言草稿发布到正式网站？其他语言不变。'))return;
   setBusy(true);setError('');
   try{const updated=await api.publishReviewedShell(page.id,{revision:page.revision,session:session.session,receipts:session.slots.map(s=>receipts[keyOf(s)])});onPublished(updated)}
   catch(e){if(alive.current)setError(e.message||'发布失败')}
   finally{if(alive.current)setBusy(false)}
 };
 const publishDirect=async()=>{if(busy)return;if(!window.confirm('跳过跨页面预览，直接将本语言草稿发布到正式网站？'))return;setBusy(true);setError('');try{onPublished(await api.publishReviewedShell(page.id,{revision:page.revision,directPublish:true}))}catch(e){if(alive.current)setError(e.message||'发布失败')}finally{if(alive.current)setBusy(false)}};
 const src=slot&&origin?origin+'/design-preview?token='+encodeURIComponent(slot.token)+'&parent='+encodeURIComponent(window.location.origin):'';
 const completed=Object.keys(receipts).length;
 return <section className="udw-review">
   <div className="udw-top"><h3>公共区域发布前预览 · {completed}/{requiredKeys.size}</h3><div className="udw-tabs"><button type="button" className="btn" disabled={busy} onClick={onClose}>关闭</button><button type="button" className="btn" disabled={busy} onClick={start}>{session?'重新开始':'加载跨页面预览'}</button><button type="button" className="btn" disabled={busy} onClick={publishDirect}>直接发布（跳过预览）</button><button type="button" className="btn primary" disabled={busy||completed!==requiredKeys.size} onClick={publish}>确认发布</button></div></div>
   <p className="hint">本次仅发布 {lang[page.locale]} 草稿，其他语言展示当前正式内容。首页、商品详情、空购物车按语言和设备分别确认；预览只读，不读取个人购物车、不提交订单。请在 30 分钟内完成，草稿修改后重新审核。</p>
   {error&&<p role="alert" className="error-text">{error}</p>}
   {session&&<>{Object.entries(pages).map(([context,title])=><div className="udw-tabs" role="group" aria-label={title} key={context}>
     <strong>{title}</strong>{session.slots.map((s,i)=>s.context===context&&<button type="button" key={keyOf(s)} className={'btn small'+(i===active?' primary':'')} onClick={()=>setActive(i)}>{lang[s.locale]} {devices[s.device]} · {receipts[keyOf(s)]?'已确认':'待确认'}</button>)}
   </div>)}
   <div className="udw-top"><small>{pages[slot.context]} · {slot.draft?'正在预览本次草稿':'正在核对其他语言正式内容'} · PC 采用 1200px，移动端采用 390px</small><button type="button" className="btn small" disabled={busy} onClick={()=>{setReceipts(old=>{const next={...old};delete next[key];return next});setReload(n=>n+1)}}>重新加载此项</button></div>
   <div style={{height:'70vh',overflow:'auto',background:'#eee'}}><iframe key={key+':'+reload} ref={frame} title={pages[slot.context]+' · '+lang[slot.locale]+' '+devices[slot.device]+' 真实预览'} src={src} referrerPolicy="no-referrer" style={{width:slot.device==='mobile'?390:1200,minWidth:slot.device==='mobile'?390:1200,height:'100%',display:'block',margin:'auto',border:0,background:'white'}}/></div></>}
 </section>
}
