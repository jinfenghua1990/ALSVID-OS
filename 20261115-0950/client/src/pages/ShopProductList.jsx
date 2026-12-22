import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { productPriceRange, productThumbUrl } from './ShopOverview.jsx';

const PAGE_SIZE = 20;

function skuCode(product) {
  const skus = (product.skus || []).filter(sku => !sku.disabled);
  const first = skus[0] || (product.skus || [])[0];
  return first ? String(first.sku || '') : '';
}

function colorNames(product) {
  const names = [];
  for (const sku of product.skus || []) {
    const name = sku.colorName || sku.color;
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}

function shortId(id) {
  const value = String(id || '').replace(/-/g, '');
  return value.slice(0, 12).toUpperCase();
}

function createdLabel(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const pad = number => String(number).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function minPrice(product) {
  const prices = (product.skus || []).filter(sku => !sku.disabled).map(sku => Number(sku.price)).filter(Number.isFinite);
  return prices.length ? Math.min(...prices) : Number.POSITIVE_INFINITY;
}

export default function ShopProductList({ products = [], publishedIds, user, onOpenProduct, onGotoMedia, onRefresh }) {
  const [tab, setTab] = useState('all');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState('default');
  const [order, setOrder] = useState('asc');
  const [page, setPage] = useState(1);
  const [picked, setPicked] = useState(() => new Set());
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const canWrite = user?.role === 'admin';

  const enriched = useMemo(() => products.map(product => {
    const thumb = productThumbUrl(product);
    return { ...product, _thumb: thumb, _live: publishedIds.has(String(product.id)), _skus: skuCode(product), _colors: colorNames(product) };
  }), [products, publishedIds]);

  const bucket = product => {
    if (tab === 'on') return product.status === '启用' && product._live;
    if (tab === 'draft') return product.status === '启用' && !product._live;
    if (tab === 'off') return product.status === '停用';
    if (tab === 'nophoto') return !product._thumb;
    return true;
  };

  const counts = useMemo(() => ({
    all: enriched.length,
    on: enriched.filter(p => p.status === '启用' && p._live).length,
    draft: enriched.filter(p => p.status === '启用' && !p._live).length,
    off: enriched.filter(p => p.status === '停用').length,
    nophoto: enriched.filter(p => !p._thumb).length
  }), [enriched]);

  const categories = useMemo(() => [...new Set(enriched.map(p => p.productType).filter(Boolean))].sort(), [enriched]);

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    const rows = enriched.filter(product => {
      if (!bucket(product)) return false;
      if (category && product.productType !== category) return false;
      if (!keyword) return true;
      return [product.name, product.model, product.officialModelName, product._skus, product.productType]
        .some(value => String(value || '').toLowerCase().includes(keyword));
    });
    const compare = {
      name: (a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'zh'),
      price: (a, b) => minPrice(a) - minPrice(b),
      created: (a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0),
      model: (a, b) => String(a.model || '').localeCompare(String(b.model || ''))
    }[sort];
    if (compare) rows.sort((a, b) => (order === 'asc' ? compare(a, b) : -compare(a, b)));
    return rows;
  }, [enriched, tab, query, category, sort, order]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, totalPages);
  const pageRows = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  useEffect(() => { setPicked(new Set()); }, [tab, query, category]);
  useEffect(() => { if (page > totalPages) setPage(totalPages); }, [page, totalPages]);

  const pageAllPicked = pageRows.length > 0 && pageRows.every(row => picked.has(row.id));
  const togglePageAll = () => {
    const next = new Set(picked);
    if (pageAllPicked) pageRows.forEach(row => next.delete(row.id));
    else pageRows.forEach(row => next.add(row.id));
    setPicked(next);
  };
  const toggleOne = id => {
    const next = new Set(picked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setPicked(next);
  };

  const setStatus = async (ids, status) => {
    if (!ids.length) return;
    setBusy(true); setNote('');
    try {
      for (const id of ids) await api.setProductStatus(id, status);
      setNote(`已将 ${ids.length} 个商品设为「${status}」。`);
      setPicked(new Set());
      await onRefresh?.();
    } catch (error) { setNote(error.message); }
    finally { setBusy(false); }
  };

  const reset = () => { setQuery(''); setCategory(''); setSort('default'); setOrder('asc'); setPage(1); setNote(''); };

  const sortHead = (key, label) => (
    <th className="shop-grid__sort" onClick={() => { if (sort === key) setOrder(order === 'asc' ? 'desc' : 'asc'); else { setSort(key); setOrder('asc'); } }}>
      {label}<span className={'shop-grid__caret' + (sort === key ? ' is-active' : '')}>{sort === key && order === 'desc' ? '▾' : '▴'}</span>
    </th>
  );

  const tips = [];
  if (counts.nophoto) tips.push(<span key="photo">有 <b>{counts.nophoto}</b> 个商品还没有主图，买家看到的列表将是空白图。<button type="button" className="shop-tips__link" onClick={onGotoMedia}>去素材库上传 →</button></span>);
  if (counts.draft) tips.push(<span key="draft">有 <b>{counts.draft}</b> 个商品已建档但尚未发布到官网。<button type="button" className="shop-tips__link" onClick={() => setTab('draft')}>查看未发布 →</button></span>);
  if (counts.off) tips.push(<span key="off">有 <b>{counts.off}</b> 个商品处于停用状态，官网不展示。<button type="button" className="shop-tips__link" onClick={() => setTab('off')}>查看已下架 →</button></span>);

  return <>
    <section className="card shop-grid">
      <div className="shop-grid__tabs">
        {[['all', '全部商品'], ['on', '出售中'], ['draft', '未发布'], ['off', '已下架'], ['nophoto', '缺主图']].map(([key, label]) => (
          <button type="button" key={key} className={'shop-grid__tab' + (tab === key ? ' is-active' : '')} onClick={() => { setTab(key); setPage(1); }}>
            {label}<em>{(counts[key] ?? 0).toLocaleString()}</em>
          </button>
        ))}
        <div className="shop-grid__tabs-right">
          <input type="search" className="shop-grid__search" placeholder="搜索商品名称 / 车型代号 / SKU" value={query} onChange={event => { setQuery(event.target.value); setPage(1); }} aria-label="搜索商品" />
          <button type="button" className="btn small" onClick={reset}>重置</button>
        </div>
      </div>

      <div className="shop-grid__bar">
        <button type="button" className="btn small" disabled={!canWrite || !picked.size} onClick={() => setStatus([...picked], '启用')}>批量上架</button>
        <button type="button" className="btn small" disabled={!canWrite || !picked.size} onClick={() => setStatus([...picked], '停用')}>批量下架</button>
        <span className="shop-grid__bar-sep" />
        <select value={category} onChange={event => { setCategory(event.target.value); setPage(1); }} aria-label="品类筛选"><option value="">全部品类</option>{categories.map(code => <option key={code} value={code}>{code}</option>)}</select>
        <select value={sort} onChange={event => setSort(event.target.value)} aria-label="排序"><option value="default">默认排序</option><option value="created">创建时间</option><option value="price">价格</option><option value="name">名称</option><option value="model">车型代号</option></select>
        <span className="shop-grid__picked">已选 {picked.size} 项</span>
        <span className="shop-grid__count">共 {filtered.length} 件商品</span>
      </div>

      {tips.length > 0 && <div className="shop-tips">{tips}</div>}
      {note && <div className="shop-tips shop-tips--note" role="status">{note}</div>}

      {pageRows.length ? (
        <div className="shop-grid__scroll">
          <table className="shop-grid__table">
            <colgroup>
              <col style={{ width: 34 }} /><col style={{ width: 'auto', minWidth: 300 }} /><col style={{ width: 162 }} /><col style={{ width: 96 }} /><col style={{ width: 104 }} /><col style={{ width: 92 }} /><col style={{ width: 88 }} /><col style={{ width: 132 }} /><col style={{ width: 120 }} />
            </colgroup>
            <thead>
              <tr>
                <th className="shop-grid__check"><input type="checkbox" checked={pageAllPicked} onChange={togglePageAll} aria-label="全选本页" /></th>
                {sortHead('name', '商品信息')}
                {sortHead('price', '价格')}
                <th>SKU / 库存</th>
                <th>颜色</th>
                <th>官网发布</th>
                <th>档案状态</th>
                {sortHead('created', '创建时间')}
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map(product => (
                <tr key={product.id} className={picked.has(product.id) ? 'is-picked' : undefined}>
                  <td className="shop-grid__check"><input type="checkbox" checked={picked.has(product.id)} onChange={() => toggleOne(product.id)} aria-label={`选择 ${product.name}`} /></td>
                  <td>
                    <div className="shop-grid__item">
                      {product._thumb
                        ? <img className="shop-grid__thumb" src={product._thumb} alt={product.name} loading="lazy" />
                        : <span className="shop-grid__thumb shop-grid__thumb--empty">无图</span>}
                      <div className="shop-grid__meta">
                        <b title={product.name}>{product.name}</b>
                        <span className="shop-grid__id">商品ID: {shortId(product.id)}</span>
                        <div className="shop-grid__tags">
                          <span className="shop-chip">{product.kind === 'vehicle' ? '整车' : '零配件'}</span>
                          {product.productType && <span className="shop-chip shop-chip--plain">{product.productType}</span>}
                          {product.model && <span className="shop-chip shop-chip--plain">代号 {product.model}</span>}
                          {product._skus && <span className="shop-chip shop-chip--plain">{product._skus}</span>}
                          {!product._thumb && <span className="shop-chip shop-chip--warn">缺主图</span>}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="shop-grid__price">{productPriceRange(product) || <span className="shop-grid__muted">未定价</span>}</td>
                  <td>{product.skuCount ?? (product.skus || []).length}<span className="shop-grid__muted"> 个</span>{product.disabledSkuCount ? <i className="shop-grid__muted"> · 停 {product.disabledSkuCount}</i> : null}</td>
                  <td className="shop-grid__colors" title={product._colors.join('、')}>{product._colors.length ? <>{product._colors.length}<span className="shop-grid__muted"> 色</span>{product._colors[0] ? <i className="shop-grid__muted"> · {product._colors[0]}</i> : null}</> : <span className="shop-grid__muted">—</span>}</td>
                  <td><span className={'shop-status' + (product._live ? ' is-on' : '')}>{product._live ? '已发布' : '未发布'}</span></td>
                  <td><span className={'shop-status' + (product.status === '启用' ? ' is-on' : ' is-off')}>{product.status || '—'}</span></td>
                  <td className="shop-grid__time">{createdLabel(product.createdAt)}</td>
                  <td>
                    <div className="shop-grid__ops">
                      {product._live && <a className="shop-link" href={`/catalog/zh/${encodeURIComponent(product.id)}`} target="_blank" rel="noreferrer">预览</a>}
                      {onOpenProduct && <button type="button" className="shop-link" onClick={() => onOpenProduct(product.id)}>产品资料</button>}
                      {canWrite && <button type="button" className="shop-link" disabled={busy} onClick={() => setStatus([product.id], product.status === '启用' ? '停用' : '启用')}>{product.status === '启用' ? '下架' : '上架'}</button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="shop-empty">{products.length ? '没有符合当前条件的商品，试试切换标签或重置筛选。' : '暂无商品主档，请先在「产品」模块建档后再回来发布。'}</div>
      )}

      <div className="shop-grid__foot">
        <span className="shop-grid__picked">已选 {picked.size} 项</span>
        {!!picked.size && <button type="button" className="shop-link" onClick={() => setPicked(new Set())}>清除选择</button>}
        <div className="shop-pager">
          <span>共 {filtered.length} 件</span>
          <button type="button" className="btn small" disabled={current <= 1} onClick={() => setPage(current - 1)}>上一页</button>
          <span>{current} / {totalPages}</span>
          <button type="button" className="btn small" disabled={current >= totalPages} onClick={() => setPage(current + 1)}>下一页</button>
        </div>
      </div>
    </section>
  </>;
}
