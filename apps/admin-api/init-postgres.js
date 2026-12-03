const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');
const { assertMigrationDatabase } = require('./db-pool');

async function init() {
  if (!process.env.DATABASE_URL) throw Error('DATABASE_URL is required');
  assertMigrationDatabase(process.env.DATABASE_URL);
  const client = new Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 10000 });
  try {
    await client.connect();
    const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8').replace(/--[^\r\n]*/g, '');
    for (const statement of sql.split(';').map(x => x.trim()).filter(Boolean)) await client.query(statement);
  } finally {
    await client.end().catch(() => {});
  }
}

if (require.main === module) init().then(() => console.log('ALSVID V2 base schema is ready; run db:migrate to apply migrations and standard dictionaries.')).catch(() => { console.error('Database initialization failed; no secret values were logged.'); process.exitCode = 1; });
module.exports = { init };
