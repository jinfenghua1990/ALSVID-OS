import assert from 'node:assert/strict';
import test from 'node:test';
import { readTodoCount, todoStatus, pricingReadState, pricingCloudStatus } from '../src/pages/admin-load-state.js';

test('failed or invalid todo response is unknown, not an empty queue', () => {
  const states = ['pending'];
  for (const value of [{ status: 'rejected', reason: Error('503') }, { status: 'fulfilled', value: null }]) {
    const count = readTodoCount(value, states);
    assert.equal(count, null);
    assert.equal(todoStatus(count), '读取失败');
  }
  assert.equal(todoStatus(readTodoCount({ status: 'fulfilled', value: [] }, states)), '已清空');
  assert.equal(todoStatus(readTodoCount({ status: 'fulfilled', value: [{ status: 'pending' }] }, states)), '需处理');
});

test('only an explicit missing schema response reports migration 201 missing', () => {
  for (const value of [null, {}, { schemaReady: true }]) {
    assert.deepEqual(pricingCloudStatus(pricingReadState(value)), { label: '云端读取失败 · 本地暂存', canSave: false });
  }
  assert.deepEqual(pricingCloudStatus(pricingReadState({ schemaReady: false })), { label: '迁移 201 未应用 · 本地暂存', canSave: false });
  assert.deepEqual(pricingCloudStatus(pricingReadState({ schemaReady: true, revision: 0 })), { label: '可保存至云端 · 尚无共享配置', canSave: true });
  assert.deepEqual(pricingCloudStatus({ ...pricingReadState({ schemaReady: true, revision: 3 }), saving: true }), { label: '云端配置 · 修订 3', canSave: false });
});
