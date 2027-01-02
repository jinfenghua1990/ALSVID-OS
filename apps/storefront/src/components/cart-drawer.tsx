'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { Locale, Offer } from '@/lib/alsvid-api';
import { ownerCartUrl, saveGuestChanges, withCartLock, cartChangedEvent, guestCartKey, notifyCartChanged, readGuestCart } from './cart-storage';
import { displayColorCode, humanColor } from '@/lib/offer-presentation';
import { currencyMinor } from '@/lib/format';

export const openCartDrawerEvent = 'alsvid:open-cart-drawer';
type Item = { productId:string; sku:string; currency:string; quantity:number };
type Row = Item & { accountId:string; title:string; colorLabel?:string; image?:string; unitPrice?:string; guestQty:number; serverQty:number };
const copy = {
  zh:{title:'询价袋',close:'关闭',loading:'正在读取询价袋…',empty:'询价袋是空的',browse:'浏览整车',cart:'编辑询价袋',checkout:'继续订购申请',subtotal:'商品小计',error:'询价袋读取失败，请重试。',unavailable:'商品或价格不可用',note:'非约束性订购申请；运费和税费以确认结果为准，暂不在线收款。',qty:'数量',remove:'移除',decrease:'减少数量',increase:'增加数量'},
  en:{title:'Request bag',close:'Close',loading:'Loading your request bag…',empty:'Your request bag is empty',browse:'Explore E-Bikes',cart:'Edit request bag',checkout:'Continue request',subtotal:'Items subtotal',error:'Could not load your request bag. Try again.',unavailable:'Product or price unavailable',note:'Non-binding order request; shipping and tax are subject to confirmation, no online payment.',qty:'Quantity',remove:'Remove',decrease:'Decrease quantity',increase:'Increase quantity'},
  de:{title:'Ihre Anfrage',close:'Schließen',loading:'Anfrage wird geladen…',empty:'Ihre Anfrage ist leer',browse:'E-Bikes ansehen',cart:'Anfrage bearbeiten',checkout:'Anfrage fortsetzen',subtotal:'Zwischensumme',error:'Die Anfrage konnte nicht geladen werden. Bitte erneut versuchen.',unavailable:'Artikel oder Preis nicht verfügbar',note:'Unverbindliche Bestellanfrage; Versand und Steuern werden noch bestätigt, keine Online-Zahlung.',qty:'Menge',remove:'Entfernen',decrease:'Menge verringern',increase:'Menge erhöhen'},
} as const;
async function json(url:string) {
  const response=await fetch(url,{cache:'no-store'});
  if(!response.ok) throw new Error('request failed');
  return response.json();
}
function minor(value:string|undefined) {
  if (!value || !/^\d{1,9}(?:\.\d{1,2})?$/.test(value)) return null;
  const [a,b='']=value.split('.');
  return Number(a)*100+Number((b+'00').slice(0,2));
}
export function CartDrawer({locale}:{locale:Locale}) {
  const t=copy[locale], pathname=usePathname();
  const dialog=useRef<HTMLDialogElement>(null), generation=useRef(0), selfRefresh=useRef(false);
  const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(false),[rows,setRows]=useState<Row[]>([]);
  useEffect(()=>{setOpen(false)},[pathname]);
  useEffect(()=>{
    const show=()=>setOpen(true);
    window.addEventListener(openCartDrawerEvent,show);
    return()=>window.removeEventListener(openCartDrawerEvent,show);
  },[]);
  useEffect(()=>{
    const el=dialog.current;
    if(open && el && !el.open)el.showModal();
    else if(!open && el?.open)el.close();
    if(!open)return;
    const overflow=document.body.style.overflow;
    document.body.style.overflow='hidden';
    return()=>{document.body.style.overflow=overflow};
  },[open]);
  const load=async(keepRows=false)=>{
    const seq=++generation.current;
    if(!keepRows)setBusy(true);setError(false);
    try{
      const guestItems:Item[]=readGuestCart();
      let serverItems:Item[]=[];
      let accountId='';
      const fetchProduct=async(id:string)=>{
        try{
          const url='/api/catalog/products/'+encodeURIComponent(id), query='?lang='+locale;
          const [product,offers]=await Promise.all([json(url+query),json(url+'/offers'+query)]);
          return [id,{product,offers:Array.isArray(offers)?offers as Offer[]:[]}] as const;
        }catch{return [id,null] as const}
      };
      // 访客商品不等 auth 返回，与登录态检查并行，抽屉少等一轮往返
      const guestProducts=Promise.all([...new Set(guestItems.map(item=>item.productId))].map(fetchProduct));
      const auth=await fetch('/api/auth/status',{cache:'no-store'});
      if(auth.ok){
        const user=(await auth.json())?.user;
        if(user?.role==='owner'){
          accountId=String(user.id);
          const cart=await json(ownerCartUrl(accountId));
          if(!Array.isArray(cart?.items))throw new Error('invalid cart');
          serverItems=cart.items;
        }
      }else if(auth.status!==401&&auth.status!==403)throw new Error('auth unavailable');
      const items=[...serverItems,...guestItems];
      const merged=new Map<string,Item&{guestQty:number;serverQty:number}>();
      for(const [list,field] of [[serverItems,'serverQty'],[guestItems,'guestQty']] as const){
        for(const item of list){
          const key=JSON.stringify([item.productId,item.sku,item.currency]);
          const current=merged.get(key)||{...item,quantity:0,guestQty:0,serverQty:0};
          current.quantity+=item.quantity;current[field]+=item.quantity;merged.set(key,current);
        }
      }
      const guestIds=new Set(guestItems.map(item=>item.productId));
      const extraIds=[...new Set(items.map(item=>item.productId))].filter(id=>!guestIds.has(id));
      const products=[...await guestProducts,...await Promise.all(extraIds.map(fetchProduct))];
      const byProduct=new Map(products);
      const next=[...merged.values()].map(item=>{
        const record=byProduct.get(item.productId);
        const offer=record?.offers.find(x=>x.sku===item.sku&&x.currency===item.currency);
        const displayColor=offer?displayColorCode(record?.product?.slug,offer.color):'';
        return {...item,accountId,title:record?.product?.title||item.sku,colorLabel:displayColor?humanColor(displayColor,locale):undefined,image:offer?.images?.[0]?.url||record?.product?.images?.[0]?.url,unitPrice:offer?.unitPrice};
      });
      if(seq===generation.current)setRows(next);
    }catch{if(seq===generation.current)setError(true)}
    // 最新一次加载结束必须清 busy：keepRows 的刷新若不清，会被先前被取代的
    // load() 置上的 busy 卡住，列表停在「加载中」直到关重开。
    finally{if(seq===generation.current)setBusy(false)}
  };
  useEffect(()=>{
    if(!open)return;
    selfRefresh.current=false;
    // 外部变更（其它组件/标签页）保留现有行刷新，不闪烁成加载态；
    // 本抽屉改量自己发的通知由 updateRow 的 load(true) 收尾，跳过避免双加载竞态。
    const refresh=()=>{if(selfRefresh.current){selfRefresh.current=false;return}void load(true)};
    const storage=(e:StorageEvent)=>{if(e.key===guestCartKey)refresh()};
    void load();
    window.addEventListener(cartChangedEvent,refresh);
    window.addEventListener('storage',storage);
    return()=>{generation.current++;window.removeEventListener(cartChangedEvent,refresh);window.removeEventListener('storage',storage)};
  },[open,locale]);
  const [updating,setUpdating]=useState('');
  const updateRow=async(row:Row,target:number)=>{
    const key=JSON.stringify([row.productId,row.sku,row.currency]);
    if(busy||updating||target<0||target>100)return;
    setUpdating(key);
    try{
      await withCartLock(async () => {
        const delta=target-row.quantity;
        // 增量记访客袋（结账合并流程统一处理）；减量先扣访客、再扣服务端。
        const before=readGuestCart();
        const guest=[...before];
        const guestIndex=guest.findIndex(item=>item.productId===row.productId&&item.sku===row.sku&&item.currency===row.currency);
        if ((guest[guestIndex]?.quantity ?? 0) !== row.guestQty) throw Error('cart changed');
        let serverDelta=0;
        if(delta>=0){
          if(guestIndex>=0)guest[guestIndex]={...guest[guestIndex],quantity:guest[guestIndex].quantity+delta};
          else guest.push({productId:row.productId,sku:row.sku,currency:row.currency,quantity:delta});
        }else{
          let remaining=-delta;
          const fromGuest=Math.min(remaining,row.guestQty);remaining-=fromGuest;
          if(guestIndex>=0){
            const nextQty=guest[guestIndex].quantity-fromGuest;
            if(nextQty>0)guest[guestIndex]={...guest[guestIndex],quantity:nextQty};else guest.splice(guestIndex,1);
          }
          serverDelta=-remaining;
        }
        if(serverDelta!==0){
          const cart=await json(ownerCartUrl(row.accountId));
          if(!Array.isArray(cart?.items)||!Number.isSafeInteger(cart?.revision))throw new Error('invalid cart');
          const serverRow = (cart.items as Item[]).find(item=>item.productId===row.productId&&item.sku===row.sku&&item.currency===row.currency);
          if (serverRow?.quantity !== row.serverQty) throw Error('cart changed');
          const nextItems=(cart.items as Item[]).map(item=>item.productId===row.productId&&item.sku===row.sku&&item.currency===row.currency?{...item,quantity:item.quantity+serverDelta}:item).filter(item=>item.quantity>0);
          const response=await fetch('/api/portal/storefront/cart',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({expectedAccountId:row.accountId,revision:cart.revision,items:nextItems})});
          if(!response.ok)throw new Error('update failed');
        }
        if (delta > 0 || row.guestQty) saveGuestChanges(before, guest);
      });
      selfRefresh.current=true;
      notifyCartChanged();
      await load(true);
    }catch{setError(true)}
    finally{setUpdating('')}
  };
  const totals=new Map<string,number>();
  const ready=rows.length>0&&rows.every(row=>Number(minor(row.unitPrice))>0&&row.quantity<=100)&&rows.length<=50;
  if(ready)for(const row of rows)totals.set(row.currency,(totals.get(row.currency)||0)+minor(row.unitPrice)!*row.quantity);
  const money=(value:number,currency:string)=>currencyMinor(value,currency,locale);
  return <dialog ref={dialog} className="alsvid-cart-drawer" aria-label={t.title} onClose={()=>setOpen(false)} onClick={event=>{if(event.target===event.currentTarget){const box=event.currentTarget.getBoundingClientRect();if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)setOpen(false)}}}>
    <div className="alsvid-cart-drawer-inner">
      <header><h2>{t.title}</h2><button type="button" onClick={()=>setOpen(false)} aria-label={t.close} autoFocus>×</button></header>
      <div className="alsvid-cart-drawer-lines" aria-live="polite" aria-busy={busy}>
        {busy&&!rows.length?<div className="alsvid-cart-drawer-skeleton" role="status"><p>{t.loading}</p><span aria-hidden="true"/><span aria-hidden="true"/></div>:error?<p role="alert">{t.error} <button type="button" onClick={()=>void load()}>{locale==='zh'?'重试':locale==='de'?'Erneut versuchen':'Retry'}</button></p>:!rows.length?<p>{t.empty} <Link href={'/'+locale+'/e-bikes'} onClick={()=>setOpen(false)}>{t.browse} →</Link></p>:rows.map(row=><article key={JSON.stringify([row.productId,row.sku,row.currency])}>
          {row.image?(row.image.startsWith('/')?<Image src={row.image} alt="" width={176} height={144} sizes="88px" loading="eager" fetchPriority="high"/>:<img src={row.image} alt="" width={88} height={72} loading="eager"/>):<span className="alsvid-cart-drawer-thumb-empty" aria-hidden="true"/>}<div><strong>{row.title}</strong><small>{row.colorLabel?row.colorLabel+' · ':''}{row.sku}</small><span className="alsvid-cart-drawer-qty"><button type="button" aria-label={t.decrease} disabled={busy||!!updating} onClick={()=>void updateRow(row,row.quantity-1)}>−</button><span aria-label={t.qty}>{row.quantity}</span><button type="button" aria-label={t.increase} disabled={busy||!!updating||row.quantity>=100} onClick={()=>void updateRow(row,row.quantity+1)}>+</button><button type="button" className="alsvid-cart-drawer-remove" disabled={busy||!!updating} onClick={()=>void updateRow(row,0)}>{t.remove}</button></span></div><span>{!(Number(minor(row.unitPrice))>0)?t.unavailable:money(minor(row.unitPrice)!*row.quantity,row.currency)}</span>
        </article>)}
      </div>
      <div className="alsvid-cart-drawer-bottom">
        {ready&&[...totals].map(([currency,value])=><p key={currency}>{t.subtotal} <strong>{money(value,currency)}</strong></p>)}
        <small>{t.note}</small>
        {ready&&!busy&&!error&&totals.size===1&&<Link className="button" href={'/'+locale+'/cart?step=checkout'} onClick={()=>setOpen(false)}>{t.checkout}</Link>}
        <Link className="button button--secondary" href={'/'+locale+'/cart'} onClick={()=>setOpen(false)}>{t.cart}</Link>
      </div>
    </div>
  </dialog>;
}
