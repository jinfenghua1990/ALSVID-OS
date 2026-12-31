'use client';
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { ProductScene } from '@/lib/alsvid-api';
import { optimizedImageProps } from '@/lib/image-src';
export function ImmersiveScene({scene,index,alt,anchor}:{scene:ProductScene;index:number;alt:string;anchor?:string}) {
  const root=useRef<HTMLElement>(null);
  const [mediaFailed,setMediaFailed]=useState(false);
  const layered=scene.presentation==='layered'&&scene.type==='image'&&!!scene.url;
  const motion=layered?'none':scene.animation||'fade';
  useEffect(()=>{
    const el=root.current;
    if(!el||motion==='none'||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    let frame=0,entered=false;
    const sync=()=>{
      const rect=el.getBoundingClientRect();
      const threshold=(scene.trigger??20)/100;
      const progress=Math.max(0,Math.min(1,(window.innerHeight*(1-threshold)-rect.top)/Math.max(1,Math.min(rect.height,window.innerHeight)*.65)));
      if(progress>0)entered=true;
      el.style.setProperty('--scene-progress',String(scene.scrollLinked?progress:entered?1:0));
    };
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(()=>{frame=0;sync()})};
    sync();window.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule);
    return()=>{window.removeEventListener('scroll',schedule);window.removeEventListener('resize',schedule);cancelAnimationFrame(frame)};
  },[motion,scene.trigger,scene.scrollLinked]);
  const bg=scene.background==='solid'?scene.backgroundColor:scene.background==='gradient'?`linear-gradient(145deg,${scene.backgroundColor},${scene.backgroundEnd})`:scene.background==='image'&&scene.backgroundUrl?`url("${optimizedImageProps(scene.backgroundUrl,[1920]).src}") center/cover no-repeat`:undefined;
  const copy=scene.title||scene.subtitle||scene.caption||scene.text;
  // 素材未公开/已删除时公开路由 404：整区隐藏，不留破图或空块（数据问题在后台修）。
  if(mediaFailed&&(scene.type==='image'||scene.type==='video'))return null;
  if (layered) return <figure className="product-detail-layer" data-module-id={'ALSVID-P04-'+String(index).padStart(2,'0')} style={{background:bg}}>
    {/* 原图经优化器按容器宽度缩放，避免整段下载 MB 级 PNG；尺寸属性给浏览器预留 16/9 盒子防跳动（CSS 同为 aspect-ratio:16/9） */}
    <img className="product-detail-layer__image" {...optimizedImageProps(scene.url || '',[828,1200,1920],'(max-width:1280px) 100vw, 1280px')} width={1600} height={900} loading="lazy" decoding="async" alt={scene.alt||alt} onError={()=>setMediaFailed(true)}/>
    {copy&&<figcaption className="product-detail-layer__copy" style={{color:scene.textColor||'#171717'}}>
      {scene.title&&<h2 style={{fontSize:`clamp(24px,4vw,${scene.fontSize??48}px)`}}>{scene.title}</h2>}
      {scene.subtitle&&<p className="product-detail-layer__subtitle">{scene.subtitle}</p>}
      {(scene.caption||scene.text)&&<p>{scene.caption||scene.text}</p>}
    </figcaption>}
  </figure>;
  return <section ref={root} id={anchor} data-module-id={index>0?'ALSVID-P04-'+String(index).padStart(2,'0'):undefined} className={`immersive-scene motion-${motion} text-${scene.textPosition||'bottom-center'}`} style={{background:bg,color:scene.textColor||'#fff',minHeight:scene.hold?`${100+scene.hold}svh`:undefined,'--scene-duration':`${scene.duration??600}ms`} as CSSProperties}>
    <div className={'immersive-scene__stage'+(motion==='sticky'?' is-sticky':'')}>
      {scene.type==='video'&&scene.url?<video className="immersive-scene__media" src={scene.url} controls playsInline preload="none" onError={()=>setMediaFailed(true)} style={{objectFit:scene.fit||'cover',objectPosition:scene.mediaPosition||'center',scale:(scene.scale??100)/100}}/>:scene.type==='image'&&scene.url?<img className="immersive-scene__media" {...optimizedImageProps(scene.url)} loading="lazy" decoding="async" alt={scene.alt||alt} onError={()=>setMediaFailed(true)} style={{objectFit:scene.fit||'cover',objectPosition:scene.mediaPosition||'center',scale:(scene.scale??100)/100}}/>:null}
      {copy&&<div className="immersive-scene__copy">{scene.title&&<h2 style={{fontSize:`clamp(24px,5vw,${scene.fontSize??48}px)`}}>{scene.title}</h2>}{scene.subtitle&&<h3>{scene.subtitle}</h3>}{(scene.caption||scene.text)&&<p>{scene.caption||scene.text}</p>}</div>}
    </div>
  </section>
}

// P02 hero-first 主视觉：素材 404 时隐藏整区，避免破图占位。
export function HeroVisualImage({src,alt}:{src:string;alt:string}) {
  const [failed,setFailed]=useState(false);
  if(failed)return null;
  return <img {...optimizedImageProps(src,[828,1200,1920],'100vw')} alt={alt} fetchPriority="high" decoding="async" onError={()=>setFailed(true)}/>;
}
