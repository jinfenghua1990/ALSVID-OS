'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import type { CatalogProduct, Locale } from '@/lib/alsvid-api';

const labels = {
  de: { gallery: 'Produktbilder', previous: 'Vorheriges Bild', next: 'Nächstes Bild' },
  en: { gallery: 'Product images', previous: 'Previous image', next: 'Next image' },
  zh: { gallery: '商品图片', previous: '上一张', next: '下一张' },
} satisfies Record<Locale, Record<string, string>>;

export function ProductGallery({ images, title, locale, productId, style = 'standard', priority = true }: { priority?: boolean; images: CatalogProduct['images']; title: string; locale: Locale; productId:string; style?: 'standard' | 'immersive' | 'mosaic' | 'columns' }) {
  const [active, setActive] = useState(0);
  const [variantImages,setVariantImages]=useState<CatalogProduct['images']|null>(null);
  const fallbackByTitle=/a1 ultra/i.test(title)?[{id:'local-a1u',url:'/images/a1-ultra/a1-ultra-studio-kv-4k.jpg'}]:/l1 pro/i.test(title)?[{id:'local-l1p',url:'/api/public/model-media/01a2d430-0828-7ae6-bfba-bd2b6c7e3c5c'}]:/\bl1\b/i.test(title)?[{id:'local-l1',url:'/products/fc2/side-studio-1536.webp'}]:/\ba1\b/i.test(title)?[{id:'local-a1',url:'/products/fc1/side-transparent.png'}]:[];
  const [failedUrls,setFailedUrls]=useState<ReadonlySet<string>>(new Set());
  const markFailed=(url:string)=>setFailedUrls(prev=>prev.has(url)?prev:new Set(prev).add(url));
  const rawImages=variantImages?.length?variantImages:(images?.length?images:fallbackByTitle);
  const aliveImages=rawImages.filter(image=>!failedUrls.has(image.url));
  const displayImages=aliveImages.length?aliveImages:fallbackByTitle.filter(image=>!failedUrls.has(image.url));
  const variantKey=useRef('');
  useEffect(()=>{const handler=(event:Event)=>{const detail=(event as CustomEvent).detail;if(detail?.productId!==productId)return;const next=Array.isArray(detail.images)?detail.images.filter((x:any)=>x&&typeof x.url==='string'&&typeof x.id==='string'):[];
    // 颜色单选/数量变化都会重发 purchase-config；图集没变时绝不重置
    // 当前图片位置（此前重置到第一张让点颜色/改数量都跳回第一张）。
    // 图集真变了也只把位置钳制到新图集范围内，保留同一角度。
    const key=next.map((x:any)=>x.id).join('|');if(key===variantKey.current)return;variantKey.current=key;
    setVariantImages(next.length?next:null);
    const length=next.length||images?.length||fallbackByTitle.length;
    if(length>0)setActive(index=>Math.min(index,length-1));
  };window.addEventListener('alsvid:purchase-config',handler);return()=>window.removeEventListener('alsvid:purchase-config',handler)},[productId,images]);
  useEffect(()=>{if(displayImages.length&&active>=displayImages.length)setActive(displayImages.length-1)},[active,displayImages.length]);
  const current = displayImages[active] || displayImages[0];
  const nextImage = displayImages.length > 1 ? displayImages[(active + 1) % displayImages.length] : undefined;
  const dialog=useRef<HTMLDialogElement>(null);
  const [zoomArmed,setZoomArmed]=useState(false);
  const touchX=useRef<number|null>(null);
  const swipe=(endX:number)=>{if(touchX.current===null||displayImages.length<2)return;const delta=endX-touchX.current;touchX.current=null;if(Math.abs(delta)<40)return;setActive(i=>(i+(delta<0?1:-1)+displayImages.length)%displayImages.length)};
  const t = labels[locale];
  // 客户端组件里读不到服务端 env（非 NEXT_PUBLIC_ 变量在构建时被替换为 undefined），
  // 所以这里绝不能用 process.env.ALSVID_API_ORIGIN 拼绝对地址 —— 那会固化成
  // localhost:8089。站内 /api/* 有同域代理，相对路径就是正确做法。
  const src = (url: string) => (/^https?:\/\//i.test(url) ? url : url.startsWith('/') ? url : `/${url}`);

  return <div className={`product-gallery product-gallery--${style}`} aria-label={t.gallery}>
    <dialog ref={dialog} className="gallery-dialog" onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close()}}><div className="gallery-dialog-inner" onTouchStart={e=>{touchX.current=e.touches[0]?.clientX??null}} onTouchEnd={e=>swipe(e.changedTouches[0]?.clientX??0)}><button type="button" className="gallery-close" onClick={()=>dialog.current?.close()} aria-label={locale==='zh'?'关闭':locale==='de'?'Schließen':'Close'}>×</button>{current&&<Image src={src(current.url)} onError={()=>markFailed(current.url)} alt={title} width={1600} height={1200} sizes="90vw" loading={zoomArmed?'eager':'lazy'} fetchPriority={zoomArmed?'high':'auto'}/>}{displayImages.length>1&&<><span className="product-gallery__counter product-gallery__counter--dialog" aria-hidden="true">{active + 1} / {displayImages.length}</span><button type="button" className="product-gallery__arrow is-prev" aria-label={t.previous} onClick={()=>setActive(i=>(i-1+displayImages.length)%displayImages.length)}>‹</button><button type="button" className="product-gallery__arrow is-next" aria-label={t.next} onClick={()=>setActive(i=>(i+1)%displayImages.length)}>›</button></>}</div></dialog>
    {style === 'mosaic' && displayImages.length > 0 ? <div className="product-gallery__mosaic">{displayImages.map((image, index) => <button key={image.id} type="button" aria-label={`${title} ${index + 1}`} onPointerEnter={()=>setZoomArmed(true)} onFocus={()=>setZoomArmed(true)} onClick={() => {setActive(index);setZoomArmed(true);dialog.current?.showModal()}}><Image src={src(image.url)} onError={()=>markFailed(image.url)} alt={`${title} ${index + 1}`} width={900} height={760} sizes="(max-width:720px) 45vw, 28vw" priority={priority && index === 0}/></button>)}</div> : <>
    <div className="product-gallery__main" onTouchStart={e=>{touchX.current=e.touches[0]?.clientX??null}} onTouchEnd={e=>swipe(e.changedTouches[0]?.clientX??0)}>
      {current ? <Image key={current.id} className="product-gallery__img" src={src(current.url)} onError={()=>markFailed(current.url)} alt={`${title} ${active + 1}`} width={1200} height={1000} sizes="(max-width:720px) 90vw, 55vw" priority={priority && active === 0} /> : <div className="product-gallery__empty">{title}</div>}
      {nextImage && nextImage.id !== current?.id && <Image key={'preload-'+nextImage.id} className="product-gallery__preload" src={src(nextImage.url)} onError={()=>markFailed(nextImage.url)} alt="" aria-hidden="true" width={1200} height={1000} sizes="(max-width:720px) 90vw, 55vw" loading="eager" fetchPriority="low" />}
      {current&&<button type="button" className="gallery-enlarge" aria-label={locale==='de'?'Bild vergrößern':locale==='en'?'Enlarge image':'放大图片'} onPointerEnter={()=>setZoomArmed(true)} onFocus={()=>setZoomArmed(true)} onClick={()=>{setZoomArmed(true);dialog.current?.showModal()}}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/></svg></button>}
      {displayImages.length > 1 && <span className="product-gallery__counter" aria-hidden="true">{active + 1} / {displayImages.length}</span>}
      {displayImages.length > 1 && <>
        <button className="product-gallery__arrow is-prev" type="button" aria-label={t.previous} onClick={() => setActive(index => (index - 1 + displayImages.length) % displayImages.length)}>‹</button>
        <button className="product-gallery__arrow is-next" type="button" aria-label={t.next} onClick={() => setActive(index => (index + 1) % displayImages.length)}>›</button>
      </>}
    </div>
    {displayImages.length > 1 && <div className="product-gallery__thumbs" aria-label={t.gallery}>
      {displayImages.map((image, index) => <button key={image.id} type="button" className={index === active ? 'is-active' : ''} aria-label={`${title} ${index + 1}`} aria-pressed={index === active} onClick={() => setActive(index)}>
        <Image src={src(image.url)} onError={()=>markFailed(image.url)} alt={`${title} ${index + 1}`} width={160} height={140} sizes="96px" loading="eager" />
      </button>)}
    </div>}
    </>}
  </div>;
}
