import React, { useState } from 'react';
import { api } from '../api.js';

const names = {
  blocks: '组件', blockOrder: '组件顺序', siteShell: '公共区域', catalogLayout: '商品列表布局',
  productLayout: '商品详情布局', modules: '模块设置', seo: 'SEO', props: '内容与样式',
  bindings: '业务绑定', sharedRef: '共享引用', visible: '是否显示', title: '标题', description: '描述',
  brand: '品牌文字', links: '导航链接', groups: '页脚分组', text: '正文', href: '链接地址',
};
const valueStyle = { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' };

function versionValue(value) {
  if (value === undefined) return '无此项';
  return typeof value === 'string' ? value || '空字符串' : JSON.stringify(value, null, 2);
}

export default function CmsVersionHistory({ pageId, versions, publishedVersion, onRestore, restoreDisabled }) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [comparison, setComparison] = useState(null);
  if (!versions.length) return <p className="hint">暂无发布记录</p>;

  const older = from || String(versions[1]?.version ?? '');
  const newer = to || String(versions[0].version);
  const busy = comparison?.busy === true;
  const compare = async () => {
    setComparison({ busy: true });
    try { setComparison({ result: await api.compareCmsVersions(pageId, older, newer) }); }
    catch (error) { setComparison({ error: error.message || '读取发布差异失败' }); }
  };

  return <>
    <ul>
      {versions.map(version => <li key={version.version}>
        <strong>v{version.version}</strong>{version.label ? ` · ${version.label}` : ''}{version.version === publishedVersion ? ' · 当前发布版本' : ''}
        <div className="hint">发布人 {version.createdBy || '—'} · 发布时间 <time dateTime={version.createdAt}>{version.createdAt ? new Date(version.createdAt).toLocaleString('zh-CN', { hour12: false }) : '—'}</time></div>
        {onRestore && <button type="button" className="btn small" disabled={restoreDisabled} onClick={() => onRestore(version.version)}>载入此版本为草稿</button>}
      </li>)}
    </ul>
    {versions.length > 1 && <div className="row">
      <label>起始版本 <select value={older} disabled={busy} onChange={event => { setFrom(event.target.value); setComparison(null); }}>
        {versions.map(version => <option value={version.version} key={version.version}>v{version.version}</option>)}
      </select></label>
      <label>目标版本 <select value={newer} disabled={busy} onChange={event => { setTo(event.target.value); setComparison(null); }}>
        {versions.map(version => <option value={version.version} key={version.version}>v{version.version}</option>)}
      </select></label>
      <button type="button" className="btn small" disabled={busy || older === newer} onClick={compare}>{busy ? '对比中…' : '对比发布版本'}</button>
    </div>}
    {comparison?.error && <p className="error-text" role="alert">{comparison.error}</p>}
    {comparison?.result && <section aria-label="发布版本差异">
      <h4>v{comparison.result.fromVersion} → v{comparison.result.toVersion}</h4>
      {comparison.result.changes.length === 0 && <p role="status">两个版本的快照内容一致。</p>}
      {comparison.result.changes.map(change => <details key={JSON.stringify(change.path)}>
        <summary>{change.moduleId ? `${change.moduleId} · ` : ''}{change.path.map(key => Object.hasOwn(names, key) ? names[key] : key).join(' / ')}</summary>
        <div>变更前<pre style={valueStyle}>{versionValue(change.before)}</pre></div>
        <div>变更后<pre style={valueStyle}>{versionValue(change.after)}</pre></div>
      </details>)}
    </section>}
  </>;
}
