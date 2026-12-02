import test from 'node:test';
import assert from 'node:assert/strict';
import { homepageModuleIdsForComponent, migrateHomepageH03Block, prepareHomepageModuleDraft, selectHomepageBlock } from '../src/pages/homepage-block-selection.js';

test('首页模块优先选择明确归属，不修改其他模块', () => {
  const blocks=[{id:'a',moduleId:'other',componentKey:'hero'},{id:'b',moduleId:'target',componentKey:'hero'}];
  assert.equal(selectHomepageBlock(blocks,'target',0,['hero']).block.id,'b');
  assert.deepEqual(selectHomepageBlock(blocks,'missing',0,['hero']),{block:null,ambiguous:false});
});
test('旧内容只有槽位和类型均唯一匹配才可编辑', () => {
  const old={id:'old',componentKey:'hero'};
  assert.equal(selectHomepageBlock([old],'target',0,['hero']).block,old);
  assert.equal(selectHomepageBlock([{id:'x',componentKey:'features'},old],'target',0,['hero']).ambiguous,true);
  assert.equal(selectHomepageBlock([old,{id:'second',componentKey:'hero'}],'target',0,['hero']).ambiguous,true);
  assert.equal(selectHomepageBlock([{...old,moduleId:'target'},{id:'x',moduleId:'target'}],'target',0,['hero']).ambiguous,true);
});

test('首页草稿中的 H03 保持为核心技术内容，不绑定车型对比', () => {
  const legacy = ['G03-01', 'G03-02', 'G03-03', 'G03-04', 'G03-05'].map(moduleId => ({
    id: moduleId,
    moduleId: `ALSVID-${moduleId}`,
    componentKey: 'hero',
    props: {},
  }));
  const vehicles = ['A1', 'L1', 'A1 Ultra', 'L1 PRO'].map(model => ({ model, productId: model }));
  const draft = prepareHomepageModuleDraft(legacy, vehicles, 'zh', () => 'generated');
  const technology = draft.find(block => block.moduleId === 'ALSVID-H03');
  assert.equal(technology.componentKey, 'features');
  assert.deepEqual(technology.bindings, {});
  assert.deepEqual(technology.props.items, []);
});

test('H03 旧组件转成核心技术草稿时保留隐藏原件', () => {
  const old = { id: 'comparison', moduleId: 'ALSVID-H03', componentKey: 'comparison', bindings: { productIds: ['bike'] }, props: { heading: '车型对比' } };
  const [technology, backup] = migrateHomepageH03Block(old, () => 'backup', 'en');
  assert.equal(technology.id, 'comparison');
  assert.equal(technology.componentKey, 'features');
  assert.equal(technology.props.heading, 'Core technology and product advantages');
  assert.deepEqual(technology.bindings, {});
  assert.equal(backup.id, 'backup');
  assert.equal(backup.moduleId, '');
  assert.equal(backup.visible, false);
  assert.deepEqual(backup.bindings, old.bindings);
});

test('三语迁移保留交互首屏身份和旧区块内容，且草稿 ID 唯一', () => {
  const legacy = Array.from({ length: 5 }, (_, index) => ({
    id: index === 0 ? 'b-home-a1-ultra' : `old-${index}`,
    moduleId: `ALSVID-G03-0${index + 1}`,
    componentKey: 'hero',
    props: { title: `legacy-${index}` },
  }));
  const vehicles = ['A1', 'L1', 'A1 Ultra', 'L1 PRO'].map(model => ({ model, productId: model }));
  for (const locale of ['de', 'en', 'zh']) {
    let sequence = 0;
    const draft = prepareHomepageModuleDraft(legacy, vehicles, locale, () => `new-${++sequence}`);
    const visible = draft.filter(block => block.visible !== false);
    assert.deepEqual(visible.map(block => block.moduleId), ['ALSVID-H01', 'ALSVID-H02', 'ALSVID-H03', 'ALSVID-H04']);
    assert.equal(visible[0].id, 'b-home-a1-ultra');
    assert.deepEqual(visible[1].bindings.productIds, ['A1 Ultra', 'L1 PRO', 'A1', 'L1']);
    assert.deepEqual(draft.filter(block => block.visible === false).map(block => block.props), legacy.map(block => block.props));
    assert.equal(new Set(draft.map(block => block.id)).size, draft.length);
  }
});
test('首页通用编辑器按组件类型提供稳定编号', () => {
  assert.deepEqual(homepageModuleIdsForComponent('hero'), ['ALSVID-H01', 'ALSVID-H04']);
  assert.deepEqual(homepageModuleIdsForComponent('productGallery'), ['ALSVID-H02']);
  assert.deepEqual(homepageModuleIdsForComponent('features'), ['ALSVID-H03']);
  assert.deepEqual(homepageModuleIdsForComponent('comparison'), []);
});
