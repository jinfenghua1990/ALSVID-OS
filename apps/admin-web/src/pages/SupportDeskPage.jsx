import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';

const STATUS = { open: '待回复', pending: '跟进中', closed: '已关闭' };
const SOURCE = { visitor: '独立站访客', manual: '手工登记', feishu: '飞书' };

// 客服台：访客咨询 → 飞书推送 → 飞书/站内回复 → 回传客户。AI 只出草稿，价格人工填。
export default function SupportDeskPage({ active = true, onOpen }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setError('');
    try { const r = await api.supportDesk(); const d = r.data ?? r; setData(d); setSelected(prev => d.conversations.find(c => c.id === prev?.id) || d.conversations[0] || null); }
    catch (e) { setError(e.message || '读取失败'); }
  }, []);
  useEffect(() => { if (active) load(); }, [active, load]);
  if (!data) return <div className={error ? 'error-text' : 'hint'}>{error ? <>{error} <button type="button" className="btn small" onClick={load}>重新加载</button></> : '加载客服台…'}</div>;
  const f = data.feishu;
  const openCount = data.conversations.filter(c => c.status === 'open').length;
  const act = async fn => { if (busy) return; setBusy(true); try { setNotice(''); await fn(); await load(); } catch (e) { setError(e.message); } finally { setBusy(false); } };
  return <div className="dashboard">
    <div className="page-title"><div><span className="hint">访客咨询 → 飞书推送 → 你在飞书回复报价 → 系统回传客户</span></div>
      <span className={'tag' + (openCount ? ' plan' : ' on')}>待回复 {openCount}</span></div>
    {error && <p className="error-text" role="alert">{error}</p>}
    {notice && <p className="hint" role="status">{notice}</p>}
    <div className="card mb16">
      <div className="section-title" style={{ marginTop: 0 }}>飞书对接
        <span className="hint">凭据走服务器环境变量，不在页面填写</span></div>
      <table className="table"><tbody>
        <tr><td>群机器人推送 FEISHU_WEBHOOK_URL</td><td><span className={'tag' + (f.webhook ? ' on' : ' plan')}>{f.webhook ? '已配置' : '未配置'}</span></td></tr>
        <tr><td>事件回调校验 FEISHU_VERIFICATION_TOKEN</td><td><span className={'tag' + (f.verificationToken ? ' on' : ' plan')}>{f.verificationToken ? '已配置' : '未配置'}</span></td></tr>
        <tr><td>应用凭据 FEISHU_APP_ID/SECRET</td><td><span className={'tag' + (f.app ? ' on' : ' plan')}>{f.app ? '已配置' : '未配置'}</span></td></tr>
        <tr><td>回调地址（填飞书开放平台）</td><td className="mono">https://www.alsvidbike.com{f.callbackPath}</td></tr>
        <tr><td>访客咨询入口（独立站）</td><td className="mono">POST {f.visitorPath}</td></tr>
      </tbody></table>
      <div className="row mt8">
        <button type="button" className="btn small" disabled={busy || !f.webhook} onClick={() => act(async () => { await api.feishuTest(); setNotice('飞书测试推送已发送'); })}>发送飞书测试</button>
        <button type="button" className="btn small" onClick={load}>刷新</button>
      </div>
      {!f.webhook && <p className="hint">未配置时咨询只进客服台，不推飞书。配置后新咨询自动推送，飞书回复带 [#会话短号] 回写。</p>}
    </div>
    <div className="dashboard-grid">
      <div className="card"><div className="section-title" style={{ marginTop: 0 }}>会话</div>
        {data.conversations.length ? <table className="table"><thead><tr><th>短号</th><th>来源</th><th>客户</th><th>状态</th></tr></thead>
          <tbody>{data.conversations.map(c => <tr key={c.id} onClick={() => setSelected(c)} style={{ cursor: 'pointer' }}>
            <td className="mono">#{c.shortId}</td><td>{SOURCE[c.source] || c.source}</td><td>{c.name || c.contact || '访客'}</td>
            <td><span className={'tag' + (c.status === 'open' ? ' plan' : c.status === 'closed' ? '' : ' on')}>{STATUS[c.status]}</span></td></tr>)}</tbody></table>
          : <p className="hint">暂无咨询。独立站访客提交后出现在这里并推飞书。</p>}
        {!!data.serviceRequests?.length && <><div className="section-title">门户服务申请（工单联动）</div>
          <table className="table"><tbody>{data.serviceRequests.slice(0, 8).map(s => <tr key={s.id}><td className="mono">{s.vin}</td><td>{String(s.description).slice(0, 40)}</td><td>{s.status}</td></tr>)}</tbody></table>
          <button type="button" className="btn small mt8" onClick={() => onOpen('service', 'serviceRequests')}>去售后处理 →</button></>}
      </div>
      <div className="card"><div className="section-title" style={{ marginTop: 0 }}>{selected ? `#${selected.shortId} ${selected.subject || ''}` : '会话详情'}</div>
        {selected ? <>
          <p className="hint">{selected.name} {selected.contact}</p>
          {selected.messages.map((m, i) => <p key={i} style={{ textAlign: m.from === 'agent' ? 'right' : 'left' }}>
            <span className="tag">{m.from === 'agent' ? '客服' : '客户'}</span> {m.text}</p>)}
          <textarea rows={3} value={replyText} onChange={e => setReplyText(e.target.value)} placeholder="回复内容（价格人工填实）" style={{ width: '100%' }} aria-label="回复内容" />
          <div className="row mt8">
            <button type="button" className="btn small" disabled={busy} onClick={() => act(async () => { const r = await api.supportDraft(selected.id); setReplyText((r.data ?? r).draft); setNotice((r.data ?? r).note); })}>AI 草稿</button>
            <button type="button" className="btn small primary" disabled={busy || !replyText.trim()} onClick={() => act(async () => { await api.supportReply(selected.id, { text: replyText }); setReplyText(''); })}>发送回复</button>
            <button type="button" className="btn small" disabled={busy} onClick={() => act(() => api.supportStatus(selected.id, { status: selected.status === 'closed' ? 'open' : 'closed' }))}>{selected.status === 'closed' ? '重开' : '关闭'}</button>
          </div>
        </> : <p className="hint">选择左侧会话。</p>}
      </div>
    </div>
  </div>;
}
