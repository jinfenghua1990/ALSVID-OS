import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dedupeSnapshotCss, prepareLayoutSnapshot, replaceSnapshotCharIcons, replaceSnapshotSceneImages, replaceSnapshotServiceClaim, snapshotAnchorColors } from './layout-snapshot.ts';

test('legacy snapshot keeps body, removes old shell and localizes links', () => {
  const html = '<header>old header</header><section data-home-carousel="true"><a href="https://www.alsvidbike.com/en/e-bikes">bikes</a><a href="https://www.alsvidbike.com/de/bikes#accessories">acc</a><a href="/de/service-locations">locs</a><a href="/de/explore/accessory-cup-holder">cup</a></section><footer>old footer</footer>';
  const result = prepareLayoutSnapshot(html, 'de');
  assert.ok(result.includes('data-module-id="ALSVID-H01"'));
  assert.ok(result.includes('href="/de/e-bikes"'));
  assert.ok(result.includes('href="/de/accessories"'));
  assert.ok(result.includes('href="/de/dealers"'));
  assert.ok(result.includes('href="/de/explore/cup-holder"'));
  assert.ok(!result.includes('old header'));
  assert.ok(!result.includes('old footer'));
});

test('legacy single-class link colors remain scoped to the snapshot', () => {
  const result = snapshotAnchorColors('.button{color:#fff;background:#000}.other{padding:1px}.link{color: red}');
  assert.equal(result, '.home-route-layout a.button{color:#fff}.home-route-layout a.link{color:red}');
});

test('dedupeSnapshotCss removes repeated top-level rules while keeping cascade order and media queries', () => {
  const input = '*{box-sizing:border-box;}.a{color:red;}*{box-sizing:border-box;}.b{color:blue;}.a{color:red;}@media (max-width:768px){.b{color:green;}}@media (max-width:768px){.b{color:green;}}';
  const result = dedupeSnapshotCss(input);
  assert.equal(result, '*{box-sizing:border-box;}.b{color:blue;}.a{color:red;}@media (max-width:768px){.b{color:green;}}');
});

test('snapshot char placeholder icons become inline SVG, battery before basket', () => {
  const html = '<div class="tech-icon">▣</div><div class="tech-icon">⌁</div><div class="visual">▣</div><div class="visual">◒</div><p>正文里的▣不替换</p>';
  const result = replaceSnapshotCharIcons(html);
  assert.ok(!result.includes('>▣<') && !result.includes('>⌁<') && !result.includes('>◒<'));
  assert.equal((result.match(/<svg/g) || []).length, 4);
  assert.ok(result.indexOf('M22 11v3') < result.indexOf('M8 9l3-5'));
  assert.ok(result.includes('正文里的▣不替换'));
});

test('snapshot service-centre claim becomes service & contact pointing at /services', () => {
  const de = '<a class="x" href="/de/dealers"><b>Servicestellen</b><span>Servicecenter in der Nähe finden</span></a><a href="/de/dealers">Händler</a>';
  const result = replaceSnapshotServiceClaim(de, 'de');
  assert.ok(result.includes('href="/de/services"'));
  assert.ok(result.includes('<b>Service &amp; Kontakt</b>'));
  assert.ok(!result.includes('Servicecenter in der Nähe'));
  assert.ok(result.includes('<a href="/de/dealers">Händler</a>'));
  const zh = '<a href="/zh/dealers" class="x"><b>服务网点</b><span>查找附近服务中心</span></a>';
  assert.ok(replaceSnapshotServiceClaim(zh, 'zh').includes('href="/zh/services"'));
  assert.equal(replaceSnapshotServiceClaim('<p>kein Treffer</p>', 'de'), '<p>kein Treffer</p>');
});

test('duplicate snapshot model section is stripped only when requested, nested sections balanced', () => {
  const html = '<section id="platforms" data-home-product-collection="true"><div>02 / Modellübersicht</div><section><p>nested</p></section><p>cards</p></section><section id="tech"><h2>Tech</h2></section>';
  const live = prepareLayoutSnapshot(html, 'de', { hideDuplicateModelSection: true });
  assert.ok(!live.includes('Modellübersicht') && !live.includes('nested') && !live.includes('cards'));
  assert.ok(live.includes('id="tech"'));
  const preview = prepareLayoutSnapshot(html, 'de');
  assert.ok(preview.includes('Modellübersicht'));
  const noDup = prepareLayoutSnapshot('<section id="tech">x</section>', 'de', { hideDuplicateModelSection: true });
  assert.ok(noDup.includes('id="tech"'));
});

test('snapshot scene concept bikes become A1 Ultra folding-bike KV images', () => {
  const html = '<img alt="Konzeptbild: Radfahren in der Stadt" src="/home/original/scene-city.webp"><img alt="Konzeptbild: Radreise" src="/home/original/scene-touring.webp">';
  const result = replaceSnapshotSceneImages(html);
  assert.ok(result.includes('src="/images/a1-ultra/a1-ultra-europe-street-kv-4k.jpg"'));
  assert.ok(result.includes('src="/images/a1-ultra/a1-ultra-tech-beam-kv-4k.jpg"'));
  assert.ok(!result.includes('scene-city') && !result.includes('scene-touring') && !result.includes('Konzeptbild'));
  assert.equal(replaceSnapshotSceneImages('<p>kein Treffer</p>'), '<p>kein Treffer</p>');
});
