import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';

// 模块台账 · 真实状态（框架 A）
// 旧版是纯静态常量：把线上支付标「已完成」、接入点写已不存在的 server/ 路径。
// 现在状态全部来自 GET /api/module-ledger 的实时探测（表/配置/数据量），
// 探测失败显示「未知」，不沿用旧结论、不显示虚构 0。
const STATUS_META = {
  live: { label: '已通电', cls: 'ok-tag' },
  ready: { label: '代码就绪未通电', cls: 'warn-tag' },
  blocked: { label: '卡凭据/决策', cls: 'warn-tag' },
  framework: { label: '框架页', cls: 'warn-tag' },
  legacy: { label: '孤儿遗留待裁决', cls: 'warn-tag' },
  unknown: { label: '未知（探测失败）', cls: 'warn-tag' },
};

export default function ModuleLedger() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const sequence = useRef(0);

  const load = useCallback(async () => {
    const current = ++sequence.current;
    setLoading(true);
    try {
      const next = await api.moduleLedger();
      if (current === sequence.current) { setData(next); setError(''); }
    } catch (e) {
      if (current === sequence.current) setError(e.message || '模块台账探测失败');
    } finally {
      if (current === sequence.current) setLoading(false);
    }
  }, []);

  useEffect(() => { load(); return () => { sequence.current++; }; }, [load]);

  const counts = data?.counts || {};
  return <div className="shop-work">
    <section className="card">
      <div className="card-title">模块台账 · 真实状态
        <span className="card-sub">状态来自实时探测（表 / 配置 / 数据量），不是静态清单</span>
        <span style={{ marginLeft: 'auto' }} className="row">
          {data?.generatedAt && <span className="hint">探测于 {new Date(data.generatedAt).toLocaleString('zh-CN')}</span>}
          <button type="button" className="btn small" disabled={loading} onClick={load}>{loading ? '探测中…' : '重新探测'}</button>
          {data?.groups?.length > 0 && <button type="button" className="btn small" onClick={() => {
            const rows = [['分组', '模块', '状态', '证据', '入口'], ...data.groups.flatMap(g => g.rows.map(r => [g.title, r.name, (STATUS_META[r.status] || STATUS_META.unknown).label, r.evidence, r.touch]))];
            const csv = '\uFEFF' + rows.map(r => r.map(c => '"' + String(c ?? '').replace(/"/g, '""') + '"').join(',')).join('\n');
            const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
            a.download = '模块台账.csv'; a.click(); URL.revokeObjectURL(a.href);
          }}>导出台账 CSV ↓</button>}
        </span>
      </div>
      {error && <p className="error-text" role="alert">{error} <button type="button" className="btn small" disabled={loading} onClick={load}>重试</button></p>}
      {loading && !data && <p className="hint">正在探测各模块真实状态…</p>}
      {data && <>
        <div className="stat-row">
          {Object.entries(STATUS_META).map(([key, meta]) => (
            <div className="stat" key={key}><strong>{counts[key] || 0}</strong><span>{meta.label}</span></div>
          ))}
        </div>
        {!data.groups?.length && <p className="hint">台账暂无分组数据，请重新探测。</p>}
        {data.groups.map(group => <div key={group.title} className="ledger-group">
          <h3 className="ledger-group__title">{group.title}</h3>
          <div className="ledger-table">
            {group.rows.map(row => <div key={row.id} className="ledger-row">
              <div className="ledger-row__main">
                <div className="ledger-row__name">{row.name}
                  <span className={(STATUS_META[row.status] || STATUS_META.unknown).cls}>
                    {(STATUS_META[row.status] || STATUS_META.unknown).label}
                  </span>
                </div>
                <div className="hint">{row.evidence}</div>
                <div className="hint mono">入口：{row.touch}</div>
              </div>
            </div>)}
          </div>
        </div>)}
        <p className="hint">
          已通电=有真实数据；未通电=等外部条件；框架页=无业务表；孤儿=待裁决。
        </p>
      </>}
    </section>
  </div>;
}
