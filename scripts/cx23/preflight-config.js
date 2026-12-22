'use strict';

const fs = require('node:fs');

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk => { raw += chunk; });
process.stdin.on('end', () => {
  let config;
  try {
    config = JSON.parse(raw);
  } catch {
    process.stderr.write('FAIL: Compose did not produce valid JSON configuration\n');
    process.exitCode = 1;
    return;
  }

  let failed = false;
  const fail = message => {
    process.stderr.write(`FAIL: ${message}\n`);
    failed = true;
  };
  const pass = message => process.stdout.write(`PASS: ${message}\n`);
  const services = config.services || {};
  const requiredServices = ['postgres', 'admin', 'storefront', 'gateway', 'cloudflared', 'export', 'backup', 'restore'];
  for (const name of requiredServices) {
    if (!services[name]) fail(`missing ${name} service`);
  }
  const postgresProfiles = services.postgres?.profiles || [];
  if (postgresProfiles.length) fail('PostgreSQL must remain in the default Compose profile');
  for (const name of ['admin', 'storefront', 'gateway', 'cloudflared']) {
    if (!(services[name]?.profiles || []).includes('app')) fail(`${name} must remain gated behind the app profile for default Compose startup`);
  }

  for (const name of requiredServices) {
    const image = String(services[name]?.image || '');
    if (!/@sha256:[a-f0-9]{64}$/i.test(image)) fail(`${name} image must use an immutable SHA256 digest`);
  }
  if (!failed) pass('all eight service entries use immutable image references');

  const postgres = services.postgres || {};
  if ((postgres.ports || []).length) fail('PostgreSQL must not publish a host port');
  const volumeTargets = Array.isArray(postgres.volumes)
    ? postgres.volumes.map(volume => volume.target)
    : Object.keys(postgres.volumes || {});
  if (!volumeTargets.includes('/var/lib/postgresql')) fail('PostgreSQL data volume is missing');
  if (!failed) pass('PostgreSQL is private and has persistent storage');
  for (const name of ['admin', 'storefront', 'gateway', 'cloudflared', 'export', 'backup', 'restore']) {
    if ((services[name]?.ports || []).length) fail(`${name} must not publish a host port; use Cloudflare Tunnel`);
  }
  const exportNetworks = services.export?.networks || {};
  const exportNetworkNames = Array.isArray(exportNetworks) ? exportNetworks : Object.keys(exportNetworks);
  if (!exportNetworkNames.includes('migration') || exportNetworkNames.includes('private') || services.export?.depends_on) {
    fail('Production export must use its isolated egress network and must not depend on the local database or application services');
  }

  const readPrivateFile = (path, name, containerSecret = false) => {
    if (!path || !fs.existsSync(path) || !fs.statSync(path).isFile()) {
      fail(`${name} file is missing`);
      return null;
    }
    const stat = fs.statSync(path);
    const mode = stat.mode & 0o777;
    const parent = fs.statSync(require('node:path').dirname(path));
    if (stat.uid !== 0 || parent.uid !== 0 || (parent.mode & 0o077)) fail(`${name} and its parent directory must be root-owned and the directory must be private`);
    if (containerSecret) {
      if (mode !== 0o444) fail(`${name} must be mode 0444 for non-root container users and protected by its private parent directory`);
    } else if ((mode & 0o077) || (mode & 0o022)) {
      fail(`${name} environment file must be owner-only and not group/world writable`);
    }
    return fs.readFileSync(path, 'utf8');
  };

  const secrets = config.secrets || {};
  const secretContents = {};
  for (const name of ['postgres_password', 'owner_password', 'app_password', 'backup_password', 'tunnel_token', 'backup_rclone_config', 'neon_ca_bundle']) {
    secretContents[name] = readPrivateFile(secrets[name]?.file, name, true);
  }
  const secretLine = name => String(secretContents[name] || '').replace(/\n+$/, '');
  for (const name of ['postgres_password', 'owner_password', 'app_password', 'backup_password']) {
    const value = secretLine(name);
    if (/[\r\n]/.test(value)) fail(`${name} must be a single-line secret`);
    if (secretContents[name] !== null && Buffer.byteLength(value) < 32) fail(`${name} must contain at least 32 bytes`);
    if (/replace/i.test(value)) fail(`${name} must not contain a placeholder`);
  }
  const databasePasswords = ['postgres_password', 'owner_password', 'app_password', 'backup_password']
    .map(secretLine)
    .filter(Boolean);
  if (new Set(databasePasswords).size !== databasePasswords.length) fail('PostgreSQL bootstrap, owner, app, and backup passwords must all be different');
  const tunnelToken = secretLine('tunnel_token');
  if (/[\r\n]/.test(tunnelToken)) fail('tunnel_token must be a single-line secret');
  if (secretContents.tunnel_token !== null && Buffer.byteLength(tunnelToken) < 32) fail('tunnel_token must contain at least 32 bytes');
  if (/replace/i.test(tunnelToken)) fail('tunnel_token must not contain a placeholder');
  const privateEnv = {};
  for (const name of ['admin', 'storefront', 'export', 'backup', 'restore']) {
    const files = (services[name]?.env_file || []).map(item => typeof item === 'string' ? item : item.path);
    if (files.length !== 1) {
      fail(`${name} must have exactly one protected environment file`);
      continue;
    }
    const content = readPrivateFile(files[0], `${name} environment`);
    if (content === null) continue;
    const entries = [];
    for (const line of content.split(/\r?\n/)) {
      if (!line || line.startsWith('#')) continue;
      const separator = line.indexOf('=');
      const key = separator < 0 ? '' : line.slice(0, separator);
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
        fail(`${name} environment contains a line that is not KEY=VALUE`);
        continue;
      }
      entries.push([key, line.slice(separator + 1)]);
    }
    const counts = new Map();
    for (const [key] of entries) counts.set(key, (counts.get(key) || 0) + 1);
    for (const [key, count] of counts) {
      if (count > 1) fail(`${name} must not define ${key} more than once`);
    }
    const requiredKeys = name === 'admin' ? ['DATABASE_URL', 'ALSVID_REVALIDATE_TOKEN', 'ALSVID_PREVIEW_SECRET']
      : name === 'storefront' ? ['ALSVID_REVALIDATE_TOKEN']
      : name === 'export' ? ['DATABASE_URL', 'ALSVID_BACKUP_RECIPIENT', 'ALSVID_BACKUP_DESTINATION']
        : name === 'backup' ? ['DATABASE_URL', 'ALSVID_BACKUP_RECIPIENT', 'ALSVID_BACKUP_DESTINATION']
        : name === 'restore' ? ['DATABASE_URL', 'ALSVID_ALLOW_CX23_RESTORE'] : [];
    for (const key of requiredKeys) {
      if ((counts.get(key) || 0) !== 1) fail(`${name} must define ${key} exactly once`);
    }
    privateEnv[name] = Object.fromEntries(entries);
  }

  const adminConfig = privateEnv.admin || {};
  const requireAllOrNone = (keys, label) => {
    const configured = keys.filter(key => String(adminConfig[key] || '').trim());
    if (configured.length && configured.length !== keys.length) fail(`${label} must be either fully configured or fully omitted`);
  };
  const optionalKeys = ['MAIL_API_KEY', 'MAIL_FROM_ADDRESS', 'FC1_RESERVATION_EMAIL', 'DEEPL_API_KEY', 'OPENAI_API_KEY', 'OPENAI_BASE_URL', 'OPENAI_MODEL', 'INVENTORY_B2C_API_TOKEN', 'ALSVID_PRODUCTION_API_BASE', 'ALSVID_LAYOUT_SYNC_TOKEN'];
  for (const key of optionalKeys) {
    if (String(adminConfig[key] || '').includes('REPLACE')) fail(`${key} contains a placeholder`);
  }
  requireAllOrNone(['MAIL_API_KEY', 'MAIL_FROM_ADDRESS', 'FC1_RESERVATION_EMAIL'], 'reservation email settings');
  requireAllOrNone(['ALSVID_PRODUCTION_API_BASE', 'ALSVID_LAYOUT_SYNC_TOKEN'], 'legacy storefront sync settings');
  const translationProvider = String(adminConfig.TRANSLATE_PROVIDER || '').trim().toLowerCase();
  const deepLKey = String(adminConfig.DEEPL_API_KEY || '').trim();
  const openAiKey = String(adminConfig.OPENAI_API_KEY || '').trim();
  if (translationProvider && !['mock', 'deepl', 'openai'].includes(translationProvider)) fail('TRANSLATE_PROVIDER must be mock, deepl, or openai');
  if (!translationProvider && (deepLKey || openAiKey)) fail('Translation API keys require an explicit TRANSLATE_PROVIDER');
  if (translationProvider === 'deepl' && !deepLKey) fail('DEEPL_API_KEY is required when TRANSLATE_PROVIDER=deepl');
  if (translationProvider === 'openai' && !openAiKey) fail('OPENAI_API_KEY is required when TRANSLATE_PROVIDER=openai');
  if (adminConfig.TRANSLATE_BATCH_SIZE && (!/^\d+$/.test(adminConfig.TRANSLATE_BATCH_SIZE) || Number(adminConfig.TRANSLATE_BATCH_SIZE) < 1 || Number(adminConfig.TRANSLATE_BATCH_SIZE) > 100)) fail('TRANSLATE_BATCH_SIZE must be an integer from 1 to 100');
  if (adminConfig.TRANSLATE_TIMEOUT_MS && (!/^\d+$/.test(adminConfig.TRANSLATE_TIMEOUT_MS) || Number(adminConfig.TRANSLATE_TIMEOUT_MS) <= 500)) fail('TRANSLATE_TIMEOUT_MS must be an integer greater than 500');

  for (const name of ['postgres', 'admin', 'storefront', 'gateway', 'cloudflared', 'export', 'backup', 'restore']) {
    const logging = services[name]?.logging;
    const options = logging?.options || {};
    if (logging?.driver !== 'json-file' || options['max-size'] !== '30m' || String(options['max-file']) !== '3') {
      fail(`${name} must use bounded 30m x 3 container log rotation`);
    }
  }

  const adminEnv = services.admin?.environment || {};
  if (services.postgres?.environment?.POSTGRES_USER !== 'postgres'
    || services.postgres?.environment?.ALSVID_DATABASE_USER === 'postgres'
    || services.postgres?.environment?.ALSVID_DATABASE_USER === services.postgres?.environment?.ALSVID_APP_USER
    || services.postgres?.environment?.ALSVID_DATABASE_USER === services.postgres?.environment?.ALSVID_BACKUP_USER
    || services.postgres?.environment?.ALSVID_APP_USER === services.postgres?.environment?.ALSVID_BACKUP_USER) {
    fail('PostgreSQL bootstrap superuser and application/database owner must be separate accounts');
  }
  if (adminEnv.ALSVID_DATABASE_TARGET !== 'cx23' || adminEnv.ALSVID_DATABASE_HOST !== 'postgres'
    || adminEnv.ALSVID_DATABASE_USER !== 'alsvid_app') {
    fail('Admin must target the internal CX23 PostgreSQL service with the alsvid_app role');
  }
  const databaseUrl = privateEnv.admin?.DATABASE_URL;
  try {
    const url = new URL(databaseUrl);
    const expectedName = String(services.postgres?.environment?.POSTGRES_DB || '');
    const expectedUser = String(services.postgres?.environment?.ALSVID_APP_USER || '');
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || url.hostname !== 'postgres'
      || decodeURIComponent(url.pathname.replace(/^\/+/, '')) !== expectedName
      || decodeURIComponent(url.username || '') !== expectedUser || url.search || url.hash || String(url.password || '').includes('REPLACE')
      || !url.username || !url.password) {
      fail('Admin DATABASE_URL must use the internal postgres service, app role, and configured database');
    }
  } catch {
    fail('Admin DATABASE_URL must be a valid internal PostgreSQL URL');
  }
  try {
    const url = new URL(privateEnv.export?.DATABASE_URL || '');
    if (!['postgres:', 'postgresql:'].includes(url.protocol)
      || url.hostname !== 'ep-shy-truth-b9laycln.c-7.eu-central-1.aws.neon.tech'
      || decodeURIComponent(url.pathname.replace(/^\/+/, '')) !== 'ALSVID Production'
      || !url.username || !url.password || url.search || url.hash
      || String(url.username).includes('REPLACE') || String(url.password).includes('REPLACE')) {
      fail('Export DATABASE_URL must be the direct Neon ALSVID Production URL without query parameters');
    }
  } catch {
    fail('Export DATABASE_URL must identify the direct Neon ALSVID Production database');
  }
  if (services.export?.environment?.PGSSLROOTCERT !== '/run/secrets/neon_ca_bundle') fail('Export must use the mounted Neon CA bundle for hostname-verified TLS');
  if (!/-----BEGIN CERTIFICATE-----/.test(secretContents.neon_ca_bundle || '')) fail('Neon CA bundle is missing or not a PEM certificate bundle');
  const restoreEnv = privateEnv.restore || {};
  try {
    const url = new URL(restoreEnv.DATABASE_URL || '');
    const expectedName = String(services.postgres?.environment?.POSTGRES_DB || '');
    const expectedUser = String(services.postgres?.environment?.ALSVID_DATABASE_USER || '');
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || url.hostname !== 'postgres'
      || decodeURIComponent(url.pathname.replace(/^\/+/, '')) !== expectedName
      || decodeURIComponent(url.username || '') !== expectedUser || !url.password || String(url.password).includes('REPLACE') || url.search || url.hash) {
      fail('Restore DATABASE_URL must use the internal postgres service and owner account');
    }
  } catch {
    fail('Restore DATABASE_URL must be a valid internal PostgreSQL owner URL');
  }
  try {
    const url = new URL(privateEnv.backup?.DATABASE_URL || '');
    const expectedName = String(services.postgres?.environment?.POSTGRES_DB || '');
    const expectedUser = String(services.postgres?.environment?.ALSVID_BACKUP_USER || '');
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || url.hostname !== 'postgres'
      || decodeURIComponent(url.pathname.replace(/^\/+/, '')) !== expectedName
      || decodeURIComponent(url.username || '') !== expectedUser || !url.password || String(url.password).includes('REPLACE') || url.search || url.hash) {
      fail('Backup DATABASE_URL must use the internal postgres service, read-only role, and configured database');
    }
  } catch {
    fail('Backup DATABASE_URL must be a valid internal PostgreSQL backup-role URL');
  }
  if (restoreEnv.ALSVID_ALLOW_CX23_RESTORE !== 'no') fail('Restore safety gate must remain set to no in the protected environment file');
  const restoreSecrets = (Array.isArray(services.restore?.secrets) ? services.restore.secrets : Object.keys(services.restore?.secrets || {}))
    .map(secret => typeof secret === 'string' ? secret : secret.source);
  if (restoreSecrets.includes('restore_age_identity')) fail('Age private identity must remain on the operator workstation, not CX23');
  const backupDestination = String(privateEnv.backup?.ALSVID_BACKUP_DESTINATION || '');
  const exportDestination = String(privateEnv.export?.ALSVID_BACKUP_DESTINATION || '');
  if (privateEnv.export?.ALSVID_BACKUP_RECIPIENT !== privateEnv.backup?.ALSVID_BACKUP_RECIPIENT) {
    fail('Export and backup must use the same age recipient');
  }
  const backupRemote = backupDestination.match(/^([A-Za-z0-9_-]+):/);
  const exportRemote = exportDestination.match(/^([A-Za-z0-9_-]+):/);
  if (!backupRemote || !exportRemote || backupRemote[1] !== exportRemote[1]) {
    fail('Export and backup destinations must use the same R2 rclone remote');
  }
  const backupPrefix = backupDestination.slice(backupDestination.indexOf(':') + 1).replace(/^\/+|\/+$/g, '');
  const exportPrefix = exportDestination.slice(exportDestination.indexOf(':') + 1).replace(/^\/+|\/+$/g, '');
  if (!backupPrefix || !exportPrefix || backupPrefix === exportPrefix
    || backupPrefix.startsWith(`${exportPrefix}/`) || exportPrefix.startsWith(`${backupPrefix}/`)) {
    fail('Export and backup destinations must use separate, non-overlapping prefixes');
  }
  const remoteName = backupRemote?.[1] || '';
  const remoteSection = (secretContents.backup_rclone_config || '').split(/^\[([^\]]+)\]\s*$/m);
  let r2Config = '';
  for (let index = 1; index < remoteSection.length; index += 2) {
    if (remoteSection[index] === remoteName) r2Config = remoteSection[index + 1] || '';
  }
  if (!/\btype\s*=\s*s3\b/i.test(r2Config) || !/\bprovider\s*=\s*Cloudflare\b/i.test(r2Config)
    || !/\bendpoint\s*=\s*https:\/\/.+\.r2\.cloudflarestorage\.com\b/i.test(r2Config)
    || !/\baccess_key_id\s*=\s*\S+/i.test(r2Config) || !/\bsecret_access_key\s*=\s*\S+/i.test(r2Config)
    || /\b(access_key_id|secret_access_key|endpoint)\s*=\s*[^\r\n]*REPLACE/i.test(r2Config)) {
    fail('backup destination remote must be configured for Cloudflare R2 through rclone');
  }
  const ageRecipient = String(privateEnv.backup?.ALSVID_BACKUP_RECIPIENT || '');
  if (!/^age1[a-z0-9]+$/i.test(ageRecipient) || ageRecipient.length < 50) fail('backup age recipient must be a valid-looking age public key');
  const roleInit = postgres.volumes?.find?.(volume => volume.target === '/docker-entrypoint-initdb.d/10-alsvid-roles.sh');
  if (!roleInit || !fs.existsSync(roleInit.source) || !(fs.statSync(roleInit.source).mode & 0o111)) {
    fail('PostgreSQL first-start role initializer must exist and be executable');
  }
  const grantFile = require('node:path').join(__dirname, '../../infra/postgres/grant-restored-roles.sql');
  const verifyRolesFile = require('node:path').join(__dirname, '../../infra/postgres/verify-restored-roles.sql');
  const manifestFile = require('node:path').join(__dirname, '../../infra/postgres/snapshot-manifest.sql');
  const manifestClient = require('node:path').join(__dirname, 'snapshot-manifest.sh');
  const backupDockerfile = require('node:path').join(__dirname, '../../infra/docker/Dockerfile.cx23-backup');
  const backupDockerfileText = fs.existsSync(backupDockerfile) ? fs.readFileSync(backupDockerfile, 'utf8') : '';
  if (!fs.existsSync(grantFile) || !fs.existsSync(backupDockerfile)
    || !fs.existsSync(verifyRolesFile)
    || !fs.existsSync(manifestFile) || !fs.existsSync(manifestClient)
    || !(fs.statSync(manifestClient).mode & 0o111)
    || !backupDockerfileText.includes('/usr/local/share/alsvid/grant-restored-roles.sql')
    || !backupDockerfileText.includes('/usr/local/share/alsvid/verify-restored-roles.sql')
    || !backupDockerfileText.includes('/usr/local/share/alsvid/snapshot-manifest.sql')
    || !backupDockerfileText.includes('ENTRYPOINT ["/usr/local/bin/alsvid-backup"]')) {
    fail('Restored-role verification and read-only snapshot manifest must be included in the backup image');
  }
  for (const [source, target] of [
    ['backup.sh', 'alsvid-backup'],
    ['export-neon-production.sh', 'alsvid-export-neon-production'],
    ['restore-cx23.sh', 'alsvid-restore-cx23'],
    ['snapshot-manifest.sh', 'alsvid-snapshot-manifest'],
  ]) {
    const file = require('node:path').join(__dirname, source);
    if (!fs.existsSync(file) || !(fs.statSync(file).mode & 0o111)
      || !backupDockerfileText.includes(`COPY scripts/cx23/${source} /usr/local/bin/${target}`)) {
      fail(`${source} must be executable and copied to /usr/local/bin/${target} in the backup image`);
    }
  }
  if (services.export?.entrypoint?.[0] !== '/usr/local/bin/alsvid-export-neon-production'
    || services.restore?.entrypoint?.[0] !== '/usr/local/bin/alsvid-restore-cx23') {
    fail('Export and restore services must invoke their dedicated backup image entrypoints');
  }
  const restoreClient = require('node:path').join(__dirname, 'restore-via-ssh.sh');
  if (!fs.existsSync(restoreClient) || !(fs.statSync(restoreClient).mode & 0o111)) {
    fail('Local restore client must be present and executable');
  }
  if (privateEnv.admin?.ALSVID_REVALIDATE_TOKEN !== privateEnv.storefront?.ALSVID_REVALIDATE_TOKEN
    || String(privateEnv.admin?.ALSVID_REVALIDATE_TOKEN || '').includes('REPLACE')
    || Buffer.byteLength(String(privateEnv.admin?.ALSVID_REVALIDATE_TOKEN || '').trim()) < 16) {
    fail('Admin and storefront revalidation tokens must match and be at least 16 characters');
  }
  const requireHttpsOrigins = (name, value) => {
    const origins = String(value || '').split(',').map(origin => origin.trim()).filter(Boolean);
    if (!origins.length) {
      fail(`${name} must contain at least one HTTPS origin`);
      return;
    }
    for (const origin of origins) {
      try {
        const url = new URL(origin);
        if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
          fail(`${name} must contain only HTTPS origins`);
        }
      } catch {
        fail(`${name} contains an invalid HTTPS origin`);
      }
    }
  };
  requireHttpsOrigins('admin public origins', adminEnv.ALSVID_PUBLIC_ORIGINS);
  requireHttpsOrigins('storefront public origin', adminEnv.ALSVID_STOREFRONT_PUBLIC_ORIGIN);
  requireHttpsOrigins('storefront site URL', services.storefront?.environment?.SITE_URL);
  if (String(adminEnv.ALSVID_LAYOUT_VERSION_STRICT) !== '1') fail('strict storefront layout version checks must be enabled');
  for (const key of ['OBJECT_STORAGE_BUCKET', 'OBJECT_STORAGE_ACCESS_KEY', 'OBJECT_STORAGE_SECRET_KEY', 'ALSVID_PREVIEW_SECRET']) {
    if (!String(privateEnv.admin?.[key] || '').trim() || String(privateEnv.admin[key]).includes('REPLACE')) fail(`Admin ${key} must be configured without placeholders`);
  }
  if (Buffer.byteLength(String(privateEnv.admin?.ALSVID_PREVIEW_SECRET || '').trim()) < 32) fail('Admin preview secret must contain at least 32 bytes');
  try {
    const endpoint = new URL(String(privateEnv.admin?.OBJECT_STORAGE_ENDPOINT || ''));
    if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || endpoint.pathname !== '/' || endpoint.search || endpoint.hash || endpoint.hostname.includes('REPLACE')) fail('Admin object storage endpoint must be an HTTPS origin');
  } catch {
    fail('Admin object storage endpoint must be a valid HTTPS origin');
  }
  for (const [name, value] of [['backup recipient', privateEnv.backup?.ALSVID_BACKUP_RECIPIENT], ['backup destination', privateEnv.backup?.ALSVID_BACKUP_DESTINATION]]) {
    if (!String(value || '').trim() || String(value).includes('REPLACE')) fail(`${name} must be configured without placeholders`);
  }
  for (const name of ['admin', 'storefront', 'export', 'backup', 'restore']) {
    if (!services[name]?.mem_limit || !services[name]?.cpus) fail(`${name} resource limits are required`);
  }

  if (!failed) pass('private secret files, protected env files, isolated R2 prefixes, CX23 target, strict layout checks, and service limits are configured');
  process.exitCode = failed ? 1 : 0;
});
