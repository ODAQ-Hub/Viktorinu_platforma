// Izpilda SQL failu no src/db vienā transakcijā.
// Lietošana: node src/db/migrate.js schema.sql | seed.sql | migracija-2026-12.sql
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from './pool.js';

const ATLAUTIE = ['schema.sql', 'seed.sql', 'migracija-2026-12.sql'];
const fails = process.argv[2];

if (!ATLAUTIE.includes(fails)) {
  console.error(`Norādi failu: ${ATLAUTIE.join(' vai ')}`);
  process.exit(1);
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const sql = await readFile(path.join(__dirname, fails), 'utf8');

const client = await pool.connect();
try {
  await client.query('BEGIN');
  await client.query(sql);
  await client.query('COMMIT');
  console.log(`${fails} izpildīts veiksmīgi.`);
} catch (err) {
  await client.query('ROLLBACK');
  console.error(`${fails} neizdevās: ${err.message}`);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
