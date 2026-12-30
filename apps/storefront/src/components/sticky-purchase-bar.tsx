'use client';
import {useEffect,useState} from 'react';
import type {Locale} from '@/lib/alsvid-api';
// 询价口径：与购买区「加入订购申请」一致，不冒充在线下单。
const labels={de:{buy:'Anfrage hinzufügen',loading:'Wird aktualisiert…'},en:{buy:'Add to request',loading:'Updating…'},zh:{buy:'加入订购申请',loading:'正在更新…'}} satisfies Record<Locale,Record<string,string>>;
export function StickyPurchaseBar({locale,productId,initialPrice,disabled=false,model,revealAfterId}:{locale:Locale;productId:string;initialPrice:string;disabled?:boolean;model?:string;revealAfterId?:string}){
 const [price,setPrice]=useState(initialPrice),[quantity,setQuantity]=useState(1),[blocked,setBlocked]=useState(disabled),[busy,setBusy]=useState(false),t=labels[locale];
 // 详情页：购买区还在视口内时不重复出现，滚过购买区后才浮出。
 const [visible,setVisible]=useState(!revealAfterId);
 useEffect(()=>{const handler=(event:Event)=>{const detail=(event as CustomEvent).detail;if(detail?.productId!==productId)return;setPrice(String(detail.price||''));setQuantity(Number.isSafeInteger(detail.quantity)&&detail.quantity>0?detail.quantity:1);setBlocked(Boolean(detail.disabled))};window.addEventListener('alsvid:purchase-config',handler);return()=>window.removeEventListener('alsvid:purchase-config',handler)},[productId]);
 useEffect(()=>{if(!revealAfterId)return;const el=document.getElementById(revealAfterId);if(!el){setVisible(true);return}
  const observer=new IntersectionObserver(([entry])=>setVisible(!entry.isIntersecting&&entry.boundingClientRect.top<0),{threshold:0});
  observer.observe(el);return()=>observer.disconnect()},[revealAfterId]);
 const buy=()=>{if(blocked||busy)return;setBusy(true);window.dispatchEvent(new CustomEvent('alsvid:purchase-now',{detail:{productId,mode:'add'}}));window.setTimeout(()=>setBusy(false),1200)};
 return <aside className={'sticky-purchase-bar'+(visible?' is-visible':'')} aria-label={t.buy} aria-hidden={!visible||undefined} inert={!visible||undefined}>
  <span className="sticky-purchase-bar__meta">{model&&<small>{model}</small>}<strong>{price||'—'}{quantity>1&&<span className="sticky-purchase-bar__qty"> × {quantity}</span>}</strong></span>
  <button type="button" disabled={blocked||busy} onClick={buy}>{busy?t.loading:t.buy}</button>
 </aside>;
}
