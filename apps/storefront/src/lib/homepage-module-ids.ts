type HomepageBlock = { id: string; moduleId?: string; visible?: boolean };

const HOME_ORDER = new Map([
  ['ALSVID-H01', 0],
  ['ALSVID-H02', 1],
  ['ALSVID-H03', 2],
  ['ALSVID-H04', 3],
]);

function homeModuleId(block: HomepageBlock) {
  return HOME_ORDER.has(block.moduleId || '') ? block.moduleId : undefined;
}

export function homepageModuleIds(blocks: HomepageBlock[]) {
  const ids: Record<string, string> = {};
  for (const block of blocks) {
    if (block.visible === false) continue;
    const moduleId = homeModuleId(block);
    if (moduleId) ids[block.id] = moduleId;
  }
  return ids;
}

export function orderHomepageBlocks<T extends HomepageBlock>(blocks: T[]) {
  const ids = homepageModuleIds(blocks);
  return blocks
    .map((block, index) => ({ block, index, moduleId: ids[block.id] || homeModuleId(block) }))
    .sort((left, right) => {
      const leftOrder = HOME_ORDER.get(left.moduleId || '');
      const rightOrder = HOME_ORDER.get(right.moduleId || '');
      if (leftOrder !== undefined && rightOrder !== undefined && leftOrder !== rightOrder) return leftOrder - rightOrder;
      if (leftOrder !== undefined && rightOrder === undefined) return -1;
      if (leftOrder === undefined && rightOrder !== undefined) return 1;
      return left.index - right.index;
    })
    .map(({ block }) => block);
}
