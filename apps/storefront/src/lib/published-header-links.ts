type NavLink = { label: string; href: string };

// Preserve the approved three destinations and their order. Published CMS labels
// apply only to those destinations, never to unrelated links or another language.
export function publishedHeaderLinks(defaults: NavLink[], configured: NavLink[] | undefined, locale: string): NavLink[] {
  const localizedPath = (href: string) => {
    if (typeof href !== 'string' || !href.startsWith('/') || href.startsWith('//')) return null;
    const clean = href.replace(/^\/www(?=\/)/, '').replace(/\/$/, '');
    const match = clean.match(/^\/(zh|en|de)(\/.*)$/);
    if (match && match[1] !== locale) return null;
    return match ? clean : '/' + locale + clean;
  };
  return defaults.map(item => {
    const label = configured?.find(link => localizedPath(link.href) === item.href && typeof link.label === 'string' && link.label.trim())?.label.trim();
    return { ...item, label: label || item.label };
  });
}
