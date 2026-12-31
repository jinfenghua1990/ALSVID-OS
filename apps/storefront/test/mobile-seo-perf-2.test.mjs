import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read=(p)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('mobile: global 16px form font, tap highlight, focus ring, fab clearance, 44px targets',()=>{
  const css=read('src/app/globals.css');
  assert.match(css,/input:not\(\[type="checkbox"\]\).*textarea\{font-size:16px!important\}/s);
  assert.match(css,/-webkit-tap-highlight-color:transparent/);
  assert.match(css,/text-size-adjust:100%/);
  assert.match(css,/input:focus-visible,select:focus-visible,textarea:focus-visible/);
  assert.match(css,/body\{padding-bottom:calc\(84px \+ env\(safe-area-inset-bottom/);
  assert.match(css,/\.support-consult__close\{width:44px;height:44px\}/);
  assert.match(css,/\.collection-chip\{min-height:44px\}/);
});
test('perf: hero optimized, gallery priority gated, cms priority only first',()=>{
  assert.match(read('src/components/immersive-scene.tsx'),/HeroVisualImage[\s\S]*optimizedImageProps\(src,\[828,1200,1920\],'100vw'\)/);
  const g=read('src/components/product-gallery.tsx');
  assert.match(g,/priority && active === 0/);
  assert.match(read('src/app/[locale]/e-bikes/[slug]/page.tsx'),/galleryPriority=\{!heroFirst\}/);
  const cms=read('src/components/cms-blocks.tsx');
  assert.match(cms,/priorityFirst = false/);assert.match(cms,/priority=\{priorityFirst && blockIndex === 0\}/);
  assert.doesNotMatch(read('src/app/[locale]/page.tsx'),/CmsBlocks[^>]*priorityFirst/);
});
test('seo: sitemap explore, og product/alternateLocale/twitter alt, themeColor',()=>{
  const sm=read('src/app/sitemap.ts');
  for(const m of ['fc1','fc2','l7','l8','cup-holder'])assert.ok(sm.includes(`'/explore/${m}'`),m);
  const seo=read('src/lib/seo.ts');
  assert.match(seo,/alternateLocale:/);assert.match(seo,/type\?: 'website' \| 'product'/);
  assert.match(seo,/images: \[\{ url: resolvedImage, alt:/);
  assert.match(read('src/app/[locale]/e-bikes/[slug]/page.tsx'),/type: 'product'/);
  assert.match(read('src/components/root-html.tsx'),/themeColor: '#111111'/);
});
