import type { Locale, ShellLink } from './alsvid-api';

function localizedLink(href: string, locale: Locale, legalPaths: ReadonlySet<string>) {
  if (/^https?:\/\//i.test(href)) return href;
  if (!href.startsWith('/') || href.startsWith('//') || /[\\\s]/.test(href)) return null;

  const url = new URL(href, 'https://alsvid.invalid');
  const pathname = url.pathname.replace(/^\/www(?=\/(?:de|en|zh)(?:\/|$))/, '').replace(/\/$/, '');
  const language = pathname.match(/^\/(de|en|zh)(?=\/|$)/)?.[1];
  if (language && language !== locale) return null;

  const path = language ? pathname.slice(language.length + 1) : pathname;
  if (path.startsWith('/legal/') && !legalPaths.has(path)) return null;
  return `/${locale}${path}${url.search}${url.hash}`;
}

export function publishedHeaderLinks(
  primary: ShellLink[],
  secondary: ShellLink[],
  configured: ShellLink[],
  locale: Locale,
  legalPaths: ReadonlySet<string>,
) {
  const entries = new Map<string, ShellLink>();
  const fixed = new Set([...primary, ...secondary].map(link => link.href));
  for (const link of configured) {
    const label = link.label.trim();
    const href = localizedLink(link.href, locale, legalPaths);
    if (!label || !href) continue;
    const path = href.split(/[?#]/, 1)[0];
    const key = fixed.has(path) ? path : href;
    if (!entries.has(key)) entries.set(key, { label, href });
  }
  return {
    primary: primary.map(link => entries.get(link.href) ?? link),
    secondary: [...secondary.map(link => entries.get(link.href) ?? link), ...[...entries].filter(([key]) => !fixed.has(key)).map(([, link]) => link)],
  };
}
