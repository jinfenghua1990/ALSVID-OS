'use strict';

// Fail before serving traffic if the CX23 deployment is missing core configuration.
function validateCx23Environment(env) {
  if (env.ALSVID_DATABASE_TARGET !== 'cx23') return;
  const required = ['DATABASE_URL', 'OBJECT_STORAGE_ENDPOINT', 'OBJECT_STORAGE_BUCKET', 'OBJECT_STORAGE_ACCESS_KEY', 'OBJECT_STORAGE_SECRET_KEY', 'ALSVID_STOREFRONT_ORIGIN', 'ALSVID_STOREFRONT_PUBLIC_ORIGIN', 'ALSVID_PUBLIC_ORIGINS'];
  const missing = required.filter(key => !String(env[key] || '').trim());
  if (missing.length) throw new Error(`CX23 configuration missing: ${missing.join(', ')}`);
  const placeholders = [...required, 'ALSVID_PREVIEW_SECRET', 'ALSVID_REVALIDATE_TOKEN'].filter(key => String(env[key] || '').includes('REPLACE'));
  if (placeholders.length) throw new Error(`CX23 configuration contains placeholders: ${placeholders.join(', ')}`);
  for (const [key, protocol] of [['OBJECT_STORAGE_ENDPOINT', 'https:'], ['ALSVID_STOREFRONT_PUBLIC_ORIGIN', 'https:']]) {
    let url;
    try { url = new URL(env[key]); } catch { throw new Error(`CX23 ${key} must be a valid HTTPS origin.`); }
    if (url.protocol !== protocol || url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw new Error(`CX23 ${key} must be a valid HTTPS origin.`);
  }
  if (Buffer.byteLength(String(env.ALSVID_PREVIEW_SECRET || '').trim()) < 32) throw new Error('CX23 ALSVID_PREVIEW_SECRET must be at least 32 bytes.');
  if (Buffer.byteLength(String(env.ALSVID_REVALIDATE_TOKEN || '').trim()) < 16) throw new Error('CX23 ALSVID_REVALIDATE_TOKEN must be at least 16 bytes.');
  if (env.ALSVID_LAYOUT_VERSION_STRICT !== '1') throw new Error('CX23 requires ALSVID_LAYOUT_VERSION_STRICT=1.');
}

module.exports = { validateCx23Environment };
