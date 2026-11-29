export function isPrivateSitemapPath(path) {
  return String(path || '').split('/').filter(Boolean)[0]?.toLowerCase() === 'account';
}
