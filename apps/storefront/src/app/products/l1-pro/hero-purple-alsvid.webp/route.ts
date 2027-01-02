import { createHash } from 'node:crypto';
import { L1_PRO_HERO_PURPLE_ALSVID_WEBP_BASE64 } from './image-data';

// L1 Pro 紫 ALSVID 原图随仓库发布（见 image-data.ts 背景说明）：
// 素材库同图素材线上 404，首页/列表/详情/V2 四处引用统一改到本路由，
// 不再依赖素材库 visibility/status。路径与 public/products/l1-pro/*
// 同级，next/image localPatterns '/**' 放行，优化器可正常转码缩放。
const imageBytes = Buffer.from(L1_PRO_HERO_PURPLE_ALSVID_WEBP_BASE64, 'base64');
const etag = `"${createHash('md5').update(imageBytes).digest('hex')}"`;

export function GET(request: Request) {
  const ifNoneMatch = request.headers.get('if-none-match') || '';
  const headers = {
    'Content-Type': 'image/webp',
    // 与 next.config 对 /products/* 的缓存口径一致：一周强缓存 + SWR。
    'Cache-Control': 'public, max-age=604800, stale-while-revalidate=2592000',
    ETag: etag,
    'X-Content-Type-Options': 'nosniff',
  };
  if (ifNoneMatch.split(',').map((value) => value.trim().replace(/^W\//, '')).includes(etag)) {
    return new Response(null, { status: 304, headers });
  }
  return new Response(new Uint8Array(imageBytes), {
    headers: { ...headers, 'Content-Length': String(imageBytes.length) },
  });
}
