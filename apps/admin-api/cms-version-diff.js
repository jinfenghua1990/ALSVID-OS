'use strict';
const { isDeepStrictEqual } = require('node:util');

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function collectChanges(before, after, path, changes, moduleId) {
  if (isDeepStrictEqual(before, after)) return;
  if (isRecord(before) && isRecord(after)) {
    const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
    for (const key of [...keys].sort()) {
      collectChanges(Object.hasOwn(before, key) ? before[key] : undefined, Object.hasOwn(after, key) ? after[key] : undefined, [...path, key], changes, moduleId);
    }
    return;
  }
  changes.push({ path, before, after, ...(moduleId ? { moduleId } : {}) });
}

function compareCmsVersions(from, to) {
  const { blocks: oldBlocks, ...oldConfig } = from.snapshot || {};
  const { blocks: newBlocks, ...newConfig } = to.snapshot || {};
  const blocksBefore = new Map((Array.isArray(oldBlocks) ? oldBlocks : []).map(block => [block.id, block]));
  const blocksAfter = new Map((Array.isArray(newBlocks) ? newBlocks : []).map(block => [block.id, block]));
  const changes = [];
  collectChanges(oldConfig, newConfig, [], changes);
  collectChanges(from.seo || {}, to.seo || {}, ['seo'], changes);
  collectChanges([...blocksBefore.keys()], [...blocksAfter.keys()], ['blockOrder'], changes);

  for (const id of new Set([...blocksBefore.keys(), ...blocksAfter.keys()])) {
    const older = blocksBefore.get(id);
    const newer = blocksAfter.get(id);
    collectChanges(older, newer, ['blocks', id], changes, newer?.moduleId || older?.moduleId);
  }
  return { fromVersion: from.version, toVersion: to.version, changes };
}

module.exports = { compareCmsVersions };
