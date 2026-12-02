import React, { useState } from 'react';
import { api } from '../api.js';

export default function CmsPublicationNotice({ publication, onRefresh }) {
  const [retry, setRetry] = useState(null);
  if (!publication) return null;

  const attempt = retry?.publication === publication ? retry : null;
  const result = attempt?.result || publication.cache;
  const busy = attempt?.busy === true;
  const refresh = async () => {
    if (busy || result?.ok) return;
    const pending = { publication, busy: true, result };
    setRetry(pending);
    let next;
    try { next = await api.refreshCmsStorefront(); }
    catch (error) { next = { ok: false, reason: error.message }; }
    setRetry(current => current === pending ? { publication, busy: false, result: next } : current);
    if (next?.ok) onRefresh?.();
  };

  const detail = result?.ok ? '前台缓存已刷新。' : result?.reason ? `前台缓存刷新未确认（${result.reason}）。` : '前台缓存刷新未确认。';
  return <div className="row">
    <span role="status">{publication.message} {detail}</span>
    {!result?.ok && <button className="btn small" type="button" disabled={busy} onClick={refresh}>{busy ? '正在刷新缓存…' : '重试刷新前台缓存'}</button>}
  </div>;
}
