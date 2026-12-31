import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const read=(p)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('static: no headers() in locale segment, root layouts, on-demand ISR',()=>{
  assert.equal(existsSync(new URL('../middleware.ts',import.meta.url)),false);
  assert.equal(existsSync(new URL('../src/app/layout.tsx',import.meta.url)),false);
  const layout=read('src/app/[locale]/layout.tsx');
  assert.match(layout,/RootHtml lang=\{locale\}/);
  assert.match(layout,/generateStaticParams\(\) \{\s*return \[\];/);
  assert.doesNotMatch(read('src/app/[locale]/not-found.tsx'),/next\/headers/);
  assert.match(read('src/app/[locale]/not-found.tsx'),/next\/root-params/);
  assert.doesNotMatch(read('src/app/robots.ts'),/force-dynamic/);
  // sitemap 例外：构建期后端不可达，静态烘焙会缺商品/CMS 且 loc 带 loopback，必须运行时生成
  assert.match(read('src/app/sitemap.ts'),/export const dynamic = 'force-dynamic'/);
  // searchParams 页保持动态，防静态化后 500/预览令牌被吞
  for(const p of ['page.tsx','brand/page.tsx','e-bikes/page.tsx','cart/page.tsx','search/page.tsx','test-ride/page.tsx','[...slug]/page.tsx'])
    assert.match(read('src/app/[locale]/'+p),/export const dynamic = 'force-dynamic'/,p);
});
test('hreflang: CMS/legal alternates match sitemap published locales',()=>{
  assert.match(read('src/app/[locale]/[...slug]/page.tsx'),/localeAlternates\(siteUrl, locale, suffix, \[locale, \.\.\.sitemapPages/);
  assert.match(read('src/app/[locale]/legal/[slug]/page.tsx'),/localeAlternates\(siteUrl, locale, `\/legal\//);
});
