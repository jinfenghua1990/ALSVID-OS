import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareLayoutSnapshot, snapshotAnchorColors } from './layout-snapshot.ts';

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
