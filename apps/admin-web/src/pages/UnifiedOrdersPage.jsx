import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { daySlice } from '../format.js';

export const CHAIN_META = [
  ['storefront', '商城询价 B2C', '询价小计', ['mall', 'orders']],
  ['dealer', '经销商订货', '已报价金额', ['b2b', 'dealerOrders']],
  ['sales', 'B2B 销售订单', '销售金额', ['b2b-channels', 'sales']],
];
const BUCKET_LABEL = [['pending', '待处理'], ['fulfilling', '履约中'], ['done', '已完成'], ['closed', '已关闭']];
export const money = (amount, currency) => `${currency || ''} ${Number(amount || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const day = daySlice('—');
const STATUS_CN = { submitted: '待报价', quoted: '待确认', accepted: '待配货', allocated: '待收款', partially_paid: '部分收款', paid: '待发货', partially_shipped: '部分发货', shipped: '已发货', delivered: '已签收', declined: '已拒绝', rejected: '已驳回', cancelled: '已取消', WAIT_WAREHOUSE_PICK: '待拣货', WAIT_PRODUCTION: '待生产', IN_PRODUCTION: '生产中', READY_TO_SHIP: '待出运', IN_TRANSIT: '在途', DELIVERED: '已交付', COMPLETED: '已完成', CANCELLED: '已取消' };

export function ChainCards({ chains, onOpen }) {
  return <div className="metric-grid">{CHAIN_META.map(([key, label, amountLabel, target]) => {
    const chain = chains?.[key];
    return <div key={key} className="metric-card" style={{ textAlign: 'left' }}>
      <span className="metric-label">{label}</span>
      {chain?.unknown || !chain ? <><strong>—</strong><span className="hint">读取失败</span></> : <>
        <strong>{chain.buckets.pending}<span className="hint"> 待处理 · 共 {chain.total} 单</span></strong>
        <span className="hint">{BUCKET_LABEL.map(([bucket, text]) => `${text} ${chain.buckets[bucket] ?? 0}`).join(' · ')}</span>
        <span className="hint">{amountLabel}：{chain.amounts.length ? chain.amounts.map(a => money(a.amount, a.currency)).join(' / ') : '—'}</span>
      </>}
      <button type="button" className="btn small mt8" onClick={() => onOpen(target[0], target[1])}>去处理 →</button>
    </div>;
  })}</div>;
}

export function AnomalyList({ anomalies, onOpen, onAck }) {
  if (!anomalies?.length) return <div className="card mb16"><div className="section-title" style={{ marginTop: 0 }}>AI 辅助审核<span aria-hidden="true"> · </span><span className="tag on">无异常</span></div></div>;
  return <div className="card mb16"><div className="section-title" style={{ marginTop: 0 }}>AI 辅助审核<span aria-hidden="true"> · </span>
    <span className="hint">只提醒标红，你拍板 · 不锁单</span></div>
    <table className="table"><thead><tr><th>风险</th><th>异常</th><th>数量</th><th></th></tr></thead>
    <tbody>{anomalies.map(a => <tr key={a.key}>
      <td><span className="tag" style={a.level === 'red' ? { background: '#dc2626', color: '#fff' } : { background: '#f59e0b', color: '#fff' }}>{a.level === 'red' ? '高' : '中'}</span></td>
      <td style={a.level === 'red' ? { color: '#dc2626', fontWeight: 600 } : undefined}>{a.title}</td>
      <td>{a.count ?? '—'}</td>
      <td><button type="button" className="btn small" onClick={() => onOpen(a.target[0], a.target[1])}>去处理 →</button>
      {onAck && <button type="button" className="btn small" onClick={() => onAck(a.key)}>已知悉</button>}</td>
    </tr>)}</tbody></table></div>;
}

export default function UnifiedOrdersPage({ active = true, onOpen }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const sequence = useRef(0);
  const load = useCallback(async () => {
    const n = ++sequence.current;
    setError('');
    try {
      const result = await api.orderOverview();
      if (n === sequence.current) setData(result.data ?? result);
    } catch (e) { if (n === sequence.current) setError(e.message || '读取失败'); }
  }, []);
  useEffect(() => { if (active) load(); }, [active, load]);
  if (!data) return <div className={error ? 'error-text' : 'hint'}>{error ? <>{error} <button type="button" className="btn small" onClick={load}>重新加载</button></> : '加载统一订单台…'}</div>;
  return <div className="dashboard">
    <div className="page-title"><div><span className="hint">三链只读聚合 · 金额按链按币种分列，不跨链相加 · 处理回各链原页</span></div>
      <button type="button" className="btn small" onClick={load}>刷新</button></div>
    <ChainCards chains={data.chains} onOpen={onOpen} />
    <AnomalyList anomalies={data.anomalies} onOpen={onOpen} onAck={async key => { await api.ackAnomaly(key); load(); }} />
    {CHAIN_META.map(([key, label]) => {
      const chain = data.chains?.[key];
      return <div key={key} className="card mb16">
        <div className="section-title" style={{ marginTop: 0 }}>{label}
          {chain?.statuses?.length ? <><span aria-hidden="true"> · </span><span className="hint">{chain.statuses.map(s => `${s.label} ${s.count}`).join(' · ')}</span></> : null}</div>
        {chain?.unknown ? <p className="error-text">该链读取失败，未显示假数据。</p>
          : chain?.recent?.length ? <table className="table"><thead><tr><th>单号</th><th>客户</th><th>状态</th><th>金额</th><th>日期</th></tr></thead>
            <tbody>{chain.recent.map(order => <tr key={order.id}>
              <td className="mono">{order.number || String(order.id).slice(0, 8)}</td>
              <td>{order.customer || '—'}</td>
              <td><span className="tag">{STATUS_CN[order.status] || order.status}</span></td>
              <td>{money(order.amount, order.currency)}</td>
              <td>{day(order.createdAt)}</td>
            </tr>)}</tbody></table>
          : <p className="hint">暂无订单。</p>}
      </div>;
    })}
  </div>;
}
