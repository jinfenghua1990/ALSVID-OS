import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { COMPONENTS, createBlock, blockLabel, BlockRenderer, BlocksRenderer } from './cms-blocks.jsx';

const LANGUAGES = [['zh', '中文'], ['en', '英文'], ['de', '德文']];
const PAGE_TYPES = [['custom', '自定义页面'], ['product_template', '商品详情模板']];
const TYPE_LABELS = { home: '官网首页', custom: '自定义页面', product_template: '商品详情模板' };
const STATE_LABELS = { active: '启用', disabled: '已停用' };
const emptyDraft = () => ({ blocks: [], seo: { title: '', description: '' } });

function TypeBadge({ type }) { return <span className="cms-badge">{TYPE_LABELS[type] || type}</span>; }

export default function CmsPageManager({ active = true, user, onDirtyChange }) {
  const [rows, setRows] = useState([]), [filters, setFilters] = useState({ type: '', locale: '', q: '' });
  const [loading, setLoading] = useState(false), [error, setError] = useState(''), [message, setMessage] = useState('');
  const [mode, setMode] = useState('list'), [record, setRecord] = useState(null), [draft, setDraft] = useState(emptyDraft());
  const [name, setName] = useState(''), [path, setPath] = useState(''), [dirty, setDirty] = useState(false), [busy, setBusy] = useState(false);
  const [selectedId, setSelectedId] = useState(''), [device, setDevice] = useState('desktop'), [preview, setPreview] = useState(false);
  const [media, setMedia] = useState([]), [products, setProducts] = useState([]);
  const [versions, setVersions] = useState(null), [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ name: '', pageType: 'custom', locale: 'de', path: '' });
  const loadVersion = useRef(0);
  const canEdit = user?.role === 'admin';

  const notify = useCallback((text, isError = false) => { if (isError) { setError(text); setMessage(''); } else { setMessage(text); setError(''); } }, []);
  useEffect(() => { onDirtyChange?.(dirty); }, [dirty, onDirtyChange]);

  const loadRows = useCallback(async () => {
    const version = ++loadVersion.current;
    setLoading(true);
    try { const data = await api.cmsPages(filters); if (version === loadVersion.current) { setRows(data); setError(''); } }
    catch (e) { if (version === loadVersion.current) setError(e.message); }
    finally { if (version === loadVersion.current) setLoading(false); }
  }, [filters]);
  useEffect(() => { if (active && mode === 'list') loadRows(); }, [active, mode, loadRows]);

  const openEditor = async page => {
    setBusy(true); setError(''); setMessage('');
    try {
      const data = await api.cmsPage(page.id);
      const loaded = data.draft || emptyDraft();
      setRecord(data); setName(data.name || ''); setPath(data.path || '');
      setDraft({ blocks: loaded.blocks || [], seo: data.draftSeo || loaded.seo || { title: '', description: '' } });
      setDirty(false); setSelectedId(loaded.blocks?.[0]?.id || ''); setPreview(false); setMode('editor'); setVersions(null);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };
  const loadAssets = useCallback(async () => { if (!active) return; try { setMedia(await api.assetsAll({ category: 'page', kind: 'image' })); } catch (_) {} }, [active]);
  const loadProducts = useCallback(async locale => { if (!active || !locale) return; try { const data = await api.catalogProducts(locale, 1); setProducts(data.items || []); } catch (_) { setProducts([]); } }, [active]);
  useEffect(() => { if (mode === 'editor') { loadAssets(); loadProducts(record?.locale); } }, [mode, record?.locale, loadAssets, loadProducts]);

  const edit = next => { setDraft(next); setDirty(true); setError(''); setMessage(''); };
  const patchBlock = (id, patch) => edit({ ...draft, blocks: draft.blocks.map(block => block.id === id ? { ...block, ...patch } : block) });
  const patchProps = (id, patch) => edit({ ...draft, blocks: draft.blocks.map(block => block.id === id ? { ...block, props: { ...block.props, ...patch } } : block) });
  const patchBindings = (id, patch) => edit({ ...draft, blocks: draft.blocks.map(block => block.id === id ? { ...block, bindings: { ...block.bindings, ...patch } } : block) });
  const moveBlock = (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= draft.blocks.length) return;
    const blocks = [...draft.blocks];
    [blocks[index], blocks[target]] = [blocks[target], blocks[index]];
    edit({ ...draft, blocks });
  };
  const dropBlock = (from, to) => {
    if (from === to || from < 0 || to < 0) return;
    const blocks = [...draft.blocks];
    const [moved] = blocks.splice(from, 1);
    blocks.splice(to, 0, moved);
    edit({ ...draft, blocks });
  };
  const addBlock = key => { const block = createBlock(key); edit({ ...draft, blocks: [...draft.blocks, block] }); setSelectedId(block.id); };
  const duplicateBlock = block => { const copy = { ...structuredClone(block), id: createBlock(block.componentKey).id }; edit({ ...draft, blocks: [...draft.blocks, copy] }); setSelectedId(copy.id); };
  const removeBlock = id => { edit({ ...draft, blocks: draft.blocks.filter(block => block.id !== id) }); if (selectedId === id) setSelectedId(draft.blocks.find(block => block.id !== id)?.id || ''); };

  const save = async () => {
    setBusy(true);
    try {
      const next = await api.saveCmsDraft(record.id, { revision: record.revision, name, path, draft, seo: draft.seo });
      setRecord(next); setDirty(false); notify('页面草稿已保存，公开官网未改变。');
    } catch (e) { notify(e.message, true); }
    finally { setBusy(false); }
  };
  const publish = async () => {
    if (!window.confirm('将当前已保存的草稿发布为正式版本？旧版本会保留在历史记录中。')) return;
    setBusy(true);
    try {
      const next = await api.publishCmsPage(record.id, record.revision);
      setRecord(next); notify(`已发布新版本 v${next.publishedVersion}，公开页面已更新。`);
    } catch (e) { notify(e.message, true); }
    finally { setBusy(false); }
  };
  const openVersions = async () => {
    setBusy(true);
    try { setVersions(await api.cmsVersions(record.id)); }
    catch (e) { notify(e.message, true); }
    finally { setBusy(false); }
  };
  const rollback = async version => {
    if (!window.confirm(`将已发布内容回滚到 v${version}？会生成一个新的发布版本，旧版本记录不会被删除。`)) return;
    setBusy(true);
    try { const next = await api.rollbackCmsPage(record.id, version, record.revision); setRecord(next); setVersions(await api.cmsVersions(record.id)); notify(`已回滚到 v${version}，并生成新发布版本 v${next.publishedVersion}。`); }
    catch (e) { notify(e.message, true); }
    finally { setBusy(false); }
  };
  const toggleStatus = async row => {
    try { await api.setCmsPageStatus(row.id, row.status === 'active' ? 'disabled' : 'active'); loadRows(); notify(row.status === 'active' ? '页面已停用，公开访问将返回未发布。' : '页面已启用。'); }
    catch (e) { notify(e.message, true); }
  };
  const remove = async row => {
    if (!window.confirm(`删除页面「${row.name}」？已发布页面需先停用，且删除不可恢复。`)) return;
    try { await api.deleteCmsPage(row.id); loadRows(); notify('页面已删除。'); }
    catch (e) { notify(e.message, true); }
  };
  const create = async () => {
    setBusy(true);
    try {
      const created = await api.createCmsPage({ ...form, draft: emptyDraft(), seo: {} });
      setCreateOpen(false); setForm({ name: '', pageType: 'custom', locale: 'de', path: '' });
      await loadRows(); await openEditor(created); notify('页面已创建，可开始添加组件。');
    } catch (e) { notify(e.message, true); }
    finally { setBusy(false); }
  };
  const leaveEditor = () => {
    if (dirty && !window.confirm('当前草稿有未保存的修改，确定返回列表？')) return;
    setMode('list'); setRecord(null); setDirty(false); setPreview(false); setVersions(null);
  };

  if (!canEdit) return <section className="card"><h3>页面管理</h3><p className="hint" /></section>;

  if (mode === 'editor' && record) {
    const selected = draft.blocks.find(block => block.id === selectedId) || null;
    const publicUrl = `/www/${record.locale}${record.path}`;
    const statusText = record.publishedVersion ? (record.revision === record.publishedRevision ? `已发布 v${record.publishedVersion}` : `已发布 v${record.publishedVersion} · 草稿有未发布修改`) : '尚未发布';
    return <div className="cms-editor">
      <div className="cms-editor-head">
        <button type="button" className="btn" onClick={leaveEditor}>← 返回列表</button>
        <div className="cms-editor-title"><strong>{name || '未命名页面'}</strong><span className="hint" /></div>
        <div className="row">
          <button type="button" className={'btn small' + (device === 'desktop' ? ' primary' : '')} onClick={() => setDevice('desktop')}>桌面</button>
          <button type="button" className={'btn small' + (device === 'mobile' ? ' primary' : '')} onClick={() => setDevice('mobile')}>手机</button>
          <button type="button" className="btn small" onClick={() => setPreview(value => !value)}>{preview ? '返回编辑' : '预览草稿'}</button>
          {record.publishedVersion && <a className="btn small" href={publicUrl} target="_blank" rel="noreferrer">打开已发布页 ↗</a>}
          <button type="button" className="btn small" disabled={busy} onClick={openVersions}>历史版本</button>
          <button type="button" className="btn small" disabled={!dirty || busy} onClick={save}>{busy ? '处理中…' : '保存草稿'}</button>
          <button type="button" className="btn primary small" disabled={dirty || busy || !record.draft} onClick={publish}>发布</button>
        </div>
      </div>
      {error && <p className="error-text" role="alert">{error}</p>}
      {message && <p className="hint" role="status" />}
      <div className="cms-editor-meta">
        <label>页面名称<input value={name} maxLength={120} onChange={e => { setName(e.target.value); setDirty(true); }}/></label>
        <label>页面路径<input value={path} maxLength={160} disabled={record.pageType === 'home'} onChange={e => { setPath(e.target.value); setDirty(true); }}/></label>
        <label className="fg-span">SEO 标题<input value={draft.seo?.title || ''} maxLength={180} onChange={e => edit({ ...draft, seo: { ...draft.seo, title: e.target.value } })}/></label>
        <label className="fg-span">SEO 描述<textarea rows={2} maxLength={500} value={draft.seo?.description || ''} onChange={e => edit({ ...draft, seo: { ...draft.seo, description: e.target.value } })}/></label>
      </div>
      {preview ? <div className={'cms-preview ' + (device === 'mobile' ? 'is-mobile' : '')}><BlocksRenderer blocks={draft.blocks}/></div> : <div className="cms-editor-body">
        <aside className="cms-palette">
          <h4>组件库</h4>
          {COMPONENTS.map(item => <button type="button" key={item.key} className="cms-palette-item" onClick={() => addBlock(item.key)}><strong>{item.label}</strong><span>{item.description}</span></button>)}
        </aside>
        <div className={'cms-canvas ' + (device === 'mobile' ? 'is-mobile' : '')}>
          {!draft.blocks.length && <p className="hint" />}
          {draft.blocks.map((block, index) => <div key={block.id} draggable className={'cms-block-wrap' + (block.id === selectedId ? ' is-selected' : '') + (block.visible === false ? ' is-hidden' : '')} onClick={() => setSelectedId(block.id)} onDragStart={e => e.dataTransfer.setData('text/plain', String(index))} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); dropBlock(Number(e.dataTransfer.getData('text/plain')), index); }}>
            <div className="cms-block-bar"><span>{index + 1}. {blockLabel(block)}{block.visible === false ? '（已隐藏）' : ''}</span><span className="row">
              <button type="button" className="btn small" onClick={e => { e.stopPropagation(); moveBlock(index, -1); }} disabled={index === 0}>↑</button>
              <button type="button" className="btn small" onClick={e => { e.stopPropagation(); moveBlock(index, 1); }} disabled={index === draft.blocks.length - 1}>↓</button>
              <button type="button" className="btn small" onClick={e => { e.stopPropagation(); patchBlock(block.id, { visible: block.visible === false }); }}>{block.visible === false ? '显示' : '隐藏'}</button>
              <button type="button" className="btn small" onClick={e => { e.stopPropagation(); duplicateBlock(block); }}>复制</button>
              <button type="button" className="btn small" onClick={e => { e.stopPropagation(); removeBlock(block.id); }}>删除</button>
            </span></div>
            <BlockRenderer block={block}/>
          </div>)}
        </div>
        <aside className="cms-props">
          <h4>组件属性</h4>
          {!selected && <p className="hint" />}
          {selected && <BlockProps block={selected} media={media} products={products} onProps={patch => patchProps(selected.id, patch)} onBindings={patch => patchBindings(selected.id, patch)}/>}
        </aside>
      </div>}
      {versions && <div className="cms-modal" role="dialog" aria-label="历史版本"><div className="cms-modal-body"><div className="row" style={{ justifyContent: 'space-between' }}><h3>历史版本</h3><button type="button" className="btn small" onClick={() => setVersions(null)}>关闭</button></div>
        <p className="hint" />
        <table className="table"><thead><tr><th>版本</th><th>发布人</th><th>时间</th><th>操作</th></tr></thead><tbody>{versions.map(version => <tr key={version.version}><td>v{version.version}{version.version === record.publishedVersion ? '（当前）' : ''}</td><td>{version.createdBy || '—'}</td><td>{new Date(version.createdAt).toLocaleString()}</td><td><button type="button" className="btn small" disabled={busy || dirty || version.version === record.publishedVersion} onClick={() => rollback(version.version)}>回滚到此版本</button></td></tr>)}</tbody></table>
      </div></div>}
    </div>;
  }

  return <section className="card">
    <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}><div><h3>页面管理</h3><p className="hint" /></div><button type="button" className="btn primary" onClick={() => setCreateOpen(true)}>+ 新建页面</button></div>
    <div className="media-toolbar">
      <input type="search" value={filters.q} placeholder="搜索页面名称或路径" onChange={e => setFilters({ ...filters, q: e.target.value })}/>
      <select value={filters.type} onChange={e => setFilters({ ...filters, type: e.target.value })}><option value="">全部类型</option>{PAGE_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
      <select value={filters.locale} onChange={e => setFilters({ ...filters, locale: e.target.value })}><option value="">全部语言</option>{LANGUAGES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
      <span className="hint" />
    </div>
    {error && <p className="error-text" role="alert">{error}</p>}
    {message && <p className="hint" role="status" />}
    {createOpen && <div className="card mt16"><h4>新建页面</h4><div className="form-grid">
      <label>页面名称<input value={form.name} maxLength={120} onChange={e => setForm({ ...form, name: e.target.value })}/></label>
      <label>页面类型<select value={form.pageType} onChange={e => setForm({ ...form, pageType: e.target.value })}>{PAGE_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label>语言<select value={form.locale} onChange={e => setForm({ ...form, locale: e.target.value })}>{LANGUAGES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label>页面路径<input value={form.path} maxLength={160} placeholder="/about" onChange={e => setForm({ ...form, path: e.target.value })}/></label>
      <p className="hint fg-span" />
    </div><div className="row mt16"><button type="button" className="btn primary" disabled={busy || !form.name || !form.path} onClick={create}>{busy ? '创建中…' : '创建'}</button><button type="button" className="btn" onClick={() => setCreateOpen(false)}>取消</button></div></div>}
    <table className="table mt16"><thead><tr><th>页面名称</th><th>类型</th><th>语言</th><th>官网路径</th><th>状态</th><th>草稿</th><th>已发布版本</th><th>修改时间</th><th>操作</th></tr></thead><tbody>
      {rows.map(row => <tr key={row.id}>
        <td>{row.name || '未命名页面'}</td>
        <td><TypeBadge type={row.pageType}/></td>
        <td>{row.pageType === 'home' ? '多语言' : row.locale}</td>
        <td>{row.pageType === 'home' ? '/' : `/www/${row.locale}${row.path}`}</td>
        <td>{STATE_LABELS[row.status] || row.status}</td>
        <td>{row.hasDraft ? `修订 ${row.revision}` : '—'}</td>
        <td>{row.publishedVersion ? `v${row.publishedVersion}` : '未发布'}</td>
        <td>{row.updatedAt ? new Date(row.updatedAt).toLocaleString() : '—'}</td>
        <td className="row">
          {row.pageType !== 'home' && <button type="button" className="btn small" onClick={() => openEditor(row)}>编辑</button>}
          {row.publishedVersion ? <a className="btn small" href={`/www/${row.locale}${row.path}`} target="_blank" rel="noreferrer">查看</a> : null}
          {row.pageType !== 'home' && <button type="button" className="btn small" onClick={() => toggleStatus(row)}>{row.status === 'active' ? '停用' : '启用'}</button>}
          {row.pageType !== 'home' && !row.publishedVersion && <button type="button" className="btn small" onClick={() => remove(row)}>删除</button>}
          {row.pageType === 'home' && <span className="hint" />}
        </td>
      </tr>)}
      {!rows.length && !loading && <tr><td colSpan={9} className="hint" /></tr>}
    </tbody></table>
  </section>;
}

function BlockProps({ block, media, products, onProps, onBindings }) {
  const { props, bindings, componentKey } = block;
  if (componentKey === 'hero') return <div className="cms-fields">
    <label>眉题<input value={props.eyebrow || ''} maxLength={100} onChange={e => onProps({ eyebrow: e.target.value })}/></label>
    <label>主标题<input value={props.title || ''} maxLength={180} onChange={e => onProps({ title: e.target.value })}/></label>
    <label>介绍<textarea rows={3} maxLength={1000} value={props.intro || ''} onChange={e => onProps({ intro: e.target.value })}/></label>
    <label>按钮文字<input value={props.ctaLabel || ''} maxLength={60} onChange={e => onProps({ ctaLabel: e.target.value })}/></label>
    <label>按钮链接<input value={props.ctaHref || ''} maxLength={500} placeholder="/catalog/zh 或 https://" onChange={e => onProps({ ctaHref: e.target.value })}/></label>
  </div>;
  if (componentKey === 'twoColumn') return <div className="cms-fields">
    <label>标题<input value={props.title || ''} maxLength={180} onChange={e => onProps({ title: e.target.value })}/></label>
    <label>正文<textarea rows={5} maxLength={4000} value={props.body || ''} onChange={e => onProps({ body: e.target.value })}/></label>
    <label>图片<select value={props.imageId || ''} onChange={e => onProps({ imageId: e.target.value })}><option value="">不选择图片</option>{media.map(asset => <option key={asset.id} value={asset.id}>{asset.label || asset.fileName || asset.id}</option>)}</select></label>
    <label>图片位置<select value={props.imageSide || 'right'} onChange={e => onProps({ imageSide: e.target.value })}><option value="right">左文右图</option><option value="left">左图右文</option></select></label>
    <p className="hint" />
  </div>;
  if (componentKey === 'productGallery') return <div className="cms-fields">
    <label>标题<input value={props.heading || ''} maxLength={120} onChange={e => onProps({ heading: e.target.value })}/></label>
    <div><strong>关联商品（最多 8 个）</strong>{products.map(product => <label key={product.id} className="row" style={{ justifyContent: 'flex-start', gap: 8 }}><input type="checkbox" checked={(bindings.productIds || []).includes(product.id)} onChange={e => onBindings({ productIds: e.target.checked ? [...(bindings.productIds || []), product.id] : (bindings.productIds || []).filter(id => id !== product.id) })}/><span>{product.title}</span></label>)}</div>
    <p className="hint" />
  </div>;
  if (componentKey === 'specs') return <div className="cms-fields">
    <label>标题<input value={props.heading || ''} maxLength={120} onChange={e => onProps({ heading: e.target.value })}/></label>
    <label>绑定商品<select value={bindings.productId || ''} onChange={e => onBindings({ productId: e.target.value })}><option value="">选择商品</option>{products.map(product => <option key={product.id} value={product.id}>{product.title}</option>)}</select></label>
    <p className="hint" />
  </div>;
  if (componentKey === 'features') return <div className="cms-fields">
    <label>标题<input value={props.heading || ''} maxLength={120} onChange={e => onProps({ heading: e.target.value })}/></label>
    {(props.items || []).map((item, index) => <div key={index} className="cms-subitem"><input value={item.title} placeholder="卖点标题" onChange={e => { const items = [...props.items]; items[index] = { ...item, title: e.target.value }; onProps({ items }); }}/><textarea rows={2} value={item.text} placeholder="卖点说明" onChange={e => { const items = [...props.items]; items[index] = { ...item, text: e.target.value }; onProps({ items }); }}/><button type="button" className="btn small" onClick={() => onProps({ items: props.items.filter((_, i) => i !== index) })}>删除</button></div>)}
    <button type="button" className="btn small" disabled={(props.items || []).length >= 6} onClick={() => onProps({ items: [...(props.items || []), { title: '', text: '' }] })}>+ 添加卖点</button>
  </div>;
  if (componentKey === 'faq') return <div className="cms-fields">
    <label>标题<input value={props.heading || ''} maxLength={120} onChange={e => onProps({ heading: e.target.value })}/></label>
    {(props.items || []).map((item, index) => <div key={index} className="cms-subitem"><input value={item.question} placeholder="问题" onChange={e => { const items = [...props.items]; items[index] = { ...item, question: e.target.value }; onProps({ items }); }}/><textarea rows={2} value={item.answer} placeholder="回答" onChange={e => { const items = [...props.items]; items[index] = { ...item, answer: e.target.value }; onProps({ items }); }}/><button type="button" className="btn small" onClick={() => onProps({ items: props.items.filter((_, i) => i !== index) })}>删除</button></div>)}
    <button type="button" className="btn small" disabled={(props.items || []).length >= 12} onClick={() => onProps({ items: [...(props.items || []), { question: '', answer: '' }] })}>+ 添加问题</button>
  </div>;
  return <div className="cms-fields">
    <label>标题<input value={props.title || ''} maxLength={180} onChange={e => onProps({ title: e.target.value })}/></label>
    <label>说明<textarea rows={3} maxLength={600} value={props.text || ''} onChange={e => onProps({ text: e.target.value })}/></label>
    <label>按钮文字<input value={props.buttonLabel || ''} maxLength={60} onChange={e => onProps({ buttonLabel: e.target.value })}/></label>
    <label>按钮链接<input value={props.buttonHref || ''} maxLength={500} onChange={e => onProps({ buttonHref: e.target.value })}/></label>
  </div>;
}
