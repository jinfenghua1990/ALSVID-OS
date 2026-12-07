'use strict';

/**
 * 为管理后台与 API 应用层统一补充基础 HTTP 安全头及防抓取头。
 * 由于 CX23 仅更新应用容器镜像、不自动覆盖宿主机 Nginx 配置，
 * 将安全响应头直接下沉至 Fastify 层，确保每次 GHCR 部署即可生效。
 */
function shouldIndexRobots(url) {
  return url.startsWith('/api/public/') || url.startsWith('/api/catalog/products/');
}

function applyAdminSecurityHeaders(reply, request, networkPolicy) {
  const url = String(request?.raw?.url || request?.url || '');
  reply.header('X-Content-Type-Options', 'nosniff');
  reply.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  reply.header('X-Frame-Options', 'SAMEORIGIN');
  if (
    networkPolicy?.isPublicHost?.(request?.headers?.host) ||
    request?.headers?.['x-forwarded-proto'] === 'https'
  ) {
    reply.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  if (!shouldIndexRobots(url)) {
    reply.header('X-Robots-Tag', 'noindex, nofollow');
  }
}

function applyAdminStaticHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
}

module.exports = { applyAdminSecurityHeaders, applyAdminStaticHeaders };
