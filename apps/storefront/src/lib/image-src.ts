// 站内图片走 Next 图片优化器生成响应式 srcSet：公开素材路由返回的是原图
// （详情 P04 的 PNG 单张 0.3–1.3MB），直接 <img src> 会让访客整段下载原图。
// 优化器只按宽度缩放、不裁切（object-fit 仍由 CSS 决定），且按 Accept 返回
// WebP/AVIF。仅处理站内相对路径；外部绝对地址与带查询串的预览地址原样返回，
// 避免绕过 localPatterns 或把审核 token 拼进优化器 URL。
// 256/384 是 Next 默认 imageSizes 里的缩略图档位，优化器同样接受。
const ALLOWED_WIDTHS = [256, 384, 640, 750, 828, 1080, 1200, 1920, 2048, 3840];

export function optimizedImageProps(
  url: string,
  widths: number[] = [828, 1200, 1920],
  sizes = '100vw',
): { src: string; srcSet?: string; sizes?: string } {
  const value = String(url || '');
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('?') || value.includes('#')) {
    return { src: value };
  }
  const usable = [...new Set(widths.filter((w) => ALLOWED_WIDTHS.includes(w)))].sort((a, b) => a - b);
  if (!usable.length) return { src: value };
  const variant = (w: number) => `/_next/image?url=${encodeURIComponent(value)}&w=${w}&q=75`;
  return {
    src: variant(usable[usable.length - 1]),
    srcSet: usable.map((w) => `${variant(w)} ${w}w`).join(', '),
    sizes,
  };
}
