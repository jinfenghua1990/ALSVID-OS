import test from 'node:test';
import assert from 'node:assert/strict';
import { homepageFocusAliases, pageModulePublicationState } from '../src/pages/design-module-registry.js';

test('H01-H04 定位只确认稳定模块 ID，不把旧 G03 序号猜成新模块', () => {
  for (const id of ['ALSVID-H01', 'ALSVID-H02', 'ALSVID-H03', 'ALSVID-H04']) {
    assert.deepEqual(homepageFocusAliases(id), [id]);
  }
});

test('没有正式发布记录时不显示线上生效', () => {
  assert.deepEqual(pageModulePublicationState(null), { label: '无发布记录（前台内容状态待核实）', dot: 'unknown' });
  assert.deepEqual(pageModulePublicationState({ id: 'page', publishedVersion: null }), { label: '未发布（无正式版本）', dot: 'idle' });
  assert.deepEqual(pageModulePublicationState({ id: 'page', publishedVersion: 3 }), { label: '已发布 v3', dot: 'active' });
});
