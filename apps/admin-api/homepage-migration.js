'use strict';

async function resolveHomepageMigration({ rawUrl, origin, getUser, issueToken }) {
  const url = new URL(rawUrl, 'http://local.invalid');
  const match = url.pathname.match(/^\/www(?:\/(zh|en|de))?\/?$/);
  if (!match) return null;
  let storefront;
  try {
    storefront = new URL(origin || '');
    if (!['http:', 'https:'].includes(storefront.protocol) || storefront.username || storefront.password
      || storefront.pathname !== '/' || storefront.search || storefront.hash) return { status: 503, message: '官网首页尚未配置商城前台地址，请联系管理员' };
  } catch (_) { return { status: 503, message: '官网首页尚未配置商城前台地址，请联系管理员' }; }
  const locale = match[1] || 'zh';
  if (url.searchParams.get('draft') === '1') {
    let user;
    try { user = await getUser(); } catch (_) { return { status: 503 }; }
    if (user?.role !== 'admin') return { status: 403 };
    const preview = issueToken({ locale });
    if (!preview) return { status: 503 };
    const destination = new URL('/api/preview', storefront);
    destination.searchParams.set('token', preview.token);
    destination.searchParams.set('locale', locale);
    return { status: 302, location: destination.toString() };
  }
  return { status: 302, location: `${storefront.origin}/${locale}${url.search}` };
}

async function handleHomepageMigration(req, reply, { origin, getUser, issueToken }) {
  const result = await resolveHomepageMigration({ rawUrl: req.raw.url, origin, getUser, issueToken });
  if (!result) return false;
  reply.header('Cache-Control', 'no-store').header('X-Robots-Tag', 'noindex, nofollow');
  if (result.status === 403) reply.code(403).send('仅管理员可预览装修草稿');
  else if (result.status === 503) reply.code(503).send(result.message || '预览未配置，请从装修工作台重试');
  else reply.header('Referrer-Policy', 'no-referrer').redirect(result.location, 302);
  return true;
}

module.exports = { resolveHomepageMigration, handleHomepageMigration };
