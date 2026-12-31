'use strict';
// 素材上传类型表与校验：此前 asset-library 与 media-assets 各复制一份。
const CONTENT_TYPES = {
  'image/jpeg': { kind: 'image', max: 10 * 1024 * 1024 },
  'image/png': { kind: 'image', max: 10 * 1024 * 1024 },
  'image/webp': { kind: 'image', max: 10 * 1024 * 1024 },
  'image/avif': { kind: 'image', max: 10 * 1024 * 1024 },
  'video/mp4': { kind: 'video', max: 30 * 1024 * 1024 },
  'video/webm': { kind: 'video', max: 30 * 1024 * 1024 },
  'application/pdf': { kind: 'other', max: 10 * 1024 * 1024 },
};
function fail(message) { throw Object.assign(new Error(message), { statusCode: 400 }); }
// 返回类型定义；trustedHomeSvg 时额外放行 1MB 内 SVG（素材库原口径）。
function checkUpload(contentType, body, { trustedHomeSvg = false } = {}) {
  const type = CONTENT_TYPES[contentType] || (trustedHomeSvg && contentType === 'image/svg+xml' ? { kind: 'image', max: 1024 * 1024 } : null);
  if (!type) fail('不支持的文件类型，仅支持 JPG、PNG、WebP、AVIF、MP4、WebM 和 PDF');
  if (!Buffer.isBuffer(body) || !body.length) fail('请选择有效的素材文件');
  if (body.length > type.max) fail(`文件不能超过 ${Math.round(type.max / 1024 / 1024)} MB`);
  return type;
}
module.exports = { CONTENT_TYPES, checkUpload };
