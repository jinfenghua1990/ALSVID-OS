import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';

// 市场转真：漏斗 + UTM 归因真数据；无数据源明示未通
export default function MarketingReports({ active = true, section }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [days, setDays] = useState(30);
  const load = useCallback(async () => {
    setError('');
    try { const r = await api.marketingReports(days); setData(r.data ?? r); }
    catch (e) { setError(e.message || '读取失败'); }
  }, [days]);
  useEffect(() => { if (active) load(); }, [active, load]);
  if (!data) return <div className={error ? 'error-text' : 'hint'}>{error ? <>{error} <button type="button" className="btn small" onClick={load}>重新加载</button></> : '加载市场数据…'}</div>;
  const f = data.funnel;
  const pct = (a, b) => (b ? `${(a / b * 100).toFixed(1)}%` : '—');
  return <div>
    <div className="row mb12">{[7, 30, 90].map(d => <button key={d} type="button" className={'btn small' + (days === d ? ' primary' : '')} onClick={() => setDays(d)}>近{d}天</button>)}
      <span className="hint">ecom_events 真数据 · 成交事件暂未归因到 UTM（收款写 Purchase 时未带 UTM）</span></div>
    <div className="metric-grid">
      {[['浏览', f.views], ['加购', `${f.carts} · ${pct(f.carts, f.views)}`], ['结算', `${f.checkouts} · ${pct(f.checkouts, f.carts)}`], ['成交事件', f.purchases]].map(([label, v]) =>
        <div key={label} className="metric-card"><span className="metric-label">{label}</span><strong>{f.unknown ? '—' : v}</strong></div>)}
    </div>
    {(section === 'overview' || section === 'channels') && <div className="card mb16">
      <div className="section-title" style={{ marginTop: 0 }}>UTM 归因 <span className="hint">按浏览量 Top {data.utmLimit||50}</span></div>
      {data.utm.length ? <table className="table"><thead><tr><th>来源</th><th>媒介</th><th>活动</th><th>浏览</th><th>加购</th><th>结算</th><th>成交</th></tr></thead>
        <tbody>{data.utm.map((r, i) => <tr key={i}><td>{r.source}</td><td>{r.medium}</td><td>{r.campaign}</td><td>{r.views}</td><td>{r.carts}</td><td>{r.checkouts}</td><td>{r.purchases}</td></tr>)}</tbody></table>
        : <p className="hint">暂无带 UTM 的访问。用下方生成器发链接后自动归因。</p>}
    </div>}
    {section === 'overview' && <>
      <div className="card mb16"><div className="section-title" style={{ marginTop: 0 }}>渠道状态</div>
        <table className="table"><tbody>{data.channels.map(c => <tr key={c.key}><td>{c.label}</td>
          <td><span className={'tag' + (c.status === 'live' ? ' on' : ' plan')}>{c.status === 'live' ? '已通' : '未通'}</span></td><td className="hint">{c.note || ''}</td></tr>)}</tbody></table></div>
      <div className="metric-grid">
        <div className="metric-card"><span className="metric-label">内容页 已发布/总</span><strong>{data.pages ? `${data.pages.published}/${data.pages.total}` : '—'}</strong></div>
        <div className="metric-card"><span className="metric-label">优惠券配置</span><strong>{data.coupons.length}</strong><span className="hint">{data.couponNote}</span></div>
      </div>
    </>}
    {section === 'coupons' && <div className="card mb16"><div className="section-title" style={{ marginTop: 0 }}>优惠券（只读）<span className="hint">{data.couponNote}</span></div>
      {data.coupons.length ? <table className="table"><thead><tr><th>券</th><th>状态</th><th>有效期</th></tr></thead>
        <tbody>{data.coupons.map(c => <tr key={c.id}><td>{c.name}</td><td>{c.enabled ? '启用' : '停用'}</td><td>{c.start || '—'} ~ {c.end || '—'}</td></tr>)}</tbody></table>
        : <p className="hint">未配置。去商城运营›价格设置配置。</p>}</div>}
  </div>;
}
