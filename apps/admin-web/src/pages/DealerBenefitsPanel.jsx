import React, { useEffect, useState } from 'react';
import { uuidv7 } from '../uuidv7.js';

const kinds = { rebate: '采购返利', demo: '样车补贴', exhibition: '展会补贴', marketing: '营销补贴' };
const statuses = { pending: '待审核', approved: '已批准', rejected: '未通过', void: '已冲销' };
const money = value => `EUR ${Number(value || 0).toFixed(2)}`;

async function request(path, method = 'GET', body) {
  const response = await fetch(path, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  const result = await response.json();
  if (!response.ok) throw Error(result.error || '权益操作失败');
  return result.data ?? result;
}

export default function DealerBenefitsPanel({ orders = [] }) {
  const [data, setData] = useState(null);
  const [form, setForm] = useState({ kind: 'rebate', policyId: '', orderId: '', amount: '', note: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => setData(await request('/api/portal/dealer/center/benefits'));
  useEffect(() => { load().catch(e => setError(e.message)); }, []);

  const submit = async event => {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError('');
    const payload = { ...form, id: uuidv7() };
    if (form.kind !== 'rebate') { delete payload.policyId; delete payload.orderId; }
    else delete payload.amount;
    try {
      await request('/api/portal/dealer/center/benefits/awards', 'POST', payload);
      setForm({ kind: 'rebate', policyId: '', orderId: '', amount: '', note: '' });
      await load();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  const eligibleOrders = orders.filter(order => order.status === 'delivered' && order.currency === 'EUR'
    && !data?.awards.some(award => award.orderId === order.id && ['pending', 'approved'].includes(award.status)));

  return <section className="card" style={{ marginBottom: 20 }}>
    <h2 id="portal-dealer-benefits">返利与经销商权益</h2>
    <p className="hint">返利按已签收 EUR 订单核算并由 ALSVID 审核；权益余额目前仅供查看，不能抵扣采购款。</p>
    {error && <p role="alert" className="error-text">{error}</p>}
    {!data ? <p>正在读取权益…</p> : <>
      <p>待审核 {money(data.summary.pending)} · 已批准余额 {money(data.summary.balance)}{data.summary.frozen ? ' · 有返利需要重新核对' : ''}</p>
      <h3>适用政策</h3>
      {data.policies.length ? <ul>{data.policies.map(policy => <li key={policy.id}>{policy.title} · {(policy.rateBps / 100).toFixed(2)}% · {policy.startsOn} 至 {policy.endsOn}</li>)}</ul> : <p>暂无启用的返利政策。</p>}
      <h3>提交权益申请</h3>
      <form onSubmit={submit}>
        <fieldset disabled={busy} style={{ border: 0, padding: 0 }}>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <label>类型 <select value={form.kind} onChange={event => setForm({ ...form, kind: event.target.value, policyId: '', orderId: '' })}>{Object.entries(kinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
            {form.kind === 'rebate' ? <>
              <label>返利政策 <select required value={form.policyId} onChange={event => setForm({ ...form, policyId: event.target.value })}><option value="">选择启用政策</option>{data.policies.filter(policy => policy.enabled).map(policy => <option key={policy.id} value={policy.id}>{policy.title} · {(policy.rateBps / 100).toFixed(2)}%</option>)}</select></label>
              <label>已签收 EUR 订单 <select required value={form.orderId} onChange={event => setForm({ ...form, orderId: event.target.value })}><option value="">选择订单</option>{eligibleOrders.map(order => <option key={order.id} value={order.id}>{order.id} · {new Date(order.receivedAt).toLocaleDateString()}</option>)}</select></label>
            </> : <label>申请金额 EUR <input required type="number" min="0.01" step="0.01" max="999999999999.99" value={form.amount} onChange={event => setForm({ ...form, amount: event.target.value })} /></label>}
            <label>说明 <input required maxLength="2000" value={form.note} onChange={event => setForm({ ...form, note: event.target.value })} /></label>
            <button className="btn primary" disabled={busy || (form.kind === 'rebate' && (!form.policyId || !form.orderId))}>{busy ? '提交中…' : '提交待审核申请'}</button>
          </div>
        </fieldset>
      </form>
      <h3>申请记录</h3>
      {!data.awards.length ? <p>暂无权益申请。</p> : <table className="table"><thead><tr><th>类型</th><th>金额</th><th>状态</th><th>说明</th><th>审核备注</th></tr></thead><tbody>{data.awards.map(award => <tr key={award.id}><td>{kinds[award.kind] || award.kind}</td><td>{money(award.amount)}</td><td>{statuses[award.status] || award.status}</td><td>{award.note}</td><td>{award.reviewNote || '—'}</td></tr>)}</tbody></table>}
      <h3>权益流水</h3>
      {!data.ledger.length ? <p>暂无权益流水。</p> : <table className="table"><thead><tr><th>日期</th><th>类型</th><th>金额</th><th>说明</th></tr></thead><tbody>{data.ledger.map(row => <tr key={row.id}><td>{new Date(row.createdAt).toLocaleDateString()}</td><td>{row.kind === 'credit' ? '入账' : '冲销'}</td><td>{money(row.amount)}</td><td>{row.note}</td></tr>)}</tbody></table>}
    </>}
  </section>;
}
