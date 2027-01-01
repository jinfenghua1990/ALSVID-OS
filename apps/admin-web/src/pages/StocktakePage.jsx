import React, { useCallback, useEffect, useState } from 'react';
import { Fold } from '../components/Secondary.jsx';
import { api, adminFetch } from '../api.js';
import { uuidv7 } from '../uuidv7.js';

// 库存盘点：后端盘点链（开批/录数/结账/取消）此前无前端入口。
export default function StocktakePage({ active = true, user }) {
  const admin = user?.role === 'admin';
  const [data, setData] = useState({ stocktakes: [], counts: [], totals: {} });
  const [warehouses, setWarehouses] = useState([]);
  const [locations, setLocations] = useState([]);
  const [warehouseId, setWarehouseId] = useState('');
  const [note, setNote] = useState('');
  const [countForm, setCountForm] = useState({ stocktakeId: '', locationId: '', sku: '', countedQuantity: '' });
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [result, wh] = await Promise.all([
        api.inventoryStocktakes(),
        adminFetch('/api/warehouses').then(async r => { if (!r.ok) throw new Error('仓库读取失败'); return r.json(); }),
      ]);
      setData({ stocktakes: result?.stocktakes || [], counts: result?.counts || [], totals: result?.totals || {} });
      setWarehouses((wh || []).filter(w => w.status === '启用'));
    } catch (e) { setError(e.message || '盘点数据读取失败'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { if (active) load(); }, [active, load]);
  useEffect(() => {
    const open = data.stocktakes.find(s => s.status === 'OPEN');
    if (open && !countForm.stocktakeId) setCountForm(f => ({ ...f, stocktakeId: open.id }));
    const wh = data.stocktakes.find(s => s.id === countForm.stocktakeId)?.warehouse_id;
    if (wh) api.warehouseLocations(wh).then(rows => setLocations((rows || []).filter(l => l.status === '启用'))).catch(e => setError('库位读取失败：' + e.message));
  }, [data.stocktakes, countForm.stocktakeId]);

  const run = async (key, action, label) => {
    if (busy) return;
    setBusy(key); setError(''); setNotice('');
    try { await action(); setNotice(label + '已完成，列表已刷新。'); await load(); }
    catch (e) { setError(e.message || label + '失败'); }
    finally { setBusy(''); }
  };
  const open = () => {
    if (!warehouseId) { setError('请选择盘点仓库'); return; }
    run('open', () => api.openInventoryStocktake({ warehouseId, note }), '开启盘点');
  };
  const record = () => {
    if (!countForm.stocktakeId || !countForm.locationId || !countForm.sku.trim() || !/^\d+$/.test(String(countForm.countedQuantity))) {
      setError('请选择盘点批次与库位，填写配件 SKU 与非负整数实盘数量'); return;
    }
    run('count', () => api.recordInventoryStocktakeCount(countForm.stocktakeId, {
      id: uuidv7(), locationId: countForm.locationId, itemKind: 'SKU', sku: countForm.sku.trim(),
      countedQuantity: countForm.countedQuantity, unit: 'EA', condition: 'available',
    }), '录入盘点数量');
  };
  const close = (s) => {
    if (!window.confirm(`结账盘点 ${s.stocktake_number || s.id}？结账将按实盘数量调整库存账本，不可撤销。`)) return;
    run('close' + s.id, () => api.closeInventoryStocktake(s.id), '盘点结账');
  };
  const cancel = (s) => {
    if (!window.confirm(`取消盘点 ${s.stocktake_number || s.id}？已录数量保留留档，不调整库存。`)) return;
    run('cancel' + s.id, () => api.cancelInventoryStocktake(s.id), '取消盘点');
  };

  return <section className="card">
    <div className="shop-panel__head"><b>库存盘点</b><button type="button" className="btn small" disabled={loading || Boolean(busy)} onClick={load}>刷新</button></div>
    {error && <p className="error-text" role="alert">{error} <button type="button" className="btn small" onClick={load}>重试</button></p>}
    {notice && <p className="hint" role="status">{notice}</p>}
    {admin && <div className="form-grid mt12">
      <label>盘点仓库<select value={warehouseId} onChange={e => setWarehouseId(e.target.value)}><option value="">选择仓库</option>{warehouses.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}</select></label>
      <label>备注<input maxLength={1000} value={note} onChange={e => setNote(e.target.value)} /></label>
      <div><button type="button" className="btn primary" disabled={Boolean(busy) || loading || !warehouses.length || !warehouseId} onClick={open}>开启盘点</button>{!loading && !warehouses.length && <span className="hint"> 尚无仓库，先到仓库设置建仓后才能盘点。</span>}</div>
    </div>}
    {loading ? <p className="hint">正在读取盘点批次…</p> : !data.stocktakes.length ? <p className="hint">暂无盘点批次{admin ? '，选择仓库后开启第一批。' : '。'}</p> : (
      <div className="table-scroll mt12"><table className="table"><thead><tr><th>批次</th><th>仓库</th><th>状态</th><th>开启时间</th><th>备注</th>{admin && <th>操作</th>}</tr></thead>
        <tbody>{data.stocktakes.map(s => <tr key={s.id}><td>{s.stocktake_number || s.id}</td><td>{s.warehouse_name}</td><td>{s.status === 'OPEN' ? '盘点中' : s.status === 'CLOSED' ? '已结账' : '已取消'}</td><td>{s.opened_at ? new Date(s.opened_at).toLocaleString('zh-CN') : '—'}</td><td>{s.note || '—'}</td>
          {admin && <td>{s.status === 'OPEN' && <><button type="button" className="btn small" disabled={Boolean(busy)} onClick={() => close(s)}>结账</button> <button type="button" className="btn small" disabled={Boolean(busy)} onClick={() => cancel(s)}>取消</button></>}</td>}</tr>)}</tbody></table></div>
    )}
    {admin && data.stocktakes.some(s => s.status === 'OPEN') && <div className="form-grid mt12">
      <label>盘点批次<select value={countForm.stocktakeId} onChange={e => setCountForm({ ...countForm, stocktakeId: e.target.value, locationId: '' })}>{data.stocktakes.filter(s => s.status === 'OPEN').map(s => <option key={s.id} value={s.id}>{s.stocktake_number || s.id} · {s.warehouse_name}</option>)}</select></label>
      <label>库位<select value={countForm.locationId} onChange={e => setCountForm({ ...countForm, locationId: e.target.value })}><option value="">选择库位</option>{locations.map(l => <option key={l.id} value={l.id}>{l.code} {l.name}</option>)}</select></label>
      <label>配件 SKU<input value={countForm.sku} onChange={e => setCountForm({ ...countForm, sku: e.target.value })} placeholder="SKU 编码" /></label>
      <label>实盘数量<input type="number" min="0" step="1" value={countForm.countedQuantity} onChange={e => setCountForm({ ...countForm, countedQuantity: e.target.value })} /></label>
      <div><button type="button" className="btn primary" disabled={Boolean(busy)} onClick={record}>录入数量</button></div>
    </div>}
    {data.counts.length > 0 && <div className="mt12"><Fold title="实盘记录" count={data.counts.length}><div className="table-scroll"><table className="table"><thead><tr><th>批次</th><th>库位</th><th>对象</th><th>实盘</th><th>时间</th></tr></thead>
      <tbody>{data.counts.slice(0, 100).map(c => <tr key={c.id}><td>{c.stocktake_number}</td><td>{c.location_code}</td><td>{c.sku || c.part_name || c.vehicle_vin || c.item_kind}</td><td>{c.counted_quantity} {c.unit}</td><td>{c.counted_at ? new Date(c.counted_at).toLocaleString('zh-CN') : '—'}</td></tr>)}</tbody></table>
      {data.counts.length > 100 && <p className="hint">最近 100 条（共 {data.totals?.counts ?? data.counts.length} 条）</p>}{Number(data.totals?.stocktakes)>data.stocktakes.length&&<p className="hint">盘点批次共 {data.totals.stocktakes} 个，页面显示进行中优先的最近 {data.stocktakes.length} 个。</p>}</div></Fold></div>}
  </section>;
}
