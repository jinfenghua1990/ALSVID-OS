#!/usr/bin/env node
'use strict';

// 素材库 → 素材库 V2 数据整理脚本
//
// 背景：V2 页面的分类模型是「车型在前、用途在后」——
//   车型 = asset_links.target_id 指向 products（左侧产品树），
//   用途 = folder 最后一段（主图/透明底图/详情页/场景图/…，对应页面上的用途 TAB）。
// 所以本次迁移只做三件事：
//   1) 把产品素材的 folder 从「A1 Ultra/主图」这种旧格式，统一成 V2 认可的「原始素材/主图」；
//      —— 车型信息不丢，它本来就在 asset_links 里，V2 靠它挂到车型树下。
//   2) 把页面素材从「首页装修」这种无用途目录，按画面内容拆成「品牌资产/场景图」「品牌资产/透明底图」等。
//   3) 给一批「有车型归属但没有关联记录」的素材补 asset_links（FC1 那 6 张透明图 → A1 Ultra）。
//
// 安全策略：默认 dry-run，只打印将要发生的变更；加 --apply 才写入，
// 写入前先把变更前的整行快照落到 apps/admin-api/backups/ 下，出错可原样恢复。
//
// 用法：
//   DATABASE_URL='postgresql://…' node scripts/migrate-assets-to-v2.mjs
//   DATABASE_URL='postgresql://…' node scripts/migrate-assets-to-v2.mjs --apply

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

// 这是一个 .mjs（ESM）脚本，但 pg 装在 apps/admin-api/node_modules 下，用 createRequire 按 CommonJS 加载
const require = createRequire(import.meta.url);
const apiDir = fs.existsSync(new URL('../apps/admin-api/package.json', import.meta.url)) ? '../apps/admin-api' : '../server';
const { Client } = require(`${apiDir}/node_modules/pg`);
const { buildVehicleFolderMap } = require(`${apiDir}/asset-library`);
const HERE = path.dirname(fileURLToPath(import.meta.url));

const APPLY = process.argv.includes('--apply');
const SCHEMA = 'alsvid_v2';

// 用途 key → 目录里显示的中文（必须与 apps/admin-api/asset-library.js 的 USAGES 保持一致）
const USAGE_LABEL = {
  hero: '主图', detail: '详情页', scene: '场景图', transparent: '透明底图',
  technical: '技术图', part: '零部件', package: '包装', manual: '说明书', other: '其他',
};

// 旧目录最后一段 → 新用途
const FOLDER_TAIL_USAGE = {
  '主图': 'hero', '详情页': 'detail', '其他': 'other', '透明底图': 'transparent',
  '场景图': 'scene', '技术图': 'technical', '零部件': 'part', '包装': 'package', '说明书': 'manual',
};

// 页面素材按画面内容手工判定用途（共 22 张，逐张确认，不按文件名瞎猜）
const PAGE_ASSET_USAGE = {
  // 首页装修
  'alsvid-a1-ultra-europe-street-kv.jpg': 'scene',
  'alsvid-a1-ultra-studio-kv.jpg': 'hero',
  'alsvid-a1-ultra-tech-beam-kv.jpg': 'scene',
  'alsvid-a1-ultra-folded-transparent.png': 'transparent',
  'alsvid-a1-ultra-side-transparent.png': 'transparent',
  'alsvid-europe-street-lifestyle-kv.jpg': 'scene',
  'alsvid-folding-ebike-square-kv.jpg': 'scene',
  'alsvid-industrial-tech-design-kv.jpg': 'scene',
  'alsvid-bike-motion.svg': 'other',
  'cup-holder-black.webp': 'part',
  'fc1-poster-clean.png': 'hero',
  'fc1-product.webp': 'hero',
  'reference-side.jpg': 'other',
  'retouched-side.webp': 'hero',
  'scene-city.webp': 'scene',
  'scene-fat-tire.webp': 'scene',
  'scene-touring.webp': 'scene',
  'side-studio-1536.webp': 'hero',
  // fc1-transparent：A1 Ultra 同款部件的去底图（与 A1 Ultra/详情页 那 6 张白底图一一对应）
  // 暂按「页面素材 / 透明底图」处理，不自动挂车型 —— "fc1" 也可能是初代 A1，需业务确认后再补关联。
  'dnm-rear-air-shock-transparent-v3.png': 'transparent',
  'folded-transparent-v3.png': 'transparent',
  'handlebar-display-transparent-v3.png': 'transparent',
  'hidden-carbon-front-suspension-transparent-v3.png': 'transparent',
  'rear-three-quarter-transparent-v3.png': 'transparent',
  'shimano-chain-drivetrain-transparent-v3.png': 'transparent',
  // A1 Ultra 4K 组
  'a1-ultra-europe-street-kv-4k.jpg': 'scene',
  'a1-ultra-side-transparent-4k.png': 'transparent',
  'a1-ultra-studio-kv-4k.jpg': 'hero',
  'a1-ultra-tech-beam-kv-4k.jpg': 'scene',
};

// 有明确车型归属、但库里没有关联记录的素材：补 link。
// 目前留空：fc1-transparent 那 6 张看起来像 A1 Ultra 同款部件，但 "fc1" 前缀也可能指初代 A1，
// 没有业务确认前不自动挂车型，避免把图挂错车。
const LINK_BY_FILE = {};

function targetFolder(category, usage, shared, vehicleRoot = '') {
  const label = USAGE_LABEL[usage] || USAGE_LABEL.other;
  if (shared) return `通用素材/${label}`;
  if (category === 'product') return vehicleRoot ? `${vehicleRoot}/${label}` : `原始素材/${label}`;
  if (category === 'page') return `品牌资产/${label}`;
  if (category === 'marketing') return `营销推广/${label}`;
  return `资质证书/${label}`;
}

function planFor(row, vehicleRoot = '') {
  const folder = String(row.folder || '');
  const file = String(row.fileName || '');
  const tail = folder.split('/').filter(Boolean).pop() || '';

  // 证书：业务上就是资质文件，归到「其他」分类，目录保留「资质证书/」前缀便于人工查找
  if (folder.startsWith('证书') || folder.startsWith('资质证书')) {
    return { category: 'other', usage: 'other', folder: targetFolder('other', 'other', false), reason: '资质证书' };
  }

  // 页面素材（首页装修 / 4K 组 / fc1-transparent 之外的 page 分类）
  if (row.category === 'page') {
    // 新上传的素材已经是「品牌资产/用途」格式，用目录尾段兜底，避免把人工归好的又改回去
    const usage = PAGE_ASSET_USAGE[file] || FOLDER_TAIL_USAGE[tail];
    if (!usage) return null; // 未覆盖的文件名不猜，留给人工
    return { category: 'page', usage, folder: targetFolder('page', usage, false), reason: '页面素材按画面归类' };
  }

  // 产品素材：若已关联唯一正常整车，自动归入「<车型>/<用途>」（如 A1/主图）
  if (row.category === 'product') {
    const usage = FOLDER_TAIL_USAGE[tail] || (folder.includes('透明') ? 'transparent' : '') || 'other';
    return {
      category: 'product',
      usage,
      folder: targetFolder('product', usage, false, vehicleRoot),
      reason: vehicleRoot ? `正常整车目录归类 (${vehicleRoot})` : '产品素材用途归一',
    };
  }

  // 其他分类：只把用途写进目录，分类不动
  const usage = FOLDER_TAIL_USAGE[tail] || 'other';
  return { category: row.category, usage, folder: targetFolder(row.category, usage, false), reason: '分类保持' };
}

(async () => {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('缺少 DATABASE_URL');
    process.exit(1);
  }
  const client = new Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
  await client.connect();
  await client.query(`SET search_path=${SCHEMA}`);

  const assets = (await client.query(
    `SELECT id::text AS id, folder, category, kind, label, file_name AS "fileName", tags
       FROM media_assets ORDER BY folder, file_name`
  )).rows;

  const activeVehicles = (await client.query(
    `SELECT id::text AS id, name, model FROM products WHERE kind='vehicle' AND deleted_at IS NULL AND status='启用' ORDER BY name, id`
  )).rows;
  const vehicleFolderMap = buildVehicleFolderMap(activeVehicles);
  const a1Ultra = activeVehicles.find(p => /A1 Ultra/i.test(p.name));

  const links = (await client.query(
    `SELECT asset_id::text AS "assetId", target_type AS "targetType", target_id AS "targetId", role, channel
       FROM asset_links`
  )).rows;
  const linksByAsset = new Map();
  for (const link of links) {
    if (!linksByAsset.has(link.assetId)) linksByAsset.set(link.assetId, []);
    linksByAsset.get(link.assetId).push(link);
  }

  const changes = [];
  const skipped = [];
  const newLinks = [];

  for (const row of assets) {
    const assetLinks = linksByAsset.get(row.id) || [];
    const productLinks = assetLinks.filter(l => l.targetType === 'product');
    const vehicleIds = [...new Set(productLinks.map(l => l.targetId).filter(id => vehicleFolderMap.has(id)))];
    const vehicleRoot = vehicleIds.length === 1 ? vehicleFolderMap.get(vehicleIds[0]) : '';
    const plan = planFor(row, vehicleRoot);
    if (!plan) { skipped.push(row); continue; }

    // 补关联：只对明确写死映射的文件做，且库里确实一条产品关联都没有
    const wantVehicle = LINK_BY_FILE[row.fileName];
    if (wantVehicle && productLinks.length === 0) {
      if (!a1Ultra) throw new Error('库里找不到 A1 Ultra 产品，无法补关联');
      newLinks.push({
        assetId: row.id,
        fileName: row.fileName,
        targetType: 'product',
        targetId: a1Ultra.id,
        role: 'gallery',
        channel: 'product',
        note: `补关联到「${a1Ultra.name}」`,
      });
    }

    const folderChanged = plan.folder !== row.folder;
    const categoryChanged = plan.category !== row.category;
    if (!folderChanged && !categoryChanged) continue;

    changes.push({
      id: row.id,
      fileName: row.fileName,
      label: row.label,
      before: { category: row.category, folder: row.folder },
      after: { category: plan.category, folder: plan.folder },
      usage: plan.usage,
      reason: plan.reason,
      productLinks: productLinks.length,
    });
  }

  console.log(`素材总数 ${assets.length}｜待改 ${changes.length}｜未覆盖跳过 ${skipped.length}｜补关联 ${newLinks.length}`);
  console.log('');

  const byTarget = new Map();
  for (const item of changes) {
    const key = `${item.before.folder} → ${item.after.folder}`;
    byTarget.set(key, (byTarget.get(key) || 0) + 1);
  }
  console.log('=== 目录变更汇总 ===');
  for (const [key, count] of [...byTarget.entries()].sort()) console.log(String(count).padStart(3), key);

  console.log('\n=== 明细 ===');
  for (const item of changes) {
    console.log(`${item.fileName}\n    ${item.before.category} / ${item.before.folder}  →  ${item.after.category} / ${item.after.folder}   (${item.reason}，现有产品关联 ${item.productLinks})`);
  }

  if (newLinks.length) {
    console.log('\n=== 补关联 ===');
    for (const link of newLinks) console.log(`${link.fileName} → ${link.note}`);
  }

  if (skipped.length) {
    console.log('\n=== 未覆盖（保持原样，需人工判定）===');
    for (const row of skipped) console.log(`${row.fileName}  [${row.category}] ${row.folder}`);
  }

  if (!APPLY) {
    console.log('\n以上为 dry-run。确认无误后加 --apply 写入。');
    await client.end();
    return;
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupDir = path.join(HERE, '..', 'server', 'backups');
  fs.mkdirSync(backupDir, { recursive: true });
  const backupFile = path.join(backupDir, `assets-v2-migration-${stamp}.json`);
  fs.writeFileSync(backupFile, JSON.stringify({ stamp, changes, newLinks, skipped }, null, 2));
  console.log(`\n备份已写入 ${backupFile}`);

  const actor = 'migration:assets-v2';
  try {
    await client.query('BEGIN');
    for (const item of changes) {
      await client.query(
        `UPDATE media_assets SET category=$2, folder=$3, updated_at=now() WHERE id=$1`,
        [item.id, item.after.category, item.after.folder]
      );
      await client.query(
        `INSERT INTO audit_log(actor,action,target,before_json,after_json) VALUES($1,$2,$3,$4,$5)`,
        [actor, 'asset.v2-migrate', `assets/${item.id}`, JSON.stringify(item.before), JSON.stringify(item.after)]
      );
    }
    const linked = [];
    for (const link of newLinks) {
      const exists = await client.query(
        `SELECT 1 FROM asset_links WHERE asset_id=$1 AND target_type=$2 AND target_id=$3 AND role=$4 AND channel=$5`,
        [link.assetId, link.targetType, link.targetId, link.role, link.channel]
      );
      if (exists.rowCount) continue;
      const row = (await client.query(
        `INSERT INTO asset_links(asset_id,target_type,target_id,role,channel,sort_order,created_by)
         VALUES($1,$2,$3,$4,$5,0,$6) RETURNING id::text AS id`,
        [link.assetId, link.targetType, link.targetId, link.role, link.channel, actor]
      )).rows[0];
      linked.push({ ...link, linkId: row.id });
      await client.query(
        `INSERT INTO audit_log(actor,action,target,before_json,after_json) VALUES($1,$2,$3,$4,$5)`,
        [actor, 'asset.link', `assets/${link.assetId}`, null, JSON.stringify({ targetType: link.targetType, targetId: link.targetId, role: link.role, channel: link.channel })]
      );
    }
    await client.query('COMMIT');
    console.log(`已提交：更新 ${changes.length} 条素材，新增 ${linked.length} 条关联。`);
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('写入失败，已回滚：', error.message);
    process.exitCode = 1;
  } finally {
    await client.end();
  }
})().catch(error => {
  console.error(error.stack || error.message);
  process.exit(1);
});
