import React, { useEffect, useRef, useState } from 'react';

// 全 Admin 统一规则（用户 2027-01-01）：主任务优先。
// 设置/对接/低频功能不与主功能混排占屏——设置收小齿轮弹层，低频区块收折叠。

export function GearIcon() {
  return <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3.2" /><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 9 19.4a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.51 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9c.24.6.86 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1Z" /></svg>;
}

/** 小齿轮：点开右侧弹层放设置/对接状态，默认不占屏。warn=true 时齿轮带橙点（未配置）。 */
export function GearPanel({ label = '设置', warn = false, children }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = e => { if (e.key === 'Escape') setOpen(false); };
    const onDown = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onDown); };
  }, [open ]);
  return <span className="gear-wrap" ref={ref}>
    <button type="button" className={'gear-btn' + (warn ? ' is-warn' : '')} aria-label={label} title={label}
      aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(v => !v)}><GearIcon /></button>
    {open && <div className="gear-panel" role="dialog" aria-label={label}>
      <div className="gear-panel__head"><b>{label}</b>
        <button type="button" className="gear-panel__close" aria-label="关闭" onClick={() => setOpen(false)}>×</button></div>
      {children}
    </div>}
  </span>;
}

/** 低频区块折叠：标题一行，默认收起（defaultOpen 可开）。 */
export function Fold({ title, count, defaultOpen = false, children, className = '' }) {
  return <details className={'fold ' + className} open={defaultOpen || undefined}>
    <summary><span>{title}</span>{count != null && <em>{count}</em>}<i aria-hidden="true" /></summary>
    <div className="fold__body">{children}</div>
  </details>;
}

/** 设置行：左标签右状态点，少文字。 */
export function SettingRow({ label, ok, value }) {
  return <div className="setting-row"><span>{label}</span>
    {value != null ? <code>{value}</code>
      : <span className={'setting-dot' + (ok ? ' is-ok' : ' is-off')}>{ok ? '已配置' : '未配置'}</span>}</div>;
}

/** 表单抽屉：按钮打开右侧抽屉，内容常驻挂载（关闭不丢已填内容）。 */
export function DrawerForm({ label, title, children }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = e => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open ]);
  return <>
    <button type="button" className="btn small primary" aria-expanded={open} onClick={() => setOpen(true)}>{label}</button>
    <div className={'drawer-scrim' + (open ? ' is-open' : '')} aria-hidden={!open} onClick={() => setOpen(false)} />
    <aside className={'drawer-panel' + (open ? ' is-open' : '')} role="dialog" aria-modal="true" aria-label={title || label} aria-hidden={!open}>
      <div className="drawer-panel__head"><b>{title || label}</b>
        <button type="button" className="gear-panel__close" aria-label="关闭" onClick={() => setOpen(false)}>×</button></div>
      <div className="drawer-panel__body">{children}</div>
    </aside>
  </>;
}
