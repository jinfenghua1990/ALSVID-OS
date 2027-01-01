import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { money } from './UnifiedOrdersPage.jsx';
import { Fold } from '../components/Secondary.jsx';

const TODO = [['pendingQuote', '待报价'], ['pendingConfirm', '待经销确认'], ['pendingAllocate', '待配货'], ['pendingPayShip', '待收款/发货'], ['pendingDeliver', '待签收'], ['pendingReturns', '退货待审']];

export default function DealerExtras({ active = true, onOpenTab }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState(null);
  const load = useCallback(async () => {
    setError('');
    try { const r = await api.dealerExtras(); setData(r.data ?? r); }
    catch (e) { setError(e.message || '读取失败'); }
  }, []);
  useEffect(() => { if (active) load(); }, [active, load]);
  if (!data) return <div className={error ? 'error-text' : 'hint'}>{error ? <>{error} <button type="button" className="btn small" onClick={load}>重新加载</button></> : '加载经销聚合…'}</div>;
  return <div>
    {!!data.errors?.length && <p className="error-text" role="alert">经销聚合部分数据读取失败（{data.errors.join('、')}），下方空值不代表真实为零，请刷新重试。</p>}
    <div className="metric-grid">{TODO.map(([key, label]) =>
      <button key={key} type="button" className="metric-card" onClick={() => onOpenTab(key === 'pendingReturns' ? 'returns' : 'orders')}>
        <span className="metric-label">{label}</span>
        <strong style={data.todos?.[key] > 0 ? { color: '#dc2626' } : undefined}>{data.todos?.[key] ?? '—'}</strong>
      </button>)}</div>
    <div className="dashboard-grid">
      <div className="card"><div className="section-title" style={{ marginTop: 0 }}>当月采购额 <span className="hint">分币种</span></div>
        {data.monthPurchase.length ? data.monthPurchase.map(r => <p key={r.currency}><strong>{money(r.amount, r.currency)}</strong> <span className="hint">{r.orders} 单</span></p>) : <p className="hint">本月暂无</p>}</div>
      <div className="card"><div className="section-title" style={{ marginTop: 0 }}>待付款汇总</div>
        {data.unpaid.length ? data.unpaid.map(r => <p key={r.currency}><strong style={{ color: '#dc2626' }}>{money(r.amount, r.currency)}</strong> <span className="hint">{r.orders} 单未结清</span></p>) : <p className="hint">无未结清</p>}</div>
    </div>
    <Fold title="经销商对账 / 复购" count={data.companies.length}>
      {data.companies.length ? <table className="table"><thead><tr><th>经销商</th><th>订单</th><th></th></tr></thead>
        <tbody>{data.companies.map(c => <tr key={c.id}><td>{c.name}</td><td>{c.orders}</td>
          <td><a className="btn small" href={`/api/dealer/statement/${c.id}.csv`}>对账单 CSV ↓</a>{' '}
            <button type="button" className="btn small" onClick={async () => { const r = await api.dealerReorderDraft(c.id); setDraft({ name: c.name, rows: r.data ?? r }); }}>复购草稿</button></td></tr>)}</tbody></table>
        : <p className="hint">暂无经销商企业。</p>}
      {draft && <p className="hint">复购草稿（{draft.name}，最近一单）：{draft.rows.length ? draft.rows.map(r => `${r.sku} ×${r.quantity}`).join('、') : '无历史单'}。确认后到「经销商订货」新建。</p>}
    </Fold>
  </div>;
}
