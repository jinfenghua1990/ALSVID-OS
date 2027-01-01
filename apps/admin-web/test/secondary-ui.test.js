import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');
const secondary = read('../src/components/Secondary.jsx');
const support = read('../src/pages/SupportDeskPage.jsx');
const css = read('../src/admin-design.css');

test('统一组件：齿轮弹层默认收起、Esc/点外关闭、折叠默认收起', () => {
  assert.ok(secondary.includes('export function GearPanel'));
  assert.ok(secondary.includes('export function Fold'));
  assert.ok(secondary.includes("e.key === 'Escape'"));
  assert.ok(secondary.includes('aria-expanded={open}'));
  assert.ok(secondary.includes('defaultOpen = false'));
  for (const sel of ['.app .gear-btn', '.app .gear-panel', '.app .fold > summary', '.app .setting-row']) {
    assert.ok(css.includes(sel), `missing ${sel}`);
  }
});

test('客服台：留言板为主，飞书设置只在齿轮里，回调走 admin 域', () => {
  assert.ok(support.includes('support-board'));
  assert.ok(support.includes('<GearPanel label="飞书设置"'));
  assert.ok(support.indexOf('support-bar') < support.indexOf('support-board'));
  assert.ok(support.includes('https://admin.alsvidbike.com${f.callbackPath}'));
  assert.ok(!support.includes('https://www.alsvidbike.com'));
  // 旧占屏设置卡与长说明已移除
  for (const gone of ['飞书对接', '凭据走服务器环境变量', '访客咨询 → 飞书推送', '未配置时咨询只进客服台']) {
    assert.ok(!support.includes(gone), `verbose/settings block remains: ${gone}`);
  }
  // 主功能保留：筛选、回复、AI草稿、关闭、飞书测试
  for (const keep of ['supportReply', 'supportDraft', 'supportStatus', 'feishuTest', 'FILTERS']) {
    assert.ok(support.includes(keep), `missing ${keep}`);
  }
  // 低频服务申请收折叠
  assert.ok(support.includes('<Fold title="门户服务申请"'));
});

test('全 Admin：设置/低频收齿轮折叠，主任务在前', () => {
  const page = n => read(`../src/pages/${n}`);
  // 经销订货：订单表在应收对账折叠之前
  const orders = page('DealerOrdersAdmin.jsx');
  assert.ok(orders.indexOf('ck-grid') < orders.indexOf('<Fold title="经销商应收对账"'));
  // 经销企业长卷：企业档案展开，关联/价格/素材/权益折叠
  const companies = page('DealerCompaniesAdmin.jsx');
  for (const t of ['账号与企业关联', '专属价格', '素材与消息', '权益管理']) {
    assert.ok(companies.includes(`<Fold title="${t}">`), t);
  }
  // 售后详情：完成动作在保修判定折叠之前，次级面板全折叠
  const service = page('ServicePage.jsx');
  assert.ok(service.indexOf('CompleteRepair') < service.indexOf('<Fold title="保修判定">') || service.indexOf('complete-') < service.indexOf('<Fold title="保修判定">'));
  for (const t of ['关联维修记录', '保修资料', '实际装车明细', '更换履历', '领退料', '报价与收款', '旧件回收']) {
    assert.ok(service.includes(`<Fold title="${t}"`), t);
  }
  // 财务六个登记表单折叠
  assert.equal((page('FinancePage.jsx').match(/<Fold title="＋ /g) || []).length, 6);
  // 门户：开通账号折叠、无重复统计卡、有待审默认车辆授权
  const portal = page('PortalAdminPage.jsx');
  assert.ok(portal.includes('<Fold title="＋ 开通门户账号">'));
  assert.ok(!portal.includes('padmin-stats'));
  assert.ok(portal.includes("setTab('vehicles')"));
  // 支付：P1/P2 折叠；备份：政策进齿轮、历史折叠
  assert.ok(page('PaymentProviders.jsx').includes('<Fold title="后续支付方式（P1 / P2）"'));
  const backup = page('BackupCenterPage.jsx');
  assert.ok(backup.includes('<GearPanel label="备份目标政策（未验证）">'));
  assert.ok(backup.includes('<Fold title="最近备份记录"'));
  assert.ok(!backup.includes('backup-policy'));
  // 技术支持新增、经销对账、台账导出、规则三区块、仓储流水、SEO 同步记录
  assert.ok(page('TechSupportPage.jsx').includes('<Fold title="＋ 新增条目">'));
  assert.ok(page('DealerExtras.jsx').includes('<Fold title="经销商对账 / 复购"'));
  assert.ok(page('ModuleLedger.jsx').includes('<GearPanel label="台账工具">'));
  assert.ok(page('RulesApiPage.jsx').includes('<Fold title="接口清单"'));
  assert.ok(!page('WarehouseLogisticsPage.jsx').includes('单据流水'));
  assert.ok(page('WarehouseLogisticsPage.jsx').includes('<GearPanel label="导出">'));
  assert.ok(page('ShopOverview.jsx').includes('<Fold title="商品状态"'));
  assert.ok(!page('ShopOverview.jsx').includes('常用入口'));
  assert.ok(page('SeoTrafficCenter.jsx').includes('<GearPanel label="数据源"'));
  assert.ok(page('FinanceReports.jsx').includes('<Fold title="逾期未结">'));
  assert.ok(page('StocktakePage.jsx').includes('<Fold title="实盘记录"'));
  assert.ok(page('SalesOrderPage.jsx').includes('<summary>库存过账流水</summary>'));
  assert.ok(page('SeoTrafficCenter.jsx').includes('<Fold title="最近数据源同步记录"'));
  // 服务申请统计卡去重、工作台业务范围卡删除
  assert.ok(!page('ServiceRequestsAdmin.jsx').includes('padmin-stats'));
  assert.ok(!page('WorkbenchPage.jsx').includes('业务范围'));
});

test('逐页清单：采购抽屉、市场未通折叠、装修工具栏瘦身、页签上限', () => {
  const page = n => read(`../src/pages/${n}`);
  const procurement = page('ProcurementPage.jsx');
  assert.ok(procurement.includes('<DrawerForm label="＋ 新建询价"'));
  assert.ok(procurement.includes('<DrawerForm label="＋ 新建采购单"'));
  assert.ok(procurement.indexOf('＋ 新建询价') < procurement.indexOf('<h3>采购单</h3>'));
  assert.ok(secondary.includes('export function DrawerForm'));
  const marketing = page('MarketingModules.jsx');
  assert.ok(marketing.includes('<Fold title="未通电规划"'));
  assert.ok(marketing.indexOf('UtmBuilderCard') < marketing.indexOf('未通电规划') || marketing.indexOf('<UtmBuilderCard />') < marketing.indexOf('<Fold title="未通电规划"'));
  assert.ok(page('MarketingCenterPage.jsx').includes('<Fold title="未通电规划"'));
  const builder = page('StorefrontBuilderAdmin.jsx');
  assert.ok(builder.includes('aria-label="更多工具">⚙</summary>'));
  assert.ok(builder.indexOf('storefront-editor__menuitems') < builder.indexOf('onClick={loadDraft}'));
  assert.ok(builder.includes('>发布</button>'));
  const app = read('../src/App.jsx');
  assert.ok(app.includes('const MAX_WORKSPACES = 8'));
  assert.ok(app.includes('capWorkspaces(dedupeWorkspaces(next, activeViewKey), activeViewKey, dirtyWorkspaces)'));
  assert.ok(app.includes('closeOtherWorkspaces'));
  assert.ok(page('FinanceReports.jsx').includes('<Fold title="期间软锁 / 导出">'));
});
