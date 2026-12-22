import test from 'node:test';
import assert from 'node:assert/strict';
import { isPrivateSitemapPath } from '../src/lib/sitemap-path-policy.mjs';

test('account routes are excluded from the public sitemap regardless of case or leading slash', () => {
  assert.equal(isPrivateSitemapPath('/account'), true);
  assert.equal(isPrivateSitemapPath('/account/addresses'), true);
  assert.equal(isPrivateSitemapPath('ACCOUNT/Orders'), true);
  assert.equal(isPrivateSitemapPath('/accounting'), false);
  assert.equal(isPrivateSitemapPath('/brand'), false);
});
