import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { GearPanel, Fold, SettingRow } from '../components/Secondary.jsx';

const STATUS = { open: '待回复', pending: '跟进中', closed: '已关闭' };
const SOURCE = { visitor: '访客', manual: '手工', feishu: '飞书' };
const SERVICE_STATUS = { submitted: '待受理', accepted: '已受理', rejected: '未受理', pending: '待审核', approved: '已批准' };
const FILTERS = [['all', '全部'], ['open', '待回复'], ['pending', '跟进中'], ['closed', '已关闭']];

const fmtTime = v => {
  if (!v) return '';
  const d = new Date(v); if (Number.isNaN(d.getTime())) return '';
  const today = new Date(); const sameDay = d.toDateString() === today.toDateString();
  return sameDay
    ? d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
    : d.toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' });
};

// 客服台：留言板为主（左会话、右对话），飞书设置收小齿轮。
export default function SupportDeskPage({ active = true, onOpen }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [filter, setFilter] = useState('all');
  // 回复草稿按会话隔离：切换会话绝不把给 A 的报价带到 B（价格串话）
  const [replyDrafts, setReplyDrafts] = useState({});
  const replyText = replyDrafts[selectedId] || '';
  const setReplyText = text => setReplyDrafts(d => ({ ...d, [selectedId]: typeof text === 'function' ? text(d[selectedId] || '') : text }));
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setError('');
    try {
      const r = await api.supportDesk(); const d = r.data ?? r; setData(d);
      setSelectedId(prev => (d.conversations.some(c => c.id === prev) ? prev : d.conversations[0]?.id ?? null));
    } catch (e) { setError(e.message || '读取失败'); }
  }, []);
  useEffect(() => { if (active) load(); }, [active, load]);

  const conversations = data?.conversations ?? [];
  const counts = useMemo(() => ({
    all: conversations.length,
    open: conversations.filter(c => c.status === 'open').length,
    pending: conversations.filter(c => c.status === 'pending').length,
    closed: conversations.filter(c => c.status === 'closed').length,
  }), [conversations]);
  const visible = filter === 'all' ? conversations : conversations.filter(c => c.status === filter);
  const selected = conversations.find(c => c.id === selectedId) || null;

  if (!data) return <div className={error ? 'error-text' : 'hint'}>{error
    ? <>{error} <button type="button" className="btn small" onClick={load}>重新加载</button></>
    : '加载…'}</div>;

  const f = data.feishu;
  const feishuWarn = !(f.webhook && f.verificationToken && f.app);
  const act = async fn => {
    if (busy) return; setBusy(true);
    try { setNotice(''); setError(''); await fn(); await load(); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  return <div className="dashboard">
    <div className="support-bar">
      <span className="support-bar__open">{counts.open}</span><span className="support-bar__label">待回复</span>
      {FILTERS.map(([key, label]) => <button key={key} type="button"
        className={'support-chip' + (filter === key ? ' is-active' : '')}
        aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}<b>{counts[key]}</b></button>)}
      <span className="support-bar__spacer" />
      <button type="button" className="btn small" onClick={load} disabled={busy}>刷新</button>
      <GearPanel label="飞书设置" warn={feishuWarn}>
        <SettingRow label="群机器人推送" ok={f.webhook} />
        <SettingRow label="事件回调校验" ok={f.verificationToken} />
        <SettingRow label="应用凭据" ok={f.app} />
        <SettingRow label="回调地址" value={`https://admin.alsvidbike.com${f.callbackPath}`} />
        <SettingRow label="访客入口" value={`POST ${f.visitorPath}`} />
        <div className="row mt8">
          <button type="button" className="btn small" disabled={busy || !f.webhook}
            onClick={() => act(async () => { await api.feishuTest(); setNotice('飞书测试已发送'); })}>发送测试</button>
        </div>
      </GearPanel>
    </div>
    {error && <p className="error-text" role="alert">{error}</p>}
    {notice && <p className="hint" role="status">{notice}</p>}

    <div className="support-board">
      <div className="card support-list" role="listbox" aria-label="会话列表">
        {visible.length ? visible.map(c => {
          const last = c.messages[c.messages.length - 1];
          const name = c.name || c.contact || '访客';
          return <button key={c.id} type="button" role="option" aria-selected={c.id === selectedId}
            className={'support-item' + (c.id === selectedId ? ' is-active' : '')}
            onClick={() => setSelectedId(c.id)}>
            <span className="support-avatar" aria-hidden="true">{String(name).trim().slice(0, 1).toUpperCase()}</span>
            <span className="support-item__main">
              <span className="support-item__top">
                <span className="support-item__name">{name}</span>
                <span className="tag">{SOURCE[c.source] || c.source}</span>
                <span className="support-item__time">{fmtTime(c.updatedAt)}</span>
              </span>
              <span className="support-item__preview">{c.subject || last?.text || ''}</span>
            </span>
            <span className={'support-dot is-' + c.status} title={STATUS[c.status]} aria-label={STATUS[c.status]} />
          </button>;
        }) : <div className="support-empty">暂无{filter === 'all' ? '' : STATUS[filter]}咨询</div>}
      </div>

      <div className="card support-chat">
        {selected ? <>
          <div className="support-chat__head">
            <span className="support-avatar" aria-hidden="true">{String(selected.name || selected.contact || '访').trim().slice(0, 1).toUpperCase()}</span>
            <div><b>{selected.name || selected.contact || '访客'}</b>{' '}
              <span>#{selected.shortId}{selected.subject ? ` · ${selected.subject}` : ''}</span></div>
            <span className={'tag' + (selected.status === 'open' ? ' plan' : selected.status === 'closed' ? '' : ' on')} style={{ marginLeft: 'auto' }}>{STATUS[selected.status]}</span>
          </div>
          <div className="support-chat__msgs">
            {selected.messages.map((m, i) => <div key={i}
              className={'support-bubble ' + (m.from === 'agent' ? 'is-agent' : 'is-customer')}>
              {m.text}{m.at && <small>{fmtTime(m.at)}</small>}</div>)}
          </div>
          <div className="support-reply">
            <textarea rows={3} value={replyText} onChange={e => setReplyText(e.target.value)}
              placeholder="回复…（价格人工填）" aria-label="回复内容" />
            <div className="support-reply__row">
              <button type="button" className="btn small" disabled={busy}
                onClick={() => { if (replyText.trim() && !window.confirm('AI 草稿会覆盖当前已输入的回复，继续吗？')) return; act(async () => { const r = await api.supportDraft(selected.id); const d = r.data ?? r; setReplyText(d.draft); setNotice(d.note); }); }}>AI 草稿</button>
              <button type="button" className="btn small" disabled={busy}
                onClick={() => act(() => api.supportStatus(selected.id, { status: selected.status === 'closed' ? 'open' : 'closed' }))}>
                {selected.status === 'closed' ? '重开' : '关闭'}</button>
              <span className="spacer" />
              <button type="button" className="btn small primary" disabled={busy || !replyText.trim()}
                onClick={() => act(async () => { await api.supportReply(selected.id, { text: replyText }); setReplyText(''); })}>发送</button>
            </div>
          </div>
        </> : <div className="support-empty">暂无咨询</div>}
      </div>
    </div>

    {!!data.serviceRequests?.length && <div style={{ marginTop: 14 }}>
      <Fold title="门户服务申请" count={data.serviceRequests.length}>
        <table className="table"><tbody>{data.serviceRequests.slice(0, 8).map(s =>
          <tr key={s.id}><td className="mono">{s.vin}</td><td>{String(s.description).slice(0, 40)}</td><td>{SERVICE_STATUS[s.status] || s.status}</td></tr>)}</tbody></table>
        <button type="button" className="btn small mt8" onClick={() => onOpen?.('service', 'serviceRequests')}>去售后处理 →</button>
      </Fold>
    </div>}
  </div>;
}
