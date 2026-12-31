import React,{useState} from 'react';
import {adminFetch} from '../api.js';
const toLocal=value=>{if(!value)return '';const d=new Date(value);if(Number.isNaN(d.getTime()))return '';return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)};
export default function ListingPricePanel({listing,disabled,onSaved}){
 const rows=listing.skus.flatMap(s=>s.prices.filter(p=>p.published).map(p=>({...p,sku:s.sku,key:s.sku+'|'+p.currency})));
 const [key,setKey]=useState(rows[0]?.key||''),[draft,setDraft]=useState(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const row=rows.find(r=>r.key===key);if(!row)return null;
 const base={unitPrice:row.unitPrice,active:!!row.promotion,salePrice:row.promotion?.salePrice||'',startsAt:toLocal(row.promotion?.startsAt),endsAt:toLocal(row.promotion?.endsAt),referencePrice:row.promotion?.referencePrice||'',referenceEvidence:row.promotion?.referenceEvidence||'',referenceConfirmed:false};
 const form=draft||base,patch=(field,value)=>setDraft({...form,[field]:value});
 const save=async()=>{if(busy||disabled)return;
  const unitPrice=Number(form.unitPrice);
  if(!Number.isFinite(unitPrice)||unitPrice<=0){setMessage('售价须为大于 0 的金额。');return}
  if(form.active){
   const salePrice=Number(form.salePrice);
   if(!Number.isFinite(salePrice)||salePrice<=0){setMessage('活动价须为大于 0 的金额。');return}
   if(salePrice>=unitPrice){setMessage('活动价须低于售价。');return}
   if(form.referencePrice!==''&&form.referencePrice!=null&&!(Number(form.referencePrice)>0)){setMessage('降价前 30 天最低实际售价如填写须大于 0。');return}
   if(!form.startsAt||!form.endsAt){setMessage('设置活动价时开始与结束时间必填。');return}
   const startsAt=new Date(form.startsAt),endsAt=new Date(form.endsAt);
   if(Number.isNaN(startsAt.getTime())||Number.isNaN(endsAt.getTime())){setMessage('活动开始/结束时间无效，请重新选择。');return}
   if(endsAt<=startsAt){setMessage('活动结束时间须晚于开始时间。');return}
  }
  setBusy(true);setMessage('');try{
  const promotion=form.active?{salePrice:form.salePrice,startsAt:new Date(form.startsAt).toISOString(),endsAt:new Date(form.endsAt).toISOString(),referencePrice:form.referencePrice||null,referenceEvidence:form.referenceEvidence,referenceConfirmed:form.referenceConfirmed}:null;
  const response=await adminFetch('/api/storefront/listings/'+encodeURIComponent(listing.id)+'/price',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({sku:row.sku,currency:row.currency,revision:listing.revision,unitPrice:form.unitPrice,promotion})});
  const result=await response.json();if(!response.ok)throw Error(result.error||'价格保存失败');
  setMessage(result.storefrontRevalidate?.ok?'价格已保存，缓存回调已确认。':'价格已保存，缓存刷新尚未确认。');await onSaved?.(result);setDraft(null);
 }catch(e){setMessage(e.message)}finally{setBusy(false)}};
 return <section className="card shop-panel"><h3>售价 / 活动价</h3><p className="hint">活动按时自动切换，历史订单不变。划线价须确认降价前 30 天最低价。下架后改 SKU/价格将清除活动。</p><fieldset disabled={disabled||busy} style={{border:0,padding:0}}><div className="form-grid"><label>SKU / 币种<select value={key} onChange={e=>{setKey(e.target.value);setDraft(null)}}>{rows.map(r=><option key={r.key} value={r.key}>{r.sku} · {r.currency}</option>)}</select></label><label>售价<input type="number" min="0" step="0.01" value={form.unitPrice} onChange={e=>patch('unitPrice',e.target.value)}/></label><label><input type="checkbox" checked={form.active} onChange={e=>patch('active',e.target.checked)}/> 设置活动价</label>{form.active&&<><label>活动价<input type="number" min="0" step="0.01" value={form.salePrice} onChange={e=>patch('salePrice',e.target.value)}/></label><label>开始时间<input type="datetime-local" value={form.startsAt} onChange={e=>patch('startsAt',e.target.value)}/></label><label>结束时间<input type="datetime-local" value={form.endsAt} onChange={e=>patch('endsAt',e.target.value)}/></label><label>降价前30天最低实际售价（可留空）<input type="number" min="0" step="0.01" value={form.referencePrice} onChange={e=>patch('referencePrice',e.target.value)}/></label><label>历史价格核验依据<textarea maxLength={1000} value={form.referenceEvidence} onChange={e=>patch('referenceEvidence',e.target.value)}/></label><label><input type="checkbox" checked={form.referenceConfirmed} onChange={e=>patch('referenceConfirmed',e.target.checked)}/> 已核实真实价格记录（仅活动开始后确认）</label></>}</div><button type="button" className="btn primary" onClick={save} disabled={!draft||busy}>保存并应用价格</button></fieldset>{message&&<p role="status">{message}</p>}</section>
}
