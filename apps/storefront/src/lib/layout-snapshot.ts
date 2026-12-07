import type { Locale } from './alsvid-api';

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

// 注入前的唯一入口：剥外壳 + 链接本地化。
export function prepareLayoutSnapshot(html: string, locale: Locale): string {
  if (!html) return '';
  return localizeSnapshotLinks(stripSiteChrome(html), locale)
    .replace(/<section\b(?=[^>]*\bdata-home-carousel="true")[^>]*>/i, tag => addModuleId(tag, 'ALSVID-H01'))
    .replace(/<section\b(?=[^>]*\bid="folding")[^>]*>/i, tag => addModuleId(tag, 'ALSVID-G03-02'))
    .replace(/<section\b(?=[^>]*\bid="platforms")[^>]*>/i, tag => addModuleId(tag, 'ALSVID-H02'))
    .replace(/<section\b(?=[^>]*\bid="tech")[^>]*>/i, tag => addModuleId(tag, 'ALSVID-H03'))
    .replace(/<section\b(?=[^>]*\bid="about")[^>]*>/i, tag => addModuleId(tag, 'ALSVID-H04'));
}

function addModuleId(tag: string, id: string): string {
  return /\bdata-module-id\s*=/.test(tag) ? tag : tag.replace(/>$/, ` data-module-id="${id}">`);
}
