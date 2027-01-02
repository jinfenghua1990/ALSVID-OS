import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const globals = read('src/app/globals.css').replaceAll('\r\n', '\n');
const brand = read('src/app/[locale]/brand/brand-view.tsx');
const brandPage = read('src/app/[locale]/brand/page.tsx');
const services = read('src/app/[locale]/services/services-view.tsx');
const dealers = read('src/app/[locale]/dealers/dealers-view.tsx');
const ride = read('src/components/test-ride-booking.tsx');
const ridePage = read('src/app/[locale]/test-ride/page.tsx');

test('brand: full-bleed photo hero, tile features, dark CTA, tech band', () => {
  assert.match(brandPage, /className="brand-page"/);
  assert.match(globals, /\.brand-page \.cms-blocks \.hero\{[^}]*min-height:min\(88svh,820px\)/);
  assert.match(globals, /home-media\/01a1dd2a-19f7-7e51-86c8-6cef96e056d2/);
  assert.match(globals, /\.brand-page \.cms-features \.product-copy\{background:var\(--tile\);border:0;border-radius:24px/);
  assert.match(globals, /\.brand-page \.cms-cta a\{[^}]*background:var\(--action\)/);
  assert.match(brand, /className="brand-hero" data-module-id="ALSVID-B01"/);
  assert.match(brand, /className="brand-tech" data-module-id="ALSVID-B04"/);
  assert.match(globals, /\.brand-tech__item\{border-top:2px solid var\(--action\)!important\}/);
  // 锚点与内容不变
  assert.match(brand, /id="design"/);
  assert.match(brand, /id="tech"/);
});

test('services: big title, anchor capsules, tiles, FAQ rows, honest empty states', () => {
  assert.match(services, /className="services-hero" data-module-id="ALSVID-S01"/);
  assert.match(services, /story-anchor-nav/);
  assert.match(services, /href="#product-support"/);
  assert.match(globals, /\.services-hero h1\{font-size:clamp\(48px,7vw,96px\)!important/);
  assert.match(globals, /\.svc-tile\{background:var\(--tile\)!important;border:0!important;border-radius:24px!important/);
  assert.match(globals, /\.svc-model-tab\[aria-pressed="true"\]\{background:var\(--ink\)!important/);
  assert.match(globals, /\.svc-faq-item\{border:0!important;border-radius:20px!important/);
  // 空态/未发布如实保留，不编造承诺
  assert.match(services, /t\.download/);
  assert.match(services, /c1Unavailable/);
  assert.match(services, /aria-expanded=\{isOpen\}/);
});

test('dealers: photo hero with existing dual CTA, tiles, search bar, empty state', () => {
  assert.match(dealers, /dealer-hero__photo/);
  assert.match(dealers, /href="#dealer-search">\{t\.btnFindDealer\}/);
  assert.match(dealers, /href="#dealer-partner">\{t\.btnBecomeDealer\}/);
  assert.match(globals, /\.dealer-hero\{min-height:min\(88svh,820px\)!important/);
  assert.match(globals, /home-media\/01a1dd2a-0370-7021-a8c3-24dd9028a8a4/);
  assert.match(globals, /\.dealer-store-tile\{background:var\(--tile\)!important/);
  assert.match(globals, /\.dealer-searchbar select,\.dealer-searchbar input\{min-height:56px/);
  // 申请/查询逻辑与空态不变
  assert.match(dealers, /\/api\/dealer-applications/);
  assert.match(dealers, /t\.noLocationsNotice/);
  assert.match(dealers, /data-module-id="ALSVID-D02"/);
});

test('test ride: big title, slot tiles with checked ring, tile form and empty state', () => {
  assert.match(ridePage, /test-ride-page/);
  assert.match(ride, /test-ride-hero/);
  assert.match(ride, /location-card tr-slot/);
  assert.match(globals, /\.tr-slot:has\(input:checked\)\{box-shadow:inset 0 0 0 2px var\(--ink\)\}/);
  assert.match(globals, /\.tr-form \.button\{background:var\(--action\)/);
  assert.match(globals, /\.tr-empty\{background:var\(--tile\);border:0;border-radius:24px/);
  // 预约/查询/取消逻辑不变
  assert.match(ride, /\/api\/public\/store-appointments\/book/);
  assert.match(ride, /t\.empty/);
});

test('story pages: scroll narrative is progressive enhancement only', () => {
  assert.match(globals, /@supports \(animation-timeline:view\(\)\)/);
  assert.match(globals, /@keyframes story-rise/);
  assert.match(globals, /prefers-reduced-motion:reduce\)\{\n  \.brand-page \.cms-features \.product-copy/);
});

test('dealers retest: Datenschutz consent defaults unchecked and gates submit', () => {
  // 默认未勾选，禁止预勾选
  assert.match(dealers, /const \[applyConsent, setApplyConsent\] = useState\(false\)/);
  assert.doesNotMatch(dealers, /setApplyConsent\] = useState\(true\)/);
  assert.match(dealers, /type="checkbox"\s+checked=\{applyConsent\}/);
  assert.match(dealers, /disabled=\{applyBusy \|\| !applyConsent\}/);
  assert.match(dealers, /if \(applyBusy \|\| applySuccess \|\| !applyConsent\) return/);
  // 同意随申请落库并链向 Datenschutz 页
  assert.match(dealers, /formMetadata: \{ partnershipType, locale, consent: true \}/);
  assert.match(dealers, /legal\/datenschutz/);
});

test('dealers retest: apply form auto-scrolls on expand and toggle label reflects state', () => {
  assert.match(dealers, /aria-expanded=\{showApplyForm\}/);
  assert.match(dealers, /aria-controls="dealer-apply-panel"/);
  assert.match(dealers, /showApplyForm \? t\.applyBtnClose : t\.applyBtn/);
  assert.match(dealers, /panel\.scrollIntoView\(\{ behavior: reduced \? 'auto' : 'smooth', block: 'start' \}\)/);
  assert.match(dealers, /id="dealer-apply-panel"\s+ref=\{applyPanelRef\}/);
});

test('dealers retest: search feedback, clear filters, country options from real locations', () => {
  // 结果计数与无结果回显搜索词
  assert.match(dealers, /t\.resultsCount\(filteredStores\.length\)/);
  assert.match(dealers, /t\.noResultFor\(searchQuery\.trim\(\)\)/);
  assert.match(dealers, /dealer-clear-filters/);
  assert.match(dealers, /setSearchQuery\(''\); setSelectedCountry\('ALL'\)/);
  assert.match(dealers, /className="dealer-search-clear"/);
  // 国家下拉按实际公开网点生成，不硬编码无网点国家
  assert.match(dealers, /countryOptions\.map\(\(code\) =>/);
  assert.doesNotMatch(dealers, /<option value="DE">/);
  assert.doesNotMatch(dealers, /<option value="AT">/);
});

test('test ride retest: manual refresh reports success and failure', () => {
  assert.match(ride, /onClick=\{\(\) => void refreshSlots\(true\)\}/);
  assert.match(ride, /t\.refreshDone\(result\.data\.length, time\)/);
  assert.match(ride, /setRefreshFeedback\(\{ ok: false, text: t\.refreshFailed \}\)/);
  assert.match(ride, /tr-refresh-feedback/);
  assert.match(ride, /aria-busy=\{refreshingSlots\}/);
  // 预约/取消后的内部刷新不冒充手动反馈
  assert.match(ride, /const refreshSlots = async \(manual = false\)/);
});
