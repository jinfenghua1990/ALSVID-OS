import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import UnifiedProductModuleEditor from './UnifiedProductModuleEditor.jsx';
import { DESIGN_LOCALES, PRODUCT_WORKSPACE_GROUPS, PRODUCT_MANAGED_REFERENCE, PRODUCT_TEMPLATE_REFERENCE, designDisplayCode } from './design-module-registry.js';
import './unified-design.css';

export default function ProductModuleWorkspace({ active = true, user, initialProductId = '', initialLocale = 'zh', onDirtyChange, onBack, onOpenListing }) {
  const [locale, setLocale] = useState(initialLocale);
  const [products, setProducts] = useState([]);
  const [selectedSlug, setSelectedSlug] = useState('');
  const [editing, setEditing] = useState('');
  const [dirty, setDirty] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const current = products.find(item => item.slug === selectedSlug);
  const reportEditorDirty = useCallback((_key, value) => setDirty(Boolean(value)), []);

  useEffect(() => {
    if (!active || user?.role !== 'admin') return;
    let currentRequest = true;
    setLoading(true);
    setError('');
    (async () => {
      const all = [];
      let page = 1, result;
      do {
        result = await api.catalogProducts(locale, page++);
        all.push(...(result.items || []));
      } while (result.hasMore && currentRequest && page <= 50);
      if (currentRequest) setProducts(all.filter(item => item.kind === 'vehicle' && item.slug && item.productId));
    })().catch(e => { if (currentRequest) setError(e.message || '读取车型失败'); })
      .finally(() => { if (currentRequest) setLoading(false); });
    return () => { currentRequest = false; };
  }, [active, locale, user?.role, attempt]); // opening an editor must not discard the selected product list

  useEffect(() => { onDirtyChange?.(dirty); return () => onDirtyChange?.(false); }, [dirty, onDirtyChange]);
  useEffect(() => {
    if (editing || dirty || !initialProductId || !products.length) return;
    const matches = products.filter(item => String(item.productId) === String(initialProductId));
    if (matches.length === 1) setSelectedSlug(matches[0].slug);
  }, [initialProductId, products]);

  if (user?.role !== 'admin') return <p>仅管理员可管理商品装修。</p>;

  const leave = callback => {
    if (dirty && !window.confirm('这个模块还有未保存的改动，确定离开？')) return;
    setDirty(false);
    callback();
  };

  if (editing && current) return <UnifiedProductModuleEditor
    key={current.slug + ':' + locale + ':' + editing} lockedProduct={current}
    moduleId={editing} locale={locale} slug={current.slug}
    workspaceKey={editing} onWorkspaceDirtyChange={reportEditorDirty}
    onBack={() => leave(() => setEditing(''))}
  />;

  return <section className="udw-edit">
    <header className="udw-top"><div><h2>按商品装修</h2><p className="hint">先选车型，再只改你需要的模块。其余内容不用重新装修。</p></div>
      {onBack && <button type="button" className="btn" onClick={onBack}>返回装修工作台</button>}
    </header>
    <div className="row">
      <label>车型 <select aria-label="选择装修车型" value={current ? selectedSlug : ''} disabled={loading} onChange={e => setSelectedSlug(e.target.value)}>
        <option value="">请选择车型</option>
        {products.map(item => <option key={item.slug} value={item.slug}>{item.title || item.model}</option>)}
      </select></label>
      <label>装修语言 <select aria-label="装修语言" value={locale} onChange={e => { setLocale(e.target.value); setProducts([]); }}>
        {DESIGN_LOCALES.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select></label>
    </div>
    {error && <p role="alert">{error} <button type="button" className="btn small" onClick={() => setAttempt(n => n + 1)}>重试</button></p>}
    {loading && <p role="status">读取车型…</p>}
    {!loading && !error && !current && <p className="hint">选定一个已发布的车型后，再显示它的装修模块。</p>}
    {current && PRODUCT_WORKSPACE_GROUPS.map(({ title, description, modules }) => <section key={title} className="udw-review">
      <h3>{title}</h3><p className="hint">{description}</p>
      <div className="row">{modules.map(module => <button key={module.id} type="button" className="btn small"
        onClick={() => setEditing(module.id)}>{designDisplayCode(module.id)} · {module.label}</button>)}</div>
    </section>)}
    {current && <details className="udw-review"><summary>系统模块与商品公共模板</summary><p className="hint">这些内容由系统、评价管理或现有公共模板维护；不会随单个车型的装修版本一起切换。</p><ul>{[...PRODUCT_MANAGED_REFERENCE,...PRODUCT_TEMPLATE_REFERENCE].map(([code,label])=><li key={code}>{code} · {label}</li>)}</ul></details>}
    {onOpenListing && <button type="button" className="btn small" onClick={() => onOpenListing(current?.productId || initialProductId)}>商品资料与上架管理</button>}
  </section>;
}
