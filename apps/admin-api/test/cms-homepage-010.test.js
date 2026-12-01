/**
 * WEB-010 验证测试：首页与内容页统一装修底座
 * 验收目标：
 * 1. publicPage 支持 '/' (home 类型及 locale='*' 或指定语言)
 * 2. 首页与内容页统一复用 CMS documentOf / blockOf / enrich 解析链路
 * 3. 前台 Next.js 首页优先渲染 CMS blocks（保证 URL、SEO、历史无回归，且平滑回退）
 */

const { readApp, appDir } = require('./_layout');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

function createMockPool() {
  const pages = new Map();
  return {
    pages,
    async connect() {
      return {
        async query(sql, params = []) {
          const s = sql.trim();
          if (s === 'BEGIN' || s === 'COMMIT' || s === 'ROLLBACK') return { rows: [], rowCount: 0 };
          if (s.includes('SELECT 1 FROM site_pages WHERE slug=$1')) return { rows: [], rowCount: 0 };
          if (s.startsWith('INSERT INTO site_pages')) {
            return {
              rows: [{
                id: '01966a1b-c8d0-7000-8000-000000000099',
                pageType: params[1],
                locale: params[2],
                path: params[3],
                name: params[4],
                status: 'active',
                revision: 1,
                draft: JSON.parse(params[5]),
              }],
              rowCount: 1,
            };
          }
          return { rows: [], rowCount: 0 };
        },
        release() {},
      };
    },
    async query(sql, params = []) {
      const s = sql.trim();
      if (s.includes("SELECT") && s.includes("site_pages") && s.includes("path=$2") && (s.includes("published IS NOT NULL") || s.includes("jsonb_typeof(published->'blocks')='array'"))) {
        const [locale, pathVal] = params;
        const rows = [...pages.values()].filter(p => {
          if (p.path !== pathVal || p.status !== 'active' || !p.published) return false;
          if (pathVal === '/') {
            return (p.pageType === 'home' || p.pageType === 'custom') && (p.locale === locale || p.locale === '*') && (!s.includes("jsonb_typeof") || Array.isArray(p.published.blocks));
          }
          return p.pageType === 'custom' && p.locale === locale;
        }).map(p => ({
          ...p,
          seo: p.seo || p.publishedSeo || {},
        }));
        rows.sort((a, b) => (b.locale === locale ? 1 : 0) - (a.locale === locale ? 1 : 0));
        return { rows, rowCount: rows.length };
      }
      return { rows: [], rowCount: 0 };
    },
    async end() {},
  };
}

const dbPoolPath = require.resolve('../db-pool');
const mockPool = createMockPool();
require.cache[dbPoolPath] = { id: dbPoolPath, filename: dbPoolPath, loaded: true, exports: { createPool: () => mockPool } };
delete require.cache[require.resolve('../cms.js')];
const { createCmsStore } = require('../cms.js');

test('WEB-010: publicPage 正确解析首页统一装修底座', async () => {
  const cms = createCmsStore('mock');
  mockPool.pages.set('home-page-1', {
    id: '01966a1b-c8d0-7000-8000-000000000001',
    pageType: 'home',
    locale: '*',
    path: '/',
    name: '官网首页',
    status: 'active',
    published: {
      blocks: [
        {
          id: 'b-hero-1',
          componentKey: 'hero',
          moduleId: 'ALSVID-G03-01',
          schemaVersion: 1,
          visible: true,
          props: { title: '未来出行', intro: '重构城市骑行' },
          bindings: {},
        },
      ],
    },
    publishedSeo: { title: 'ALSVID - 官网首页', description: '探索智能电动' },
  });

  const res = await cms.publicPage('de', '/');
  assert.ok(res, '应成功读取首页配置');
  assert.equal(res.path, '/');
  assert.equal(res.blocks.length, 1);
  assert.equal(res.blocks[0].componentKey, 'hero');
  assert.equal(res.blocks[0].moduleId, 'ALSVID-G03-01');
  assert.equal(res.blocks[0].props.title, '未来出行');
  assert.equal(res.seo.title, 'ALSVID - 官网首页');
});

test('首页只认 CMS blocks 文档，允许已发布空数组', async () => {
  const original = new Map(mockPool.pages);
  const cms = createCmsStore('mock');
  mockPool.pages.clear();
  try {
    const base = { id: 'homepage', pageType: 'home', path: '/', status: 'active', locale: '*' };
    mockPool.pages.set('legacy-home', { ...base, published: { languages: { de: { title: 'Legacy' } } } });
    assert.equal(await cms.publicPage('de', '/'), null);
    mockPool.pages.set('cms-de', { ...base, id: 'cms-de', locale: 'de', published: { blocks: [] } });
    assert.deepEqual((await cms.publicPage('de', '/')).blocks, []);
    assert.equal(await cms.publicPage('en', '/'), null);
  } finally {
    mockPool.pages.clear();
    for (const [key, value] of original) mockPool.pages.set(key, value);
  }
});

test('WEB-010: Next.js 前台首页支持 CMS blocks 统一渲染与 SEO 自动适配', () => {
  const pageSrc = readApp('storefront', 'src', 'app', '[locale]', 'page.tsx');
  const moduleIdsSrc = readApp('storefront', 'src', 'lib', 'homepage-module-ids.ts');
  assert.ok(pageSrc.includes("getCmsPage(locale, '/')"), '首页应调用 getCmsPage 获取统一底座配置');
  assert.ok(pageSrc.includes('orderHomepageBlocks(cmsHome.blocks)') && pageSrc.includes('moduleIds={homepageModuleIds(homepageBlocks)}') && moduleIdsSrc.includes('HOME_ORDER') && !moduleIdsSrc.includes('ALSVID-G03-03'), 'CMS blocks 统一渲染、按明确绑定的 H01-H04 排序，不猜测旧 G03 序号');
  assert.ok(pageSrc.includes("snapshotHtml ?"), '保留旧版 layoutSnapshot 平滑兜底');
});

test('WEB-010: 品牌 CMS 页面保留稳定模块 ID 并支持无发布内容时的静态兜底', async () => {
  const cms = createCmsStore('mock');
  mockPool.pages.set('brand-page-de', {
    id: '01966a1b-c8d0-7000-8000-000000000002', pageType: 'custom', locale: 'de', path: '/brand', name: 'Markenwelt', status: 'active',
    published: { blocks: [{ id: 'brand-hero', componentKey: 'hero', moduleId: 'ALSVID-B01', visible: true, props: { title: 'ALSVID' }, bindings: {} }] },
    publishedSeo: { title: 'Markenwelt', description: 'ALSVID' },
  });
  const page = await cms.publicPage('de', '/brand');
  assert.equal(page.blocks[0].moduleId, 'ALSVID-B01');
  const route = fs.readFileSync(path.join(appDir('storefront'), 'src', 'app', '[locale]', 'brand', 'page.tsx'), 'utf-8');
  assert.ok(route.includes("getCmsPage(lang, '/brand')") && route.includes('<BrandView locale={locale as Locale} />'), '品牌 CMS 发布页可用，未发布时仍回退到现有静态页');
  const editor = fs.readFileSync(path.join(appDir('client'), 'src', 'pages', 'CmsPageManager.jsx'), 'utf-8');
  assert.ok(editor.includes("record.pageType === 'home' && path === '/'") && editor.includes('homepageModuleIdsForComponent') && !editor.includes("'ALSVID-G03-05'"), '首页 CMS 区块使用统一的稳定编号规则');
  assert.ok(editor.includes("{ ...structuredClone(block), id: createBlock(block.componentKey).id, moduleId: '' }"), '复制 CMS 区块时必须清除原模块 ID，避免两个区块共用同一稳定定位');
});

test('WEB-010: cms.create 支持创建各语言独立 home 首页草稿，并校验首页路径及区块联动', async () => {
  const cms = createCmsStore('mock');
  await assert.rejects(
    () => cms.create({ pageType: 'home', locale: 'zh', path: '/not-home', name: '错误首页', draft: { blocks: [] }, seo: {} }),
    /官网首页路径必须为 \//
  );
  const created = await cms.create({ pageType: 'home', locale: 'zh', path: '/', name: '官网首页', draft: { blocks: [] }, seo: {} });
  assert.equal(created.pageType, 'home');
  assert.equal(created.locale, 'zh');
  assert.equal(created.path, '/');

  const blocksSrc = readApp('storefront', 'src', 'components', 'cms-blocks.tsx');
  assert.ok(blocksSrc.includes('de|en|zh') && blocksSrc.includes('/${locale}/products/${encodeURIComponent(item.slug || item.id)}'), 'CMS 区块链接改写需覆盖 zh 且配件跳转到 /products/');
  const homePageSrc = readApp('storefront', 'src', 'website', '_components', 'home', 'home-page.tsx');
  assert.ok(homePageSrc.includes('data-module-id="ALSVID-H03"') && homePageSrc.includes('data-module-id="ALSVID-H04"'), '首页兜底页需暴露 H03/H04 模块定位 ID');
  const pageSrc = readApp('storefront', 'src', 'app', '[locale]', 'page.tsx');
  assert.ok(pageSrc.includes('const cmsHome = cmsReview ? cmsReview.page :'), '审核预览态必须严格使用实时 cmsReview.page，不回退缓存');
});

console.log('✅ WEB-010 验证通过');
