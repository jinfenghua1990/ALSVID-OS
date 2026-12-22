import React, { useEffect, useState } from 'react';
import { readLegacyCart } from '../legacy-cart.js';
import { setPageMetadata } from '../seo.js';
import './catalog.css';

const copy={
 zh:{title:'旧版选购意向',notice:'以下是此浏览器原有的参考选择，不是订单或可购买 SKU。请到新商品目录重新确认配置和价格。',empty:'此浏览器没有旧版选购意向。',unavailable:'无法读取旧版选择，请检查浏览器存储。',catalog:'查看新商品目录',quantity:'数量',current:'打开新购物车'},
 en:{title:'Previous selections',notice:'These selections are local browsing preferences, not orders or purchasable SKUs. Check configurations and prices in the new catalogue.',empty:'This browser has no previous selections.',unavailable:'Previous selections could not be read. Check browser storage.',catalog:'Browse the new catalogue',quantity:'Quantity',current:'Open the new cart'},
 de:{title:'Bisherige Auswahl',notice:'Dies sind lokal gespeicherte Merklisteinträge, keine Bestellungen oder kaufbaren SKUs. Bitte Ausstattung und Preise im neuen Katalog prüfen.',empty:'In diesem Browser gibt es keine bisherige Auswahl.',unavailable:'Die bisherige Auswahl konnte nicht gelesen werden. Bitte Browserspeicher prüfen.',catalog:'Neuen Katalog ansehen',quantity:'Anzahl',current:'Neuen Warenkorb öffnen'}
};
export default function LegacyCartPage({lang}) {
  const t=copy[lang],[cart,setCart]=useState(null);
  useEffect(()=>{setPageMetadata({lang,title:t.title,description:'',path:`/${lang}/cart`,robots:'noindex,nofollow'});try{setCart(readLegacyCart(window.localStorage,window.sessionStorage));}catch(_){setCart({items:[],available:false});}},[lang,t]);
  return <div className="catalog-site" lang={lang}><header className="catalog-header"><a className="catalog-brand" href={`/www/${lang}`}>ALSVID</a></header><main><section className="catalog-intro"><h1>{t.title}</h1><p>{t.notice}</p>
    {cart&&!cart.available?<p role="alert">{t.unavailable}</p>:cart?.items.length?<ul>{cart.items.map((item,index)=><li key={index}>{item.product==='FC1'?`A1 Ultra · ${item.model} · ${item.colour}`:item.product==='FC2'?'L1 Pro':`Accessory · ${item.category}`} · {t.quantity}: {item.quantity}</li>)}</ul>:cart&&<p>{t.empty}</p>}
    <p><a href={`/catalog/${lang}`}>{t.catalog}</a> · <a href={`/catalog/${lang}?cart=1`}>{t.current}</a></p>
  </section></main></div>;
}
