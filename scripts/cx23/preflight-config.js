'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

// Windows stat does not expose Unix execute bits. For repository-only checks
// use the Git index that Linux CI checks out. Host checks always use stat.
function repositoryExecutables() {
  const git = spawnSync('git', ['ls-files', '--stage', '-z', '--', '.'], {
    cwd: __dirname, encoding: 'utf8', windowsHide: true,
  });
  if (git.status !== 0) return new Set();
  return new Set(git.stdout.split('\0').filter(row => /^100755 [a-f0-9]+ 0\t/.test(row))
    .map(row => row.split('\t')[1]));
}

function validateCx23ComposeConfig(config, options = {}) {
  const { checkHostFiles = true } = options;
  const indexed = process.platform === 'win32' && !checkHostFiles ? repositoryExecutables() : null;
  const executable = file => indexed ? indexed.has(path.relative(__dirname, file)) : Boolean(fs.statSync(file).mode & 0o111);
  const errors = [];
  const passes = [];
  const fail = message => errors.push(message);
  const pass = message => passes.push(message);

  const services = config?.services || {};
  const requiredServices = ['postgres', 'admin', 'storefront', 'gateway', 'cloudflared', 'backup', 'restore'];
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
  if (!errors.length) pass('all seven service entries use immutable image references');

  const postgres = services.postgres || {};
  if ((postgres.ports || []).length) fail('PostgreSQL must not publish a host port');
  const volumeTargets = Array.isArray(postgres.volumes)
    ? postgres.volumes.map(volume => volume.target)
    : Object.keys(postgres.volumes || {});
  if (!volumeTargets.includes('/var/lib/postgresql')) fail('PostgreSQL data volume is missing');
  if (!errors.length) pass('PostgreSQL is private and has persistent storage');
  for (const name of ['admin', 'storefront', 'gateway', 'cloudflared', 'backup', 'restore']) {
    if ((services[name]?.ports || []).length) fail(`${name} must not publish a host port; use Cloudflare Tunnel`);
  }

  for (const name of requiredServices) {
    const logging = services[name]?.logging;
    const opts = logging?.options || {};
    if (logging?.driver !== 'json-file' || opts['max-size'] !== '30m' || String(opts['max-file']) !== '3') {
      fail(`${name} must use bounded 30m x 3 container log rotation`);
    }
  }

  const adminBackupMounts = (services.admin?.volumes || []).map(volume => typeof volume === 'string' ? volume : `${volume.source}:${volume.target}:${volume.read_only ? 'ro' : 'rw'}`);
  const backupStateMounts = (services.backup?.volumes || []).map(volume => typeof volume === 'string' ? volume : `${volume.source}:${volume.target}`);
  if (!adminBackupMounts.some(volume => volume.includes('backup_store:/var/lib/alsvid-backups:ro'))
    || !backupStateMounts.some(volume => volume.includes('backup_store:/var/lib/alsvid-backups'))) {
    fail('Admin must read the persistent backup status volume read-only while the backup worker can update it');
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

  for (const name of ['admin', 'storefront', 'backup', 'restore']) {
    if (!services[name]?.mem_limit || !services[name]?.cpus) fail(`${name} resource limits are required`);
  }

  const grantFile = path.join(__dirname, '../../infra/postgres/grant-restored-roles.sql');
  const verifyRolesFile = path.join(__dirname, '../../infra/postgres/verify-restored-roles.sql');
  const manifestFile = path.join(__dirname, '../../infra/postgres/snapshot-manifest.sql');
  const manifestClient = path.join(__dirname, 'snapshot-manifest.sh');
  const initFreshScript = path.join(__dirname, 'init-fresh-db.sh');
  const migrateDbScript = path.join(__dirname, 'migrate-db.sh');
  const backupDockerfile = path.join(__dirname, '../../infra/docker/Dockerfile.cx23-backup');
  const backupDockerfileText = fs.existsSync(backupDockerfile) ? fs.readFileSync(backupDockerfile, 'utf8') : '';
  if (!fs.existsSync(grantFile) || !fs.existsSync(backupDockerfile)
    || !fs.existsSync(verifyRolesFile) || !fs.existsSync(manifestFile) || !fs.existsSync(manifestClient)
    || !executable(manifestClient)
    || !fs.existsSync(initFreshScript) || !executable(initFreshScript)
    || !fs.existsSync(migrateDbScript) || !executable(migrateDbScript)
    || !backupDockerfileText.includes('/usr/local/share/alsvid/grant-restored-roles.sql')
    || !backupDockerfileText.includes('/usr/local/share/alsvid/verify-restored-roles.sql')
    || !backupDockerfileText.includes('/usr/local/share/alsvid/snapshot-manifest.sql')
    || !backupDockerfileText.includes('ENTRYPOINT ["/usr/local/bin/alsvid-backup"]')) {
    fail('CX23 role verification, DB init/migration scripts, and backup image SQL assets must be present');
  }
  for (const [source, target] of [
    ['backup.sh', 'alsvid-backup'],
    ['backup-database.sh', 'alsvid-backup-database'],
    ['backup-objects.sh', 'alsvid-backup-objects'],
    ['record-backup-state.py', 'alsvid-record-backup-state'],
    ['restore-cx23.sh', 'alsvid-restore-cx23'],
    ['snapshot-manifest.sh', 'alsvid-snapshot-manifest'],
  ]) {
    const file = path.join(__dirname, source);
    const chmoddedInImage = ['backup-database.sh', 'backup-objects.sh', 'record-backup-state.py'].includes(source);
    if (!fs.existsSync(file) || (!chmoddedInImage && !executable(file))
      || !backupDockerfileText.includes(`COPY scripts/cx23/${source} /usr/local/bin/${target}`)) {
      fail(`${source} must exist and be executable in the backup image at /usr/local/bin/${target}`);
    }
  }
  if (services.restore?.entrypoint?.[0] !== '/usr/local/bin/alsvid-restore-cx23') {
    fail('Restore service must invoke its dedicated backup image entrypoint');
  }
  const restoreClient = path.join(__dirname, 'restore-via-ssh.sh');
  if (!fs.existsSync(restoreClient) || !executable(restoreClient)) {
    fail('Local restore client must be present and executable');
  }

  if (!checkHostFiles) {
    if (!errors.length) pass('Compose structure, image digests, roles, origins, and repository CX23 scripts verified');
    return { ok: errors.length === 0, errors, passes };
  }

  const readPrivateFile = (filePath, label, containerSecret = false) => {
    if (!filePath || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      fail(`${label} file is missing`);
      return null;
    }
    const stat = fs.statSync(filePath);
    const mode = stat.mode & 0o777;
    const parent = fs.statSync(path.dirname(filePath));
    if (stat.uid !== 0 || parent.uid !== 0 || (parent.mode & 0o077)) {
      fail(`${label} and its parent directory must be root-owned and the directory must be private`);
    }
    if (containerSecret) {
      if (mode !== 0o444) fail(`${label} must be mode 0444 for non-root container users and protected by its private parent directory`);
    } else if ((mode & 0o077) || (mode & 0o022)) {
      fail(`${label} environment file must be owner-only and not group/world writable`);
    }
    return fs.readFileSync(filePath, 'utf8');
  };

  const roleInit = postgres.volumes?.find?.(volume => volume.target === '/docker-entrypoint-initdb.d/10-alsvid-roles.sh');
  if (!roleInit || !fs.existsSync(roleInit.source) || !(fs.statSync(roleInit.source).mode & 0o111)) {
    fail('PostgreSQL first-start role initializer must exist and be executable');
  }

  const secrets = config.secrets || {};
  const secretContents = {};
  for (const name of ['postgres_password', 'owner_password', 'app_password', 'backup_password', 'tunnel_token', 'backup_rclone_config']) {
    secretContents[name] = readPrivateFile(secrets[name]?.file, name, true);
  }
  const secretLine = name => String(secretContents[name] || '').replace(/\n+$/, '');
  for (const name of ['postgres_password', 'owner_password', 'app_password', 'backup_password', 'tunnel_token']) {
    const value = secretLine(name);
    if (/[\r\n]/.test(value)) fail(`${name} must be a single-line secret`);
    if (secretContents[name] !== null && Buffer.byteLength(value) < 32) fail(`${name} must contain at least 32 bytes`);
    if (/replace/i.test(value)) fail(`${name} must not contain a placeholder`);
  }
  const databasePasswords = ['postgres_password', 'owner_password', 'app_password', 'backup_password']
    .map(secretLine)
    .filter(Boolean);
  if (new Set(databasePasswords).size !== databasePasswords.length) fail('PostgreSQL bootstrap, owner, app, and backup passwords must all be different');

  const privateEnv = {};
  for (const name of ['admin', 'storefront', 'backup', 'restore']) {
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
      : name === 'backup' ? [
        'DATABASE_URL', 'ALSVID_BACKUP_DB_HOST', 'ALSVID_BACKUP_DB_NAME',
        'ALSVID_NEON_BACKUP_URL', 'ALSVID_NEON_BACKUP_HOST', 'ALSVID_NEON_BACKUP_MAX_BYTES', 'ALSVID_BACKUP_RECIPIENT',
        'ALSVID_DATABASE_DRIVE_DESTINATION', 'ALSVID_OBJECT_SOURCE',
        'ALSVID_OBJECT_LOCAL_ROOT', 'ALSVID_OBJECT_DRIVE_DESTINATION', 'ALSVID_BACKUP_STATE_FILE'
      ]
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
  const optionalKeys = ['RESEND_API_KEY', 'MAIL_API_KEY', 'MAIL_FROM_ADDRESS', 'ALSVID_MAIL_FROM', 'ALSVID_REGISTRATION_SECRET', 'FC1_RESERVATION_EMAIL', 'DEEPL_API_KEY', 'OPENAI_API_KEY', 'OPENAI_BASE_URL', 'OPENAI_MODEL', 'INVENTORY_B2C_API_TOKEN', 'ALSVID_PRODUCTION_API_BASE', 'ALSVID_LAYOUT_SYNC_TOKEN'];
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

  const expectedName = String(services.postgres?.environment?.POSTGRES_DB || '');
  const validateInternalDbUrl = (rawUrl, expectedUser, label) => {
    try {
      const url = new URL(rawUrl || '');
      if (!['postgres:', 'postgresql:'].includes(url.protocol) || url.hostname !== 'postgres'
        || decodeURIComponent(url.pathname.replace(/^\/+/, '')) !== expectedName
        || decodeURIComponent(url.username || '') !== expectedUser
        || !url.password || String(url.password).includes('REPLACE') || url.search || url.hash) {
        fail(`${label} DATABASE_URL must use the internal postgres service, ${expectedUser} role, and configured database`);
      }
    } catch {
      fail(`${label} DATABASE_URL must be a valid internal PostgreSQL URL`);
    }
  };
  validateInternalDbUrl(privateEnv.admin?.DATABASE_URL, String(services.postgres?.environment?.ALSVID_APP_USER || ''), 'Admin');
  validateInternalDbUrl(privateEnv.restore?.DATABASE_URL, String(services.postgres?.environment?.ALSVID_DATABASE_USER || ''), 'Restore');
  validateInternalDbUrl(privateEnv.backup?.DATABASE_URL, String(services.postgres?.environment?.ALSVID_BACKUP_USER || ''), 'Backup');

  if (privateEnv.restore?.ALSVID_ALLOW_CX23_RESTORE !== 'no') fail('Restore safety gate must remain set to no in the protected environment file');
  const restoreSecrets = (Array.isArray(services.restore?.secrets) ? services.restore.secrets : Object.keys(services.restore?.secrets || {}))
    .map(secret => typeof secret === 'string' ? secret : secret.source);
  if (restoreSecrets.includes('restore_age_identity')) fail('Age private identity must remain on the operator workstation, not CX23');

  const backupEnv = privateEnv.backup || {};
  const objectSource = String(backupEnv.ALSVID_OBJECT_SOURCE || '');
  const objectSourceMatch = objectSource.match(/^r2:([A-Za-z0-9._-]+)\/?$/);
  if (!objectSourceMatch || objectSourceMatch[1] !== String(adminConfig.OBJECT_STORAGE_BUCKET || '')) {
    fail('Object backup source must point to the configured formal Cloudflare R2 bucket');
  }
  if (backupEnv.ALSVID_OBJECT_LOCAL_ROOT !== '/var/lib/alsvid-backups/objects'
    || backupEnv.ALSVID_BACKUP_STATE_FILE !== '/var/lib/alsvid-backups/state.json') {
    fail('Object backup and status paths must use the persistent backup volume');
  }
  if (backupEnv.ALSVID_OBJECT_DRIVE_DESTINATION !== 'gdrive:Objects'
    || backupEnv.ALSVID_DATABASE_DRIVE_DESTINATION !== 'gdrive:Database') {
    fail('Google Drive backup destinations must use the ALSVID Backup Objects and Database folders');
  }
  if (backupEnv.ALSVID_BACKUP_DB_HOST !== 'postgres' || backupEnv.ALSVID_BACKUP_DB_NAME !== expectedName) {
    fail('Database backup source must be the internal CX23 PostgreSQL database');
  }
  const expectedNeonHost = 'ep-bitter-band-bgozh9nt.c-9.eu-central-1.aws.neon.tech';
  if (backupEnv.ALSVID_NEON_BACKUP_HOST !== expectedNeonHost) fail('Neon backup host must be the isolated ALSVID-Backup project');
  try {
    const neonUrl = new URL(backupEnv.ALSVID_NEON_BACKUP_URL || '');
    if (!['postgres:', 'postgresql:'].includes(neonUrl.protocol)
      || neonUrl.hostname !== expectedNeonHost
      || decodeURIComponent(neonUrl.pathname.replace(/^\/+/, '')) !== 'alsvid_backup'
      || decodeURIComponent(neonUrl.username || '') !== 'alsvid_backup'
      || !neonUrl.password || !['require', 'verify-full'].includes(neonUrl.searchParams.get('sslmode'))) {
      fail('Neon backup URL must use the dedicated ALSVID-Backup project, database, role and TLS');
    }
  } catch {
    fail('Neon backup URL must be a valid dedicated ALSVID-Backup connection');
  }

  const remoteSection = (secretContents.backup_rclone_config || '').split(/^\[([^\]]+)\]\s*$/m);
  const remotes = {};
  for (let index = 1; index < remoteSection.length; index += 2) remotes[remoteSection[index]] = remoteSection[index + 1] || '';
  const r2Config = remotes.r2 || '';
  if (!/\btype\s*=\s*s3\b/i.test(r2Config) || !/\bprovider\s*=\s*Cloudflare\b/i.test(r2Config)
    || !/\bendpoint\s*=\s*https:\/\/.+\.r2\.cloudflarestorage\.com\b/i.test(r2Config)
    || !/\baccess_key_id\s*=\s*\S+/i.test(r2Config) || !/\bsecret_access_key\s*=\s*\S+/i.test(r2Config)
    || /\b(access_key_id|secret_access_key|endpoint)\s*=\s*[^\r\n]*REPLACE/i.test(r2Config)) {
    fail('r2 remote must be configured for the formal Cloudflare R2 bucket');
  }
  const driveConfig = remotes.gdrive || '';
  if (!/\btype\s*=\s*drive\b/i.test(driveConfig) || !/\bscope\s*=\s*drive\b/i.test(driveConfig)
    || !/\broot_folder_id\s*=\s*10nx7LFAEAt3PbeMihFp8SEDc_xiQ5HDi\b/i.test(driveConfig)
    || !/\btoken\s*=\s*\{[^\r\n]+\}/i.test(driveConfig) || /\btoken\s*=\s*[^\r\n]*REPLACE/i.test(driveConfig)) {
    fail('gdrive remote must use the ALSVID Backup root folder and a completed Google Drive OAuth token');
  }
  const neonMaxBytes = Number(backupEnv.ALSVID_NEON_BACKUP_MAX_BYTES);
  if (!Number.isSafeInteger(neonMaxBytes) || neonMaxBytes <= 0 || neonMaxBytes > 1073741824) {
    fail('Neon backup size ceiling must be a positive value no greater than 1 GiB');
  }
  const ageRecipient = String(backupEnv.ALSVID_BACKUP_RECIPIENT || '');
  if (!/^age1[a-z0-9]+$/i.test(ageRecipient) || ageRecipient.length < 50) fail('backup age recipient must be a valid-looking age public key');

  if (privateEnv.admin?.ALSVID_REVALIDATE_TOKEN !== privateEnv.storefront?.ALSVID_REVALIDATE_TOKEN
    || String(privateEnv.admin?.ALSVID_REVALIDATE_TOKEN || '').includes('REPLACE')
    || Buffer.byteLength(String(privateEnv.admin?.ALSVID_REVALIDATE_TOKEN || '').trim()) < 16) {
    fail('Admin and storefront revalidation tokens must match and be at least 16 characters');
  }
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

  if (!errors.length) pass('private secret files, protected env files, CX23 target, strict layout checks, and service limits are configured');
  return { ok: errors.length === 0, errors, passes };
}

if (require.main === module) {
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
    const result = validateCx23ComposeConfig(config, { checkHostFiles: !process.argv.includes('--structure-only') });
    for (const message of result.passes) process.stdout.write(`PASS: ${message}\n`);
    for (const message of result.errors) process.stderr.write(`FAIL: ${message}\n`);
    process.exitCode = result.ok ? 0 : 1;
  });
}

module.exports = { validateCx23ComposeConfig };
