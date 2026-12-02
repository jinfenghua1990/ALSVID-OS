import test from 'node:test';
import assert from 'node:assert/strict';
import { homepageModuleIds, orderHomepageBlocks } from '../src/lib/homepage-module-ids.ts';

test('legacy G03 sequence IDs are not guessed to mean H01-H04 modules', () => {
  const blocks = [
    { id: 'scene', moduleId: 'ALSVID-G03-02' },
    { id: 'tech', moduleId: 'ALSVID-G03-03' },
    { id: 'models', moduleId: 'ALSVID-G03-04' },
    { id: 'story', moduleId: 'ALSVID-G03-05' },
  ];
  assert.deepEqual(homepageModuleIds(blocks), {});
});

test('canonical homepage blocks render in H01-H04 order and legacy blocks retain their order', () => {
  const blocks = [
    { id: 'story', moduleId: 'ALSVID-H04' },
    { id: 'tech', moduleId: 'ALSVID-H03' },
    { id: 'scene', moduleId: 'ALSVID-G03-02' },
    { id: 'models', moduleId: 'ALSVID-G03-04' },
    { id: 'hero', moduleId: 'ALSVID-H01' },
  ];
  assert.deepEqual(orderHomepageBlocks(blocks).map(block => block.id), ['hero', 'tech', 'story', 'scene', 'models']);
});

test('unassigned visible blocks stay unassigned and retain order', () => {
  const blocks = [
    { id: 'hidden', moduleId: 'ALSVID-G03-01', visible: false },
    { id: 'hero' },
    { id: 'models' },
  ];
  assert.deepEqual(homepageModuleIds(blocks), {});
  assert.deepEqual(orderHomepageBlocks(blocks).map(block => block.id), ['hidden', 'hero', 'models']);
});
