import test from 'node:test';
import assert from 'node:assert/strict';
import { workspaceViewKey } from '../src/workspace-view-key.js';

test('同一装修模块在不同车型下使用独立工作页', () => {
  const base = { type: 'design-module-editor', moduleId: 'ALSVID-P02', locale: 'de' };
  assert.notEqual(
    workspaceViewKey('mall', { ...base, slug: 'a1-ultra' }),
    workspaceViewKey('mall', { ...base, slug: 'l1-pro' }),
  );
});

test('业务工作页仍按原有类型和记录 ID 稳定识别', () => {
  assert.equal(workspaceViewKey('product', { type: 'editor', id: 'vehicle-1' }), 'product:editor:vehicle-1');
});
