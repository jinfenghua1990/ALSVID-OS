import React, { useCallback, useEffect, useState } from 'react';
import { Fold } from '../components/Secondary.jsx';
import { api } from '../api.js';
import { AnomalyList, money } from './UnifiedOrdersPage.jsx';

// 财务软提醒报表：异常标红、现金流/税务分币种、期间软锁（只提醒不硬拦）
export default function FinanceReports({ active = true, onOpen }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [period, setPeriod] = useState(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; });
  const load = useCallback(async () => {
    setError('');
    try { const r = await api.financeReports(); setData(r.data ?? r); }
    catch (e) { setError(e.message || '读取失败'); }
  }, []);
  useEffect(() => { if (active) load(); }, [active, load]);
  if (!data) return <div className={error ? 'error-text' : 'hint'}>{error ? <>{error} <button type="button" className="btn small" onClick={load}>重新加载</button></> : '加载财务报表…'}</div>;
  const locked = (data.lockedPeriods || []).map(p => p.period);
  const toggleLock = async () => {
    const isLocked = locked.includes(period);
    const reason = window.prompt(isLocked ? `解锁 ${period} 备注（可选）` : `标记 ${period} 已结账，备注（可选，只提醒不拦截登记）`);
    if (reason === null) return;
    try { await api.financePeriodLock(period, isLocked ? 'unlock' : 'lock', reason); load(); }
    catch (e) { setError(e.message); }
  };
  return <div>
    <AnomalyList anomalies={data.anomalies} onOpen={onOpen} />
    <div className="dashboard-grid">
      <div className="card"><div className="section-title" style={{ marginTop: 0 }}>月度现金流 <span className="hint">分币种</span></div>
        {data.cashflow?.length ? <table className="table"><thead><tr><th>月份</th><th>方向</th><th>金额</th><th>笔</th></tr></thead>
          <tbody>{data.cashflow.slice(0, 24).map((r, i) => <tr key={i}><td>{r.month}</td><td>{r.direction === 'INBOUND' ? '收款' : '付款'}</td><td>{money(r.amount, r.currency)}</td><td>{r.n}</td></tr>)}</tbody></table>
          : <p className="hint">{data.cashflow === null ? '现金流读取失败，请刷新重试。' : '暂无收付款。'}</p>}{data.cashflow?.length > 24 && <p className="hint">仅显示前 24 行（共 {data.cashflow.length} 行），全量见现金流 CSV。</p>}</div>
    </div>
    <div className="card" style={{ marginBottom: 16 }}>
      <div className="section-title" style={{ marginTop: 0 }}>税务单据汇总 <span className="hint">已入账 · 分月、分币种、贷项冲减</span></div>
      <p className="hint">供应商单据税额不代表可抵扣进项税；本表不判定免税资格、税务辖区或应纳税额，不作为正式VAT申报表。</p>
      {data.tax?.length ? (
        data.tax.every(r => ['salesNet','salesTax','salesDocs','purchaseNet','purchaseTax','purchaseDocs','otherNet','otherTax','otherDocs'].every(k => r[k] != null))
          ? <div style={{ overflowX: 'auto' }}><table className="table" style={{ whiteSpace: 'nowrap' }}><thead><tr><th>月份</th><th>币种</th><th>销售未税</th><th>销项单据税额</th><th>销售单据</th><th>采购未税</th><th>供应商单据税额</th><th>采购单据</th><th>待分类未税</th><th>待分类税额</th><th>待分类单据</th></tr></thead>
              <tbody>{data.tax.slice(0, 24).map(r => <tr key={r.month + ':' + r.currency}><td>{r.month}</td><td>{r.currency}</td><td>{money(r.salesNet, r.currency)}</td><td>{money(r.salesTax, r.currency)}</td><td>{r.salesDocs}</td><td>{money(r.purchaseNet, r.currency)}</td><td>{money(r.purchaseTax, r.currency)}</td><td>{r.purchaseDocs}</td><td>{money(r.otherNet, r.currency)}</td><td>{money(r.otherTax, r.currency)}</td><td>{r.otherDocs}</td></tr>)}</tbody></table></div>
          : <p className="error-text" role="alert">服务器尚未提供分类税务数据，请更新后端版本；不显示混合税额。</p>
      ) : <p className="hint">{data.tax === null ? '税务汇总读取失败，请刷新重试。' : '暂无已入账单据。'}</p>}
      {data.tax?.length > 24 && <p className="hint">仅显示前 24 行（共 {data.tax.length} 行）。</p>}
    </div>
    <div style={{ marginBottom: 16 }}><Fold title="期间软锁 / 导出">
    <div >
      <div className="section-title" style={{ marginTop: 0 }}>期间软锁
        <span className="hint">已锁：{locked.length ? locked.join('、') : '无'} · 只提醒标红，不硬拦</span></div>
      <div className="row">
        <input type="month" value={period} onChange={e => setPeriod(e.target.value)} aria-label="期间" />
        <button type="button" className="btn small" onClick={toggleLock}>{locked.includes(period) ? '解锁' : '软锁本期'}</button>
        <a className="btn small" href="/api/finance/reports/cashflow.csv">现金流 CSV ↓</a>
        <button type="button" className="btn small" onClick={load}>刷新</button>
      </div>
      {error && <p className="error-text" role="alert">{error}</p>}
    </div>
    </Fold></div>
    {!!data.overdue?.length && <div style={{ marginBottom: 12 }}><Fold title="逾期未结"><div className="section-title" style={{ marginTop: 0 }}>逾期未结{data.overdue.length>=50&&<span className="hint"> 仅显示最早 50 条，共 {data.anomalies?.find(a=>a.key==='fin-overdue')?.count??'50+'} 条</span>}</div>
      <table className="table"><thead><tr><th>单号</th><th>合作方</th><th>方向</th><th>未结</th><th>逾期天</th></tr></thead>
      <tbody>{data.overdue.map(r => <tr key={r.id}><td className="mono">{r.obligation_number}</td><td>{r.partner}</td><td>{r.direction === 'AR' ? '应收' : '应付'}</td>
        <td style={{ color: '#dc2626', fontWeight: 600 }}>{money(r.amount, r.currency)}</td><td style={{ color: '#dc2626' }}>{r.overdueDays}</td></tr>)}</tbody></table></Fold></div>}
    {!!data.staleDrafts?.length && <div style={{ marginBottom: 12 }}><Fold title="草稿超 7 天未核验"><div className="section-title" style={{ marginTop: 0 }}>草稿超 7 天未核验{data.staleDrafts.length>=50&&<span className="hint"> 仅显示最早 50 条</span>}</div>
      <table className="table"><thead><tr><th>单号</th><th>金额</th><th>创建</th></tr></thead>
      <tbody>{data.staleDrafts.map(r => <tr key={r.id}><td className="mono">{r.document_number}</td><td>{money(r.amount, r.currency)}</td><td>{String(r.createdAt || '').slice(0, 10)}</td></tr>)}</tbody></table></Fold></div>}
    {!!data.duplicates?.length && <div style={{ marginBottom: 12 }}><Fold title="外部流水号重复"><div className="section-title" style={{ marginTop: 0 }}>外部流水号重复{data.duplicates.length>=50&&<span className="hint"> 仅显示前 50 组</span>}</div>
      <table className="table"><thead><tr><th>流水号</th><th>金额</th><th>次数</th></tr></thead>
      <tbody>{data.duplicates.map((r, i) => <tr key={i}><td className="mono">{r.ref}</td><td style={{ color: '#dc2626', fontWeight: 600 }}>{money(r.amount, r.currency)}</td><td>{r.n}</td></tr>)}</tbody></table></Fold></div>}
    {!!data.solo?.length && <div style={{ marginBottom: 12 }}><Fold title="一人全程经办（提醒）"><div className="section-title" style={{ marginTop: 0 }}>一人全程经办（提醒）{data.solo.length>=20&&<span className="hint"> 仅显示最近 20 条</span>}</div>
      <table className="table"><thead><tr><th>单号</th><th>金额</th></tr></thead>
      <tbody>{data.solo.map(r => <tr key={r.id}><td className="mono">{r.document_number}</td><td>{money(r.amount, r.currency)}</td></tr>)}</tbody></table></Fold></div>}
    {!!data.balances?.length && <div style={{ marginBottom: 12 }}><Fold title="合作方未结汇总"><div className="section-title" style={{ marginTop: 0 }}>合作方未结汇总</div>
      <table className="table"><thead><tr><th>方向</th><th>未结</th><th>合作方数</th></tr></thead>
      <tbody>{data.balances.map((r, i) => <tr key={i}><td>{r.direction === 'AR' ? '应收' : '应付'}</td><td>{money(r.outstanding, r.currency)}</td><td>{r.partners}</td></tr>)}</tbody></table></Fold></div>}
    {!!data.unallocated?.length && <div style={{ marginBottom: 12 }}><Fold title="未分配收付款"><div className="section-title" style={{ marginTop: 0 }}>未分配收付款{data.unallocated.length>=50&&<span className="hint"> 仅显示最早 50 条，共 {data.anomalies?.find(a=>a.key==='fin-unallocated')?.count??'50+'} 条</span>}</div>
      <table className="table"><thead><tr><th>编号</th><th>日期</th><th>合作方</th><th>未分配</th></tr></thead>
      <tbody>{data.unallocated.map(r => <tr key={r.id}><td className="mono">{r.payment_number}</td><td>{r.valueDate}</td><td>{r.partner || '—'}</td><td>{money(r.amount, r.currency)}</td></tr>)}</tbody></table></Fold></div>}
  </div>;
}
