import React, { useCallback, useEffect, useState } from 'react';
import { api, adminFetch } from '../api.js';

const KIND = { manual: '说明书', faq: 'FAQ', download: '下载', diagnosis: '故障诊断' };
const MODELS = ['通用', 'A1', 'L1', 'A1 Ultra', 'L1 Pro'];

// 技术支持：手册/FAQ/下载一处维护，按车型检索；与售后工单联动
export default function TechSupportPage({ active = true, user, onOpen }) {
  const [entries, setEntries] = useState(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ model: '通用', kind: 'faq', title: '', url: '', body: '', locale: 'zh', status: 'published' });
  const load = useCallback(async () => {
    setError('');
    try { const r = await api.techSupport(); setEntries((r.data ?? r).entries); }
    catch (e) { setError(e.message || '读取失败'); }
  }, []);
  useEffect(() => { if (active) load(); }, [active, load]);
  if (!entries) return <div className={error ? 'error-text' : 'hint'}>{error ? <>{error} <button type="button" className="btn small" onClick={load}>重新加载</button></> : '加载技术支持…'}</div>;
  const shown = entries.filter(e => !q || `${e.model} ${e.title} ${e.body}`.toLowerCase().includes(q.toLowerCase()));
  const save = async ev => {
    ev.preventDefault();
    if (busy) return;
    setBusy(true);
    try { await api.techSupportSave(form); setForm({ ...form, title: '', url: '', body: '' }); await load(); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const remove = async id => {
    if (busy || !window.confirm('删除该条目？')) return;
    setBusy(true);
    try { await adminFetch(`/api/tech-support/entries/${encodeURIComponent(id)}`, { method: 'DELETE' }); await load(); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  return <div className="dashboard">
    <div className="page-title"><div><span className="hint">手册 / FAQ / 下载 / 诊断 · 一处维护</span></div>
      <button type="button" className="btn small" onClick={() => onOpen('service', 'serviceRequests')}>售后工单 →</button></div>
    {error && <p className="error-text" role="alert">{error}</p>}
    <div className="row mb12"><input type="search" placeholder="搜索车型 / 故障 / 手册" value={q} onChange={e => setQ(e.target.value)} aria-label="搜索技术支持" style={{ flex: 1 }} /></div>
    <div className="metric-grid">{MODELS.map(m => {
      const n = entries.filter(e => e.model === m && e.status === 'published').length;
      return <button key={m} type="button" className="metric-card" onClick={() => setQ(m === '通用' ? '' : m)}>
        <span className="metric-label">{m}</span><strong>{n}</strong><span className="hint">已发布条目</span></button>;
    })}</div>
    <div className="card mb16">
      {shown.length ? <table className="table"><thead><tr><th>车型</th><th>类型</th><th>标题</th><th>语言</th><th>状态</th><th></th></tr></thead>
        <tbody>{shown.map(e => <tr key={e.id}><td>{e.model}</td><td><span className="tag">{KIND[e.kind]}</span></td>
          <td>{e.url ? <a href={e.url} target="_blank" rel="noreferrer">{e.title}</a> : e.title}{e.body && <div className="hint">{e.body}</div>}</td>
          <td>{e.locale}</td><td>{e.status === 'published' ? '已发布' : '草稿'}</td>
          <td>{user?.role === 'admin' && <button type="button" className="btn small" disabled={busy} onClick={() => remove(e.id)}>删除</button>}</td></tr>)}</tbody></table>
        : <p className="hint">暂无条目。下方添加第一条手册/FAQ。</p>}
    </div>
    {user?.role === 'admin' && <form className="card" onSubmit={save}>
      <div className="section-title" style={{ marginTop: 0 }}>新增条目</div>
      <div className="form-grid">
        <label>车型<select value={form.model} onChange={e => setForm({ ...form, model: e.target.value })}>{MODELS.map(m => <option key={m}>{m}</option>)}</select></label>
        <label>类型<select value={form.kind} onChange={e => setForm({ ...form, kind: e.target.value })}>{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label>语言<select value={form.locale} onChange={e => setForm({ ...form, locale: e.target.value })}><option value="zh">中文</option><option value="de">Deutsch</option><option value="en">English</option></select></label>
        <label>标题<input required value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></label>
        <label>链接（手册/下载）<input value={form.url} onChange={e => setForm({ ...form, url: e.target.value })} placeholder="https://…" /></label>
        <label>内容（FAQ/诊断）<input value={form.body} onChange={e => setForm({ ...form, body: e.target.value })} /></label>
      </div>
      <button type="submit" className="btn primary small mt8" disabled={busy}>{busy ? '保存中…' : '保存发布'}</button>
    </form>}
  </div>;
}
