import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveCoreSpecifications } from '../src/lib/core-specifications.ts';

const weight = { code: 'weight', label: 'Weight', value: '0', unit: 'kg' };
const frame = { code: 'frame_material', label: 'Frame', value: 'Carbon fibre', unit: '' };
const road = { code: 'road_legal', label: 'Road legal', value: 'No', unit: '' };
const template = { performanceSpecs: [weight, frame], performanceSlots: [weight, null, frame, null], masterSpecs: [weight, frame, road] };

test('existing listings inherit the published configuration; overrides stay in their selected positions', () => {
  assert.deepEqual(resolveCoreSpecifications(template), [weight, frame]);
  assert.deepEqual(resolveCoreSpecifications(template, [null, 'road_legal', null, null]), [weight, road, frame]);
  assert.deepEqual(resolveCoreSpecifications(template, [null, 'weight', null, 'road_legal']), [weight, frame, road]);
});

test('missing explicit specs do not use inherited or stale values', () => {
  assert.deepEqual(resolveCoreSpecifications(template, ['removed', null, null, null]), [frame]);
  assert.deepEqual(resolveCoreSpecifications(null, ['weight', null, null, null]), []);
});
