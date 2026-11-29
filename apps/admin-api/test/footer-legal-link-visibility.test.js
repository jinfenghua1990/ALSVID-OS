const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('footer hides unpublished legal links from fixed and CMS navigation', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'storefront', 'src', 'components', 'site-shell-frame.tsx'), 'utf8');
  assert.match(source, /getPublishedLegalPaths\(lang\)/);
  assert.doesNotMatch(source, /getCmsSitemap/);
  assert.match(source, /new Set\(legalPaths\)/);
  assert.match(source, /publishedLegalPaths\.has\(`\/legal\/\$\{match\[2\]\}`\)/);
  assert.match(source, /group => group\.links\.length > 0/);
  assert.match(source, /copy\.legal\.filter\(\(\[slug\]\) => publishedLegalPaths\.has\(`\/legal\/\$\{slug\}`\)\)/);
});
