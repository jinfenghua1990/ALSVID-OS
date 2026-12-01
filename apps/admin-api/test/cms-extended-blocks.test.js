'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { blockOf } = require('../cms');

test('CMS 5 previously unready blocks validate cleanly in blockOf', () => {
  const b1 = blockOf({ componentKey: 'productList', props: { heading: 'E-Bikes', kind: 'vehicle', limit: 6 } });
  assert.equal(b1.props.kind, 'vehicle');
  assert.equal(b1.props.limit, 6);
  assert.throws(() => blockOf({ componentKey: 'productList', props: { limit: 99 } }), /1-24/);

  const b2 = blockOf({ componentKey: 'productCategory', props: { heading: 'Kategorien', kind: 'all' } });
  assert.equal(b2.props.kind, 'all');

  const b3 = blockOf({ componentKey: 'promoBanner', props: { title: 'Spring Sale', theme: 'accent', buttonLabel: 'Shop', buttonHref: '/de/e-bikes' } });
  assert.equal(b3.props.theme, 'accent');

  const b4 = blockOf({ componentKey: 'pageHeader', props: { title: 'About ALSVID', align: 'center' } });
  assert.equal(b4.props.align, 'center');

  const b5 = blockOf({ componentKey: 'pageFooter', props: { heading: 'ALSVID', links: [{ label: 'E-Bikes', href: '/de/e-bikes' }], copyright: '© ALSVID' } });
  assert.equal(b5.props.links.length, 1);
  assert.throws(() => blockOf({ componentKey: 'pageFooter', props: { links: Array.from({ length: 9 }, (_, i) => ({ label: `L${i}`, href: '/' })) } }), /最多 8 项/);
});

test('Admin PALETTE_GROUPS has zero remaining ready: false and Storefront renders all 5 new blocks', () => {
  const mgrSrc = fs.readFileSync(path.join(__dirname, '..', '..', 'client', 'src', 'pages', 'CmsPageManager.jsx'), 'utf8');
  assert.equal(/ready:\s*false/.test(mgrSrc), false, 'CmsPageManager PALETTE_GROUPS should not contain ready: false');
  for (const key of ['productList', 'productCategory', 'promoBanner', 'pageHeader', 'pageFooter']) {
    assert.ok(mgrSrc.includes(`key: '${key}'`), `CmsPageManager missing ${key}`);
  }
  const sfSrc = fs.readFileSync(path.join(__dirname, '..', '..', 'storefront', 'src', 'components', 'cms-blocks.tsx'), 'utf8');
  for (const key of ['productList', 'productCategory', 'promoBanner', 'pageHeader', 'pageFooter']) {
    assert.ok(sfSrc.includes(`block.componentKey === '${key}'`), `storefront cms-blocks.tsx missing ${key}`);
  }
});
