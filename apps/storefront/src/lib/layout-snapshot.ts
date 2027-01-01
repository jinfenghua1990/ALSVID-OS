import type { Locale } from './alsvid-api';

// 与 lib/image-src.ts 的 optimizedImageProps 同口径的优化器 URL 拼法；
// 本文件被 node 单测直接以 strip-types 导入，相对导入带扩展名会与
// tsconfig 冲突，故在此内联这几行而不是跨文件导入。
function snapshotImageProps(src: string): { src: string; srcSet: string; sizes: string } {
  const widths = [640, 828, 1200, 1920];
  const variant = (w: number) => `/_next/image?url=${encodeURIComponent(src)}&w=${w}&q=75`;
  return {
    src: variant(widths[widths.length - 1]),
    srcSet: widths.map((w) => `${variant(w)} ${w}w`).join(', '),
    sizes: '100vw',
  };
}

// 首页装修快照是「整页 HTML」：从旧站原样迁移过来，自带 <header> 与 <footer>。
// 布局层（app/[locale]/layout.tsx）已经统一提供头部和页脚，若把快照原样注入，
// 页面会出现两条导航栏、两个页脚，而且快照头部是 position:absolute 的覆盖层，
// 会紧贴在布局头部下沿，看起来像「多出来一条深色栏」。
// 因此注入前必须剥掉快照自带的站点外壳，只保留中间的内容区块。
const SITE_CHROME = /<(header|footer)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;

// 快照里的链接是发布时写死的线上绝对地址（实测 78/110 条），本地预览点一下就会
// 跳到 www.alsvidbike.com，且语言段固定为发布时的语言。这里统一改写为站内相对路径，
// 并把语言段对齐到当前 locale。
const PROD_HOST = /(?:https?:)?\/\/(?:www\.)?alsvidbike\.com/gi;

// Deduplicate exact identical top-level CSS statements (such as repeated GrapesJS reset blocks)
// while keeping the last occurrence of each statement so cascade precedence is preserved.
export function dedupeSnapshotCss(css: string): string {
  css = sanitizeSnapshotCss(css);
  if (!css) return '';
  const statements: string[] = [];
  let i = 0;
  let start = 0;
  let depth = 0;
  let quote = '';
  while (i < css.length) {
    const ch = css[i];
    if (quote) {
      if (ch === '\\') { i += 2; continue; }
      if (ch === quote) quote = '';
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; i++; continue; }
    if (ch === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      i = end === -1 ? css.length : end + 2;
      continue;
    }
    if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth = Math.max(0, depth - 1);
      if (depth === 0) {
        const chunk = css.slice(start, i + 1).trim();
        if (chunk) statements.push(chunk);
        start = i + 1;
      }
    } else if (ch === ';' && depth === 0) {
      const chunk = css.slice(start, i + 1).trim();
      if (chunk) statements.push(chunk);
      start = i + 1;
    }
    i++;
  }
  const rest = css.slice(start).trim();
  if (rest) statements.push(rest);
  const seen = new Set<string>();
  const kept: string[] = [];
  for (let idx = statements.length - 1; idx >= 0; idx--) {
    const stmt = statements[idx];
    if (seen.has(stmt)) continue;
    seen.add(stmt);
    kept.push(stmt);
  }
  kept.reverse();
  return kept.join('');
}

// Preserve the legacy layout's explicit link colors when the site shell sets
// a more specific inherited anchor color.
export function snapshotAnchorColors(css: string): string {
  const rules: string[] = [];
  for (const block of css.split('}')) {
    const match = /^\s*\.([A-Za-z0-9_-]+)\s*\{([\s\S]*)$/.exec(block);
    if (!match) continue;
    const color = /(?:^|;)\s*color\s*:\s*([^;}]+)/.exec(match[2]);
    if (color) rules.push(`.home-route-layout a.${match[1]}{color:${color[1].trim()}}`);
  }
  return rules.join('');
}

export function stripSiteChrome(html: string): string {
  return html.replace(SITE_CHROME, '');
}

export function localizeSnapshotLinks(html: string, locale: Locale): string {
  return html
    // 带语言段：…/de/xxx → /zh/xxx（顺序必须在裸域名规则之前）
    .replace(/(?:https?:)?\/\/(?:www\.)?alsvidbike\.com\/(?:de|en|zh)(?=[/?#"'])/gi, `/${locale}`)
    // 裸域名：…/xxx → /zh/xxx；…com" → /zh"
    .replace(PROD_HOST, `/${locale}`)
    // 将历史快照内仍残留的旧路径直接对齐至规范落地页，减少站内 308 跳转损耗
    .replace(/(["'])\/(de|en|zh)\/bikes#accessories\1/gi, '$1/$2/accessories$1')
    .replace(/(["'])\/(de|en|zh)\/bikes(?=[#?"'])/gi, '$1/$2/e-bikes')
    .replace(/(["'])\/(de|en|zh)\/service-locations(?=[#?"'])/gi, '$1/$2/dealers')
    .replace(/(["'])\/(de|en|zh)\/explore\/accessory-cup-holder(?=[#?"'])/gi, '$1/$2/explore/cup-holder');
}

// 旧快照里技术/配件卡片用字符占位图标（▣⌁◇◒ 等），注入前换成内联 SVG 线条图标，
// 与首页装修的视觉语言一致。▣ 在快照中出现两次：先是电池、后是前车筐，按顺序区分。
const SNAPSHOT_ICON_PATHS: Record<string, string> = {
  battery: '<rect x="2" y="8" width="17" height="9" rx="2"/><path d="M22 11v3M6 11v3M10 11v3M14 11v3"/>',
  basket: '<path d="M4 9h16l-2 10a2 2 0 0 1-2 1.6H8A2 2 0 0 1 6 19L4 9Z"/><path d="M8 9l3-5M16 9l-3-5M8 13v3M12 13v3M16 13v3"/>',
  folding: '<path d="M4 18L10 6l4 8 6-6"/><circle cx="4" cy="18" r="2"/><circle cx="20" cy="8" r="2"/>',
  material: '<path d="M12 3l7 9-7 9-7-9 7-9Z"/><path d="M5 12h14M12 3l-3 9 3 9 3-9-3-9Z"/>',
  safety: '<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3Z"/><path d="M12 8v6M9 11h6"/>',
  rack: '<path d="M3 8h18M5 8v4M19 8v4M5 12h14"/><circle cx="7" cy="18" r="2.4"/><circle cx="17" cy="18" r="2.4"/>',
  mudguard: '<path d="M3 17a9 9 0 0 1 18 0"/><path d="M6 17a6 6 0 0 1 12 0"/><circle cx="12" cy="18" r="1.6"/>',
  light: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1"/>',
  parts: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/>',
};
const SNAPSHOT_CHAR_ICONS: Record<string, string> = {
  '⌁': 'folding', '◇': 'material', '＋': 'safety', '≋': 'rack',
  '◒': 'mudguard', '◉': 'light', '▰': 'parts',
};
function snapshotIconSvg(name: string): string {
  return `<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block">${SNAPSHOT_ICON_PATHS[name]}</svg>`;
}
export function replaceSnapshotCharIcons(html: string): string {
  let batterySeen = false;
  return html.replace(/>([▣⌁◇＋≋◒◉▰])</g, (_match, char: string) => {
    if (char === '▣') {
      const name = batterySeen ? 'basket' : 'battery';
      batterySeen = true;
      return `>${snapshotIconSvg(name)}<`;
    }
    return `>${snapshotIconSvg(SNAPSHOT_CHAR_ICONS[char])}<`;
  });
}

// 快照服务区仍有「附近服务中心」条目，但目前没有已发布网点（与服务页/经销商页
// 如实口径冲突）。注入前把该条目改指服务页并换如实文案；后台快照重新发布
// 修正后本替换自动失效（匹配不到原文即不动作）。
const SERVICE_CLAIMS: Record<Locale, { title: string; desc: string; newTitle: string; newDesc: string }> = {
  de: { title: 'Servicestellen', desc: 'Servicecenter in der Nähe finden', newTitle: 'Service &amp; Kontakt', newDesc: 'Support und Kontaktmöglichkeiten' },
  en: { title: 'Service locations', desc: 'Find a service centre nearby', newTitle: 'Service &amp; Contact', newDesc: 'Support and contact options' },
  zh: { title: '服务网点', desc: '查找附近服务中心', newTitle: '服务与支持', newDesc: '查看支持与联系方式' },
};
export function replaceSnapshotServiceClaim(html: string, locale: Locale): string {
  const claim = SERVICE_CLAIMS[locale];
  if (!claim) return html;
  const esc = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`<a\\b([^>]*)>(\\s*<b>${esc(claim.title)}</b>\\s*<span>${esc(claim.desc)}</span>\\s*)</a>`, 'g');
  return html.replace(pattern, (_match, attrs: string) => {
    const nextAttrs = /\bhref\s*=/.test(attrs)
      ? attrs.replace(/\bhref\s*=\s*(["'])[^"']*\1/, `href="/${locale}/services"`)
      : `${attrs} href="/${locale}/services"`;
    return `<a${nextAttrs}><b>${claim.newTitle}</b><span>${claim.newDesc}</span></a>`;
  });
}

// 快照自带「02 Modellübersicht」四车型区，与代码侧装修四车型区（ModelShowcase
// H02）重复并存。访客正式版保留装修版、注入前移除快照重复区；草稿/审核预览
// 不展示装修区，故预览时保留快照原样，避免运营审核时看不到自己发布的内容。
// 后台快照重新发布时删掉该区后本函数自动失效（匹配不到即不动作）。
function stripSection(html: string, startPattern: RegExp): string {
  const start = startPattern.exec(html);
  if (!start) return html;
  const tagPattern = /<\/?section\b[^>]*>/gi;
  tagPattern.lastIndex = start.index;
  let depth = 0;
  let match: RegExpExecArray | null;
  while ((match = tagPattern.exec(html)) !== null) {
    if (match[0].startsWith('</')) {
      depth--;
      if (depth === 0) return html.slice(0, start.index) + html.slice(match.index + match[0].length);
    } else if (!match[0].endsWith('/>')) {
      depth++;
    }
  }
  return html;
}

export function stripDuplicateModelSection(html: string): string {
  return stripSection(html, /<section\b[^>]*(?:\bdata-home-product-collection(?:\s*=\s*(?:"[^"]*"|'[^']*'))?|\bid\s*=\s*(?:"platforms"|'platforms'))[^>]*>/i);
}

// 首页只展示四款整车（H02）：快照自带的配件商品区（水壶架/车筐/货架等
// 六张商品卡）不再出现在访客首页，配件入口保留在导航与 /accessories 页。
// 草稿/审核预览保留快照原样供运营核对，与重复车型区同一口径。
// 三语快照的配件区标记不完全一致（英语版 class 在 id 前、哈希类名随发布
// 变化），故 id / data 属性 / *_accessories 类名任一命中即剥，且剥净全部
// 区块而非只剥第一个，避免某语言残留配件卡。
const ACCESSORY_SECTION = /<section\b[^>]*(?:\bid\s*=\s*(?:"accessories"|'accessories')|\bdata-home-accessory-collection(?:\s*=\s*(?:"[^"]*"|'[^']*'))?|\bclass\s*=\s*(?:"(?:[^"]*\s)?(?:[A-Za-z0-9_-]+_)?accessories(?:\s[^"]*)?"|'(?:[^']*\s)?(?:[A-Za-z0-9_-]+_)?accessories(?:\s[^']*)?'))[^>]*>/i;
export function stripHomepageAccessorySection(html: string): string {
  let next = html;
  for (;;) {
    const stripped = stripSection(next, ACCESSORY_SECTION);
    if (stripped === next) return next;
    next = stripped;
  }
}

// 访客正式版首页：装修首屏（H01）在快照上方，快照图片都在首屏之下。
// 快照自带 fetchpriority="high" 的整幅 KV 图会与首屏图抢带宽且重复下载
// （同一文件、不同 URL），注入前统一降为 lazy 并去掉高优先级；
// 草稿/审核预览不展示装修区，快照即整页，故不降级。
export function demoteSnapshotMedia(html: string): string {
  return html
    .replace(/<img\b[^>]*>/gi, (tag) => {
      let next = tag.replace(/\s+fetchpriority\s*=\s*(?:"[^"]*"|'[^']*')/gi, '');
      next = /\bloading\s*=/.test(next)
        ? next.replace(/\bloading\s*=\s*(?:"[^"]*"|'[^']*')/i, 'loading="lazy"')
        : next.replace(/<img\b/i, '<img loading="lazy"');
      if (!/\bdecoding\s*=/.test(next)) next = next.replace(/<img\b/i, '<img decoding="async"');
      // 快照图是原图直出（单张最高近 400KB，且与装修区同图重复下载）：
      // 站内光栅图改走图片优化器响应式档位；已有 srcset、SVG、外部地址不动。
      if (!/\bsrcset\s*=/i.test(next)) {
        const srcMatch = /\bsrc\s*=\s*(["'])(\/[^"']+)\1/i.exec(next);
        const src = srcMatch?.[2] || '';
        if (src && !src.startsWith('//') && !src.includes('?') && /\.(?:jpe?g|png|webp|avif)$/i.test(src)) {
          const props = snapshotImageProps(src);
          next = next.replace(srcMatch![0], `src="${props.src}" srcset="${props.srcSet}" sizes="${props.sizes}"`);
        }
      }
      return next;
    })
    .replace(/<video\b[^>]*>/gi, (tag) => {
      if (/\bautoplay\b/i.test(tag)) return tag;
      return /\bpreload\s*=/.test(tag)
        ? tag.replace(/\bpreload\s*=\s*(?:"[^"]*"|'[^']*')/i, 'preload="none"')
        : tag.replace(/<video\b/i, '<video preload="none"');
    });
}

// 快照场景图是大轮非折叠概念车，与四款车型都对不上。注入前换成 A1 Ultra
// 灰紫 KV 折叠车图（仓库 public 已有压缩版）；后台快照重新发布换图后，
// 本替换匹配不到旧路径即自动失效。加工版 WebP 上传素材库后可再换引用。
const SCENE_IMAGE_REPLACEMENTS: Record<string, string> = {
  '/home/original/scene-city.webp': '/images/a1-ultra/a1-ultra-europe-street-kv-4k.jpg',
  '/home/original/scene-touring.webp': '/images/a1-ultra/a1-ultra-tech-beam-kv-4k.jpg',
};
export function replaceSnapshotSceneImages(html: string): string {
  let next = html;
  for (const [from, to] of Object.entries(SCENE_IMAGE_REPLACEMENTS)) {
    next = next.split(from).join(to);
  }
  return next
    .replace(/alt="Konzeptbild: Radfahren in der Stadt"/g, 'alt="ALSVID A1 Ultra in der Stadt"')
    .replace(/alt="Konzeptbild: Radreise"/g, 'alt="ALSVID A1 Ultra"');
}

// 注入前的唯一入口：剥外壳 + 链接本地化 + 字符图标替换。
// 快照注入前白名单净化：去 script/iframe/object/embed/form、on* 事件属性、javascript: URL。
// 快照来源含旧站迁移与 AI 生成内容，不能假设永远干净。
export function sanitizeSnapshotHtml(html: string): string {
  return String(html || '')
    .replace(/<(script|iframe|object|embed|form|base|meta|link)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<(script|iframe|object|embed|form|base|meta|link)\b[^>]*\/?>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src|action)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1=$2#$2');
}
export function sanitizeSnapshotCss(css: string): string {
  return String(css || '').replace(/<\/style/gi, '').replace(/expression\s*\(/gi, '').replace(/url\s*\(\s*['"]?\s*javascript:/gi, 'url(');
}
export function prepareLayoutSnapshot(html: string, locale: Locale, options?: { hideDuplicateModelSection?: boolean }): string {
  if (!html) return '';
  // 场景图替换必须在 demoteSnapshotMedia 之前：降级会把 src 改写成优化器
  // URL（原路径被编码），之后就匹配不到旧场景图路径了。
  const sceneFixed = replaceSnapshotSceneImages(sanitizeSnapshotHtml(html));
  const deduped = options?.hideDuplicateModelSection ? stripHomepageAccessorySection(stripDuplicateModelSection(sceneFixed)) : sceneFixed;
  const prepared = options?.hideDuplicateModelSection ? demoteSnapshotMedia(deduped) : deduped;
  return replaceSnapshotServiceClaim(replaceSnapshotCharIcons(localizeSnapshotLinks(stripSiteChrome(prepared), locale)), locale)
    .replace(/<section\b(?=[^>]*\bdata-home-carousel="true")[^>]*>/i, tag => addModuleId(tag, 'ALSVID-H01'))
    .replace(/<section\b(?=[^>]*\bid="folding")[^>]*>/i, tag => addModuleId(tag, 'ALSVID-G03-02'))
    .replace(/<section\b(?=[^>]*\bid="platforms")[^>]*>/i, tag => addModuleId(tag, 'ALSVID-H02'))
    .replace(/<section\b(?=[^>]*\bid="tech")[^>]*>/i, tag => addModuleId(tag, 'ALSVID-H03'))
    .replace(/<section\b(?=[^>]*\bid="about")[^>]*>/i, tag => addModuleId(tag, 'ALSVID-H04'));
}

function addModuleId(tag: string, id: string): string {
  return /\bdata-module-id\s*=/.test(tag) ? tag : tag.replace(/>$/, ` data-module-id="${id}">`);
}
