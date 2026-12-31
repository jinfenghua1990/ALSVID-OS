import React, { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { productFullName, productShortName } from '../product-name.js';
import { portalRequest } from './PortalPage.jsx';
import { readTodoCount, todoStatus } from './admin-load-state.js';
import { ChainCards, AnomalyList } from './UnifiedOrdersPage.jsx';

const localDateKey = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

export function WorkbenchPage({ onOpen, user, active = true }) {
  const [summary, setSummary] = useState(null);
  const [products, setProducts] = useState([]);
  const [summaryError, setSummaryError] = useState('');
  const [followups, setFollowups] = useState([]);
  const [followupError, setFollowupError] = useState('');
  const [todos, setTodos] = useState(null);
  const [todoError, setTodoError] = useState('');
  const [today, setToday] = useState(localDateKey);
  const [overview, setOverview] = useState(null);
  const [overviewError, setOverviewError] = useState('');
  const loadVersion = useRef(0);
  useEffect(() => {
    const refreshToday = () => setToday(current => {
      const next = localDateKey();
      return current === next ? current : next;
    });
    const timer = window.setInterval(refreshToday, 60_000);
    window.addEventListener('focus', refreshToday);
    document.addEventListener('visibilitychange', refreshToday);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refreshToday);
      document.removeEventListener('visibilitychange', refreshToday);
    };
  }, []);
  const load = () => {
    const version = ++loadVersion.current;
    setSummaryError('');
    Promise.all([api.summary(), api.products(undefined, { lite: true })]).then(([s, p]) => { if (version === loadVersion.current) { setSummary(s); setProducts(p); setSummaryError(''); } }).catch(e => { if (version === loadVersion.current) setSummaryError(e.message); });
    if (user?.role === 'admin') { setOverviewError(''); api.orderOverview().then(r => { if (version === loadVersion.current) { setOverview(r.data ?? r); setOverviewError(''); } }).catch(e => { if (version === loadVersion.current) setOverviewError(e.message || '订单总览读取失败'); }); }
    if (user?.role === 'admin') { setFollowupError(''); api.pendingCustomerFollowups().then(rows => { if (version === loadVersion.current) setFollowups(rows); }).catch(e => { if (version === loadVersion.current) setFollowupError(e.message); }); }
    if (user?.role === 'admin') {
      setTodoError('');
      setTodos(null);
      Promise.allSettled([
        portalRequest('/api/portal-management/vehicle-requests'),
        portalRequest('/api/portal-management/service-requests'),
        portalRequest('/api/portal-management/dealer-orders'),
        portalRequest('/api/portal-management/dealer-returns'),
      ]).then(([vehicles, services, orders, returns]) => {
        if (version !== loadVersion.current) return;
        const counts = {
          vehicles: readTodoCount(vehicles, ['pending']),
          services: readTodoCount(services, ['submitted']),
          orders: readTodoCount(orders, ['submitted', 'quoted', 'accepted', 'allocated']),
          returns: readTodoCount(returns, ['pending']),
        };
        setTodos(counts);
        const failed = [vehicles, services, orders, returns].find(result => result.status === 'rejected');
        setTodoError(Object.values(counts).includes(null) ? failed?.reason?.message || '部分待办未能读取' : '');
      });
    }
  };
  useEffect(() => {
    if (!active) return;
    load();
    return () => { loadVersion.current++; };
  }, [user?.role, active]);
  if (!summary) return <div className={summaryError ? 'error-text' : 'hint'}>{summaryError ? <>{summaryError} <button type="button" className="btn small" onClick={load}>重新加载</button></> : '加载工作台…'}</div>;
  const cards = [['vehicles', '整车产品', 'product', summary.vehicles], ['parts', '零配件', 'product', summary.parts], ['vins', 'VIN 车辆档案', 'service', summary.vins], ['repairsOpen', '待处理维修', 'service', summary.repairsOpen], ['fitments', '适配关系', 'service', summary.fitments], ['substitutes', '替代关系', 'service', summary.substitutes]];
  const overdue = followups.filter(item => item.followupOn < today).length;
  const dueToday = followups.filter(item => item.followupOn === today).length;
  const todoRows = [
    ['车辆授权待审核', todos?.vehicles ?? null, 'settings', 'vehicleRequests'],
    ['服务申请待受理', todos?.services ?? null, 'service', 'serviceRequests'],
    ['经销订单待处理', todos?.orders ?? null, 'customers', 'dealerOrders'],
    ['经销退货待审核', todos?.returns ?? null, 'customers', 'dealerReturns'],
  ];
  return <div className="dashboard">
    {summaryError && <p className="error-text" role="alert">工作台摘要刷新失败：{summaryError} <button type="button" className="btn small" onClick={load}>重新加载</button></p>}
    <div className="page-title"><div><span className="hint" /></div><span className="tag on">业务服务已连接</span></div>
    {user?.role === 'admin' && (overview
      ? <><ChainCards chains={overview.chains} onOpen={onOpen} /><AnomalyList anomalies={overview.anomalies} onOpen={onOpen} onAck={async key => { await api.ackAnomaly(key); load(); }} /></>
      : <div className="card mb16">{overviewError
        ? <p className="error-text" role="alert">订单总览读取失败：{overviewError} <button type="button" className="btn small" onClick={load}>重新加载</button></p>
        : <p className="hint" role="status">加载订单总览…</p>}</div>)}
    <div className="metric-grid">{cards.map(([key, label, domain, value]) => <button type="button" key={key} className="metric-card" onClick={() => onOpen(domain, key)}><span className="metric-label">{label}</span><strong>{value ?? '—'}</strong><span className="hint" /></button>)}</div>
    {user?.role === 'admin' && <div className="card mb16">
      <div className="section-title" style={{ marginTop: 0 }}>待办处理 <span className="hint">跨模块待处理事项汇总</span></div>
      {todoError && <p className="error-text" role="alert">待办读取失败：{todoError} <button type="button" className="btn small" onClick={load}>重新加载</button></p>}
      {!todos && !todoError && <p className="hint">加载待办…</p>}
      {todos && <table className="table"><thead><tr><th>待办</th><th>数量</th><th>状态</th><th></th></tr></thead><tbody>{todoRows.map(([label, count, targetDomain, key]) => <tr key={label}><td>{label}</td><td>{count ?? '—'}</td><td><span className={'tag ' + (count > 0 ? 'plan' : '')}>{todoStatus(count)}</span></td><td><button type="button" className="btn small" onClick={() => onOpen(targetDomain, key)}>去处理 →</button></td></tr>)}</tbody></table>}
    </div>}
    {user?.role === 'admin' && <div className="card mb16"><div className="section-title" style={{ marginTop: 0 }}>客户回访提醒 <span className="hint" /></div>{followupError ? <p className="error-text">{followupError} <button type="button" className="btn small" onClick={load}>重新加载</button></p> : followups.length ? <><table className="table"><thead><tr><th>计划日期</th><th>状态</th><th>客户</th><th>电话</th><th>车辆</th></tr></thead><tbody>{followups.slice(0, 5).map(item => <tr key={item.id}><td>{item.followupOn}</td><td>{item.followupOn < today ? '已逾期' : item.followupOn === today ? '今日回访' : '计划中'}</td><td>{item.customerName}</td><td>{item.phone || '—'}</td><td>{item.vin || '—'}</td></tr>)}</tbody></table><button type="button" className="btn mt8" onClick={() => onOpen('service', 'customerFollowups')}>打开客户跟进 →</button></> : <p className="hint">暂无待回访客户。</p>}</div>}
    <div className="dashboard-grid">
      <div className="card"><div className="section-title" style={{ marginTop: 0 }}>产品资产</div>{products.length ? <table className="table"><thead><tr><th>名称</th><th>类型</th><th>SKU</th><th>状态</th></tr></thead><tbody>{products.slice(0, 6).map(p => <tr key={p.id}><td><span className="link" title={productFullName(p)} onClick={() => onOpen('product', p.kind)}>{productShortName(p)}</span></td><td>{p.kind === 'vehicle' ? '整车' : '配件'}</td><td>{p.skuCount}</td><td><span className="tag on">{p.status}</span></td></tr>)}</tbody></table> : <p className="hint">暂无产品，先到产品研发新建整车或配件。</p>}</div>
      <div className="card"><div className="section-title" style={{ marginTop: 0 }}>业务范围</div><p className="hint" style={{ lineHeight: 1.8 }} /><div className="notice mt16">产品与服务摘要；其余见各业务模块。</div></div>
    </div>
  </div>;
}
