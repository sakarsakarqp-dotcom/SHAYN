'use strict';

const { Pool } = require('pg');

const connectionString = process.env.SHAYN_STAGING_DATABASE_URL;
if (!connectionString) {
  console.error('Missing SHAYN_STAGING_DATABASE_URL. Add it as a GitHub Actions secret; never use the production DATABASE_URL.');
  process.exit(2);
}

const pool = new Pool({
  connectionString,
  ssl: process.env.SHAYN_STAGING_DATABASE_SSL === 'false'
    ? false
    : { rejectUnauthorized: false },
  options: '-c search_path=shayn',
  connectionTimeoutMillis: 10000,
  query_timeout: 10000,
  max: 1
});

async function main() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN READ ONLY');
    const identity = await client.query(
      "SELECT current_database() AS database_name, current_schema() AS schema_name, current_setting('transaction_read_only') AS read_only"
    );
    const tables = await client.query(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = 'shayn' AND table_type = 'BASE TABLE'
       ORDER BY table_name`
    );
    await client.query('ROLLBACK');

    const present = new Set(tables.rows.map(row => row.table_name));
    const required = ['users', 'listings', 'orders', 'order_items'];
    const missing = required.filter(name => !present.has(name));

    console.log('SHAYN staging database connectivity: OK');
    console.log('Database:', identity.rows[0].database_name);
    console.log('Schema:', identity.rows[0].schema_name);
    console.log('Read-only transaction:', identity.rows[0].read_only);
    console.log('Tables found:', tables.rows.map(row => row.table_name).join(', ') || '(none)');

    if (identity.rows[0].schema_name !== 'shayn') {
      throw new Error('Expected active schema "shayn"; got "' + identity.rows[0].schema_name + '".');
    }
    if (identity.rows[0].read_only !== 'on') {
      throw new Error('Database transaction is not read-only.');
    }
    if (missing.length) {
      throw new Error('Missing required SHAYN tables: ' + missing.join(', ') + '.');
    }
    console.log('Required SHAYN tables: OK');
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch {}
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch(error => {
  console.error('Staging database check failed:', error.message);
  process.exitCode = 1;
});
