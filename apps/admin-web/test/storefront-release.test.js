import test from 'node:test';
import assert from 'node:assert/strict';
import { releaseNotice } from '../src/storefront-release.mjs';

test('direct publishing confirms only the callback, never page or preview acceptance', () => {
  const message = releaseNotice('已发布', { storefrontRevalidate: { ok: true, pageVerified: false } });
  assert.match(message, /缓存回调已确认/);
  assert.doesNotMatch(message, /审核通过|已上线|页面已更新/);
});
test('missing, skipped and failed refresh results remain visible after a successful write', () => {
  for (const [result, state] of [[undefined, '未确认'], [{ ok: 'false' }, '未确认'], [{ skipped: true, ok: true }, '已跳过'], [{ ok: false }, '失败']]) {
    const message = releaseNotice('已撤回', { storefrontRevalidate: result });
    assert.ok(message.includes('已撤回。前台缓存刷新' + state));
    assert.match(message, /旧内容/);
  }
});
