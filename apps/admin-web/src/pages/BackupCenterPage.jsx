import React, { useCallback, useEffect, useState } from 'react';
import { GearPanel, Fold, SettingRow } from '../components/Secondary.jsx';
import { api } from '../api.js';

const STATUS = {
  connected: ['已连接', 'on'],
  success: ['备份成功', 'on'],
  running: ['执行中', 'plan'],
  configured: ['已配置', 'plan'],
  unconfigured: ['待配置', 'off'],
  unknown: ['暂无记录', 'off'],
  failed: ['备份失败', 'off'],
  error: ['连接异常', 'off'],
};

const CHAINS = [
  {
    id: 'objects',
    title: '对象存储备份',
    description: '正式对象文件从 R2 复制到 CX23，再归档到 Google Drive。历史文件不得随源端删除而同步删除。',
    nodes: [
      { id: 'r2', name: 'Cloudflare R2', role: '正式库', detail: '官网图片、视频、文档及对象文件' },
      { id: 'cx23', name: 'Hetzner CX23', role: '第一备份', detail: '服务器本地独立对象副本' },
      { id: 'drive', name: 'Google Drive', role: '第二备份', detail: '异地对象文件归档' },
    ],
  },
  {
    id: 'database',
    title: '数据库备份',
    description: 'CX23 PostgreSQL 为正式库，Neon 保存独立数据库副本，Google Drive 保存加密历史备份文件。',
    nodes: [
      { id: 'cx23', name: 'CX23 PostgreSQL', role: '正式库', detail: 'ALSVID 正式业务数据库' },
      { id: 'neon', name: 'Neon · ALSVID-Backup', role: '第一备份', detail: '独立 PostgreSQL 备份项目' },
      { id: 'drive', name: 'Google Drive', role: '第二备份', detail: '加密数据库备份归档' },
    ],
  },
];

function formatBytes(value) {
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let size = bytes, index = 0;
  while (size >= 1024 && index < units.length - 1) { size /= 1024; index++; }
  return `${size.toFixed(index ? 1 : 0)} ${units[index]}`;
}

function freshness(data) {
  const at = data?.completedAt || data?.backupAt;
  const t = at ? Date.parse(String(at).replace(' ', 'T')) : NaN;
  if (!Number.isFinite(t)) return null;
  const hours = (Date.now() - t) / 3600000;
  if (hours < 0) return { label: '时间在未来，请核查', stale: true };
  if (hours <= 2) return { label: `新鲜（${Math.max(1, Math.round(hours * 60))} 分钟前）`, stale: false };
  if (hours <= 26) return { label: `${hours.toFixed(1)} 小时前`, stale: false };
  return { label: `已过期 ${(hours / 24).toFixed(1)} 天未更新`, stale: true };
}
function StatusTag({ status }) {
  const [label, tone] = STATUS[status] || STATUS.unknown;
  return <span className={`tag ${tone}`}>{label}</span>;
}

function BackupNode({ node, data }) {
  const status = data?.status || 'unknown';
  return <article className="backup-node">
    <div className="backup-node__top">
      <span className="backup-node__role">{node.role}</span>
      <StatusTag status={status} />
    </div>
    <div className="backup-node__identity">
      <span className="backup-node__icon" aria-hidden="true">
        {node.id === 'r2' ? '☁' : node.id === 'neon' ? '◉' : node.id === 'drive' ? '▤' : '▣'}
      </span>
      <div className="backup-node__name">
        <strong>{node.name}</strong>
        <span>{node.detail}</span>
      </div>
    </div>
    <dl className="backup-node__meta">
      <div><dt>新鲜度</dt><dd>{freshness(data) ? <span className={freshness(data).stale ? 'error-text' : ''}>{freshness(data).label}</span> : '无完成时间，无法判定'}</dd></div>
      <div><dt>完整性校验</dt><dd>{data?.verified === true ? '通过' : data?.verified === false ? '未通过' : '待验证'}</dd></div>
    </dl>
    <details><summary className="hint" style={{ cursor: 'pointer' }}>详情</summary>
    <dl className="backup-node__meta">
      <div><dt>备份版本</dt><dd className="backup-version">{data?.version || '—'}</dd></div>
      <div><dt>备份时间</dt><dd>{data?.backupAt || '—'}</dd></div>
      <div><dt>完成时间</dt><dd>{data?.completedAt || '—'}</dd></div>
      <div><dt>数据容量</dt><dd>{formatBytes(data?.bytes)}</dd></div>
      <div><dt>文件 / 记录</dt><dd>{data?.items != null && Number.isFinite(Number(data.items)) ? Number(data.items).toLocaleString('zh-CN') : '—'}</dd></div>
    </dl></details>
    {data?.message && <p className="backup-node__message">{data.message}</p>}
  </article>;
}

export default function BackupCenterPage() {
  const [overview, setOverview] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api.backupOverview();
      setOverview(result || null);
      setError('');
    } catch (e) {
      setOverview(null);
      setError(e.status === 404
        ? '当前后台服务尚未部署备份状态接口。页面不会用模拟数据冒充真实备份状态。'
        : e.message || '备份状态读取失败，请稍后重试。');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  return <div className="page backup-center">
    <header className="prod-head">
      <div>
        <div className="prod-head__eyebrow">DATA SECURITY CENTER</div>
        <h2>数据安全中心</h2>
        <p className="hint">正式库 + 双备份（目标架构）· 版本号北京时间</p>
      </div>
      <div className="prod-head__actions">
        <button className="btn small" type="button" disabled={loading} onClick={load}>{loading ? '检查中…' : '刷新状态'}</button>
        <GearPanel label="备份目标政策（未验证）">
          <SettingRow label="目标 RPO" value="≤ 60 分钟" />
          <SettingRow label="目标 RTO" value="≤ 4 小时" />
          <SettingRow label="版本时区" value="Asia/Shanghai" />
          <SettingRow label="调度" value="一备每小时；Drive 每日归档" />
        </GearPanel>
      </div>
    </header>


    {error && <section className="card backup-notice" role="alert"><strong>备份状态暂不可用</strong><p className="hint">{error}</p></section>}
    {!loading && overview && overview.hasBackupRecord === false && <section className="card backup-notice" role="alert"><strong>尚无任何备份记录</strong><p className="hint">备份任务未接通或未登记状态：正式库「已连接」只证明正式库活着，不证明已备份。下方 RPO/RTO 是目标政策，未经备份记录验证。</p></section>}
    {loading && !overview && <section className="card"><p className="hint">正在读取实际备份状态…</p></section>}

    {CHAINS.map(chain => {
      const nodes = overview?.chains?.[chain.id]?.nodes || {};
      return <section className="backup-chain" key={chain.id}>
        <header className="backup-chain__header">
          <div><h3>{chain.title}</h3><p className="hint">{chain.description}</p></div>
          <span className="backup-chain__latest">最近批次：<strong className="backup-version">{overview?.chains?.[chain.id]?.latestVersion || '—'}</strong></span>
        </header>
        <div className="backup-chain__nodes">
          {chain.nodes.map(node => <BackupNode key={node.id} node={node} data={nodes[node.id]} />)}
        </div>
      </section>;
    })}

    <Fold title="最近备份记录" count={overview ? (overview.history?.length || 0) : '读取中…'}><section className="backup-history">
      {overview?.history?.length ? <div className="table-wrap"><table className="table">
        <thead><tr><th>版本号</th><th>数据类型</th><th>存储位置</th><th>完成时间</th><th>容量</th><th>校验</th><th>状态</th></tr></thead>
        <tbody>{overview.history.map((item, index) => <tr key={item.id || `${item.version}-${index}`}>
          <td className="backup-version">{item.version || '—'}</td><td>{item.kind === 'objects' ? '对象存储' : '数据库'}</td><td>{item.destination || '—'}</td><td>{item.completedAt || '—'}</td><td>{formatBytes(item.bytes)}</td><td>{item.verified ? '通过' : '待验证'}</td><td><StatusTag status={item.status} /></td>
        </tr>)}</tbody>
      </table></div> : <div className="backup-history__empty">{error ? '连接备份状态接口后显示真实历史记录。' : '暂无已登记的备份记录。'}</div>}
    </section></Fold>
  </div>;
}
