import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';

const PAGE_SIZE = 50;
const ACTION_WORDS = {
  account: '账号', approve: '审批通过', application: '申请', assign: '分配', attributes: '参数', bom: 'BOM', cancel: '取消', catalog: '商品目录', center: '网点', change: '修改', color: '颜色', company: '企业', complete: '完成', create: '新增', customer: '客户', decision: '处理决定', dealer: '经销商', delete: '删除', delivery: '发运', dispatch: '发出', draft: '草稿', field: '字段', factory: '工厂', fitments: '适配关系', followup: '回访', home: '首页', interaction: '沟通记录', invoice: '发票', layout: '页面装修', location: '库位', login: '登录', logout: '退出登录', offer: '公开报价', old: '旧件', order: '订单', part: '配件', password: '密码', payment: '收款', portal: '门户', price: '价格', product: '产品', production: '生产', publish: '发布', quote: '报价', receive: '收货/签收', record: '登记', reject: '拒绝', repair: '维修', reset: '重置', restock: '回收入库', review: '审核', return: '退货', refund: '退款', reverse: '冲销', save: '保存', service: '服务', site: '官网', sku: 'SKU', status: '状态', storefront: '商城', substitute: '配件替代', unpublish: '撤下', update: '修改', upload: '上传', user: '用户', version: '版本', vin: 'VIN', vins: 'VIN', warehouse: '仓库', warranty: '质保', vehicle: '车辆', media: '图片/附件', dispose: '处置',
};

const ACTION_WORDS_EXTRA = {
  access: '访问范围', scope: '范围', set: '设置', ai: 'AI', anomaly: '异常', ack: '确认处理',
  appointment: '预约', claim: '认领', request: '申请', slot: '时段', close: '关闭', open: '开启',
  asset: '素材', assets: '素材', link: '关联', links: '关联', replace: '替换', sync: '同步', folder: '文件夹',
  benefit: '权益', propose: '提议', notice: '公告', withdraw: '撤回', rebate: '返利', policy: '政策',
  submit: '提交', allocate: '分配', ship: '发货', parcel: '包裹', tracking: '物流跟踪', add: '添加',
  cms: '内容管理', page: '页面', pages: '页面', labels: '标签', label: '标签', rename: '重命名',
  restore: '恢复', rollback: '回滚', template: '模板', apply: '应用', consumer: '消费者', register: '注册',
  finance: '财务', allocation: '核销分配', document: '单据', post: '过账', fx: '汇率', landed: '到岸成本',
  distribute: '分摊', finalize: '冻结', obligation: '应收应付', settle: '结清', void: '作废',
  period: '期间', lock: '锁定', unlock: '解锁', inventory: '库存', b2c: 'B2C', release: '释放',
  reserve: '预留', condition: '状态', transfer: '调拨', non: '非', movement: '流水', reservation: '预留',
  outbound: '出库', confirm: '确认', stocktake: '盘点', count: '盘点计数', stock: '库存', adjust: '调整', move: '移动',
  listing: '商品上架', seo: 'SEO', snapshot: '快照', partner: '合作方', supplier: '供应商',
  procurement: '采购', quotation: '询价', receipt: '收货', commitment: '完工承诺', issue: '下发',
  acknowledged: '已确认', po: '采购单', append: '追加', external: '外部', customs: '报关', logistics: '物流',
  attachment: '附件', progress: '进度', material: '物料', materials: '物料', quality: '质检',
  sales: '销售', bulk: '批量', due: '到期日', deliver: '交付', ready: '待', to: '至',
  shop: '商城', pricing: '价格', disable: '停用', enable: '启用', locale: '语言',
  storefront: '商城', respond: '回复', visibility: '可见性', support: '客服', conv: '会话', reply: '回复',
  tech: '技术支持', entry: '条目', test: '试骑', ride: '试骑', authorize: '授权', migrate: '迁移',
  installed: '装车', revoke: '撤销', assess: '判定', event: '事件', public: '公开', location: '网点',
  locations: '网点', save: '保存', feishu: '飞书', warehouse: '仓库', draft: '草稿', published: '已发布',
};
Object.assign(ACTION_WORDS, ACTION_WORDS_EXTRA);

function formatTime(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '时间未知' : new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'medium' }).format(date);
}

function jsonText(value) {
  if (value == null) return '无';
  try { return JSON.stringify(value, null, 2); } catch { return '内容无法显示'; }
}

function actionLabel(value) {
  const action = String(value || '');
  if (!action) return '—';
  // 逐词翻译：个别新词未收录时其余部分仍显示中文，不再整串裸英文（枚举中文化）
  return action.split(/[._-]/).map(part => ACTION_WORDS[part] || part).join(' · ');
}

export default function AuditPage({ active = true }) {
  const [rows, setRows] = useState([]);
  const [filter, setFilter] = useState('');
  const [cat, setCat] = useState('');
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const requestVersion = useRef(0);

  const reload = useCallback(async () => {
    const version = ++requestVersion.current;
    setLoading(true);
    setError('');
    try {
      const result = await api.audit();
      if (version === requestVersion.current) setRows(Array.isArray(result) ? result : []);
    } catch (e) {
      if (version === requestVersion.current) setError(e.message || '审计记录读取失败');
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (active) reload();
    return () => { requestVersion.current += 1; };
  }, [active, reload]);

  // 8090 同款分类：订单 / 生产 / 物流 / 财务 / 库存，按 action 前缀粗分
  const catOf = action => {
    const a = String(action || '');
    if (/sales|order|commerce|sample/.test(a)) return '订单';
    if (/production|delivery|bom|factory/.test(a)) return '生产';
    if (/tracking|parcel|shipment|logistics/.test(a)) return '物流';
    if (/finance|payment|allocation|landed|fx|obligation/.test(a)) return '财务';
    if (/stock|warehouse|inventory|condition|adjust/.test(a)) return '库存';
    return '其他';
  };
  const catCounts = useMemo(() => {
    const map = { '': rows.length };
    for (const row of rows) { const c = catOf(row.action); map[c] = (map[c] || 0) + 1; }
    return map;
  }, [rows]);
  const filtered = useMemo(() => {
    const query = filter.trim().toLocaleLowerCase();
    return rows
      .filter(row => !cat || catOf(row.action) === cat)
      .filter(row => !query || [row.actor, row.action, row.target].some(value => String(value || '').toLocaleLowerCase().includes(query)));
  }, [rows, filter, cat]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visible = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  // 列表不携带变更全文（跨境传输太重），点「查看」时按 id 拉单条详情。
  const toggleExpand = async row => {
    if (expanded === row.id) { setExpanded(null); setDetail(null); return; }
    setExpanded(row.id); setDetail(null); setDetailLoading(true);
    const version = ++requestVersion.current;
    try { const d = await api.auditDetail(row.id); if (version === requestVersion.current) setDetail(d || { before: null, after: null }); }
    catch (e) { if (version === requestVersion.current) setDetail({ error: e.message || '详情读取失败' }); }
    finally { if (version === requestVersion.current) setDetailLoading(false); }
  };

  return <div className="card">
    <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
      <div><h2>操作审计</h2><span className="tag">最近 2000 条{rows.length>=2000?' · 已达上限':''}</span></div>
      <button type="button" className="btn" disabled={loading} onClick={reload}>{loading ? '正在刷新…' : '刷新'}</button>
    </div>
    <div className="row mb12">
      <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
        {['', '订单', '生产', '物流', '财务', '库存', '其他'].map(key => <button key={key || 'all'} type="button" className={'btn small' + (cat === key ? ' primary' : '')} onClick={() => { setCat(key); setPage(1); }}>{key || '全部'} {catCounts[key] || 0}</button>)}
      </div>
      <input type="search" value={filter} onChange={event => { setFilter(event.target.value); setPage(1); }} placeholder="按操作人、操作类型或对象筛选" aria-label="筛选操作审计" />
      <span className="hint">已加载 {rows.length} 条，筛选后 {filtered.length} 条</span>
    </div>
    {error && <p className="error-text" role="alert">审计记录读取失败：{error} <button type="button" className="btn small" disabled={loading} onClick={reload}>重试</button></p>}
    <div style={{ overflowX: 'auto' }}>
      <table className="table"><thead><tr><th>时间</th><th>操作人</th><th>操作类型</th><th>操作对象</th><th>变更详情</th></tr></thead>
        <tbody>{loading && !rows.length ? <tr><td colSpan={5} className="hint">正在读取审计记录…</td></tr>
          : !error && !visible.length ? <tr><td colSpan={5} className="hint">没有匹配的审计记录。</td></tr>
            : visible.map(row => <React.Fragment key={row.id}>
              <tr><td>{formatTime(row.at)}</td><td>{row.actor || '系统'}</td><td title={row.action || ''}>{actionLabel(row.action)}</td><td style={{ overflowWrap: 'anywhere' }}>{row.target || '—'}</td><td><button type="button" className="btn small" aria-expanded={expanded === row.id} onClick={() => toggleExpand(row)}>{expanded === row.id ? '收起' : (row.hasBefore || row.hasAfter ? '查看' : '详情')}</button></td></tr>
              {expanded === row.id && <tr><td colSpan={5}><div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))', gap: 12 }}>
                {detailLoading ? <div style={{ gridColumn: '1/-1' }} className="hint">加载详情中…</div>
                  : detail?.error ? <div style={{ gridColumn: '1/-1' }} className="error-text">详情读取失败：{detail.error}</div>
                  : <>
                    <div><strong>变更前</strong><pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: 360, overflow: 'auto', padding: 10, background: 'var(--hover)', marginTop: 6 }}>{jsonText(detail?.before)}</pre></div>
                    <div><strong>变更后</strong><pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: 360, overflow: 'auto', padding: 10, background: 'var(--hover)', marginTop: 6 }}>{jsonText(detail?.after)}</pre></div>
                  </>}
              </div></td></tr>}
            </React.Fragment>)}</tbody>
      </table>
    </div>
    <div className="row mt16" style={{ justifyContent: 'flex-end' }}>
      <button type="button" className="btn small" disabled={currentPage <= 1} onClick={() => setPage(value => value - 1)}>上一页</button>
      <span className="hint" />
      <button type="button" className="btn small" disabled={currentPage >= pageCount} onClick={() => setPage(value => value + 1)}>下一页</button>
    </div>
  </div>;
}
