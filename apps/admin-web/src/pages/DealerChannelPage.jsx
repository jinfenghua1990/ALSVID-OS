import React, { useEffect, useState } from 'react';
import { portalRequest } from './PortalPage.jsx';
import DealerCompaniesAdmin from './DealerCompaniesAdmin.jsx';
import DealerOrdersAdmin from './DealerOrdersAdmin.jsx';
import DealerReturnsAdmin from './DealerReturnsAdmin.jsx';
import DealerExtras from './DealerExtras.jsx';
import '../cockpit.css';

const TABS = [['overview', '经销总览'], ['companies', '经销商管理与价格'], ['orders', '经销商订货'], ['returns', '退货处理']];

export default function DealerChannelPage({ user, active = true, section = 'companies' }) {
  const [tab, setTab] = useState(section);
  const [accounts, setAccounts] = useState([]);
  const [accountsError, setAccountsError] = useState('');
  const [accountsAttempt, setAccountsAttempt] = useState(0);
  useEffect(() => { setTab(section); }, [section]);
  useEffect(() => {
    if (user.role !== 'admin' || !active) return;
    let alive = true;
    setAccountsError('');
    portalRequest('/api/portal-management/accounts').then(rows => { if (alive) setAccounts(rows); }).catch(e => { if (alive) setAccountsError(e.message); });
    return () => { alive = false; };
  }, [user.role, active, accountsAttempt]);
  if (user.role !== 'admin') return <div className="card">仅管理员可管理经销商渠道。</div>;
  return <div className="ckpit">
    <div className="ck-toolbar">
      <div>
        <div style={{ fontFamily: 'var(--ck-display)', fontSize: 16, letterSpacing: '0.04em' }}>B2B 分销运营</div>
        <div className="ck-drawer__sub">DEALER CHANNEL · 订货 / 专属价 / 配货 / 发运 / 对账 / 退货</div>
      </div>
      <div className="ck-toolbar__spacer" />
      <a className="ck-btn is-sm" href="/dealer" target="_blank" rel="noreferrer">经销商入口 ↗</a>
    </div>
    <nav className="ck-seg" aria-label="渠道与经销分区">
      {TABS.map(([key, label]) => <button type="button" key={key} className={tab === key ? 'is-on' : ''} onClick={() => setTab(key)}>{label}</button>)}
    </nav>
    {accountsError && <p className="error-text" role="alert">经销商账号列表读取失败：{accountsError}（账号与企业关联暂不可用） <button type="button" className="btn small" onClick={() => setAccountsAttempt(v => v + 1)}>重试读取</button></p>}
    {tab === 'overview' && <div className="ck-scroll"><DealerExtras active={active} onOpenTab={setTab} /></div>}
    {tab === 'companies' && <div className="ck-scroll"><DealerCompaniesAdmin active={active} accounts={accounts} /></div>}
    {tab === 'orders' && <DealerOrdersAdmin active={active} user={user} />}
    {tab === 'returns' && <DealerReturnsAdmin active={active} />}
  </div>;
}