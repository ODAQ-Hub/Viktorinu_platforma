// Izveido (vai atjauno) datubāzes lietotāju `viktorina_lasitajs`, kuram ir TIKAI SELECT tiesības.
// To izmanto MCP serveris (DATABASE_URL_READONLY), lai tā rīki fiziski nevarētu neko mainīt.
//
//   npm run db:lasitajs -- --env .env
//
// Skripts savienojas ar DATABASE_URL (īpašnieka lietotājs), ģenerē jaunu nejaušu paroli un
// ieraksta DATABASE_URL_READONLY norādītajā env failā. Paroli un adresi uz ekrāna NEIZDRUKĀ.
// Pēc tam skripts pārbauda, ka jaunais lietotājs var lasīt, bet nevar rakstīt.
import 'dotenv/config';
import crypto from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import pg from 'pg';
import { arStinguSsl } from './pool.js';

const LOMA = 'viktorina_lasitajs';
const envIndekss = process.argv.indexOf('--env');
const envFails = envIndekss > -1 ? process.argv[envIndekss + 1] : null;
if (!envFails) {
  console.error('Norādi env failu, kurā ierakstīt DATABASE_URL_READONLY: npm run db:lasitajs -- --env .env');
  process.exit(1);
}

const parole = crypto.randomBytes(32).toString('hex'); // tikai [0-9a-f]: drošs SQL un URL
const ipasnieks = new pg.Client({ connectionString: arStinguSsl(process.env.DATABASE_URL) });
await ipasnieks.connect();
try {
  const { rows: [{ db }] } = await ipasnieks.query('SELECT current_database() AS db');
  await ipasnieks.query('BEGIN');
  await ipasnieks.query(`DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${LOMA}') THEN CREATE ROLE ${LOMA} LOGIN; END IF;
  END $$`);
  await ipasnieks.query(`ALTER ROLE ${LOMA} WITH LOGIN NOCREATEDB NOCREATEROLE PASSWORD '${parole}'`);
  // Divi slāņi: (1) tikai SELECT tiesības, (2) noklusējumā tikai lasīšanas transakcijas
  await ipasnieks.query(`ALTER ROLE ${LOMA} SET default_transaction_read_only = on`);
  await ipasnieks.query(`ALTER ROLE ${LOMA} SET statement_timeout = '5s'`); // smags vaicājums nenoslogos datubāzi
  await ipasnieks.query(`GRANT CONNECT ON DATABASE "${db.replaceAll('"', '""')}" TO ${LOMA}`);
  await ipasnieks.query(`GRANT USAGE ON SCHEMA public TO ${LOMA}`);
  await ipasnieks.query(`REVOKE CREATE ON SCHEMA public FROM ${LOMA}`);
  await ipasnieks.query(`REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM ${LOMA}`);
  await ipasnieks.query(`GRANT SELECT ON ALL TABLES IN SCHEMA public TO ${LOMA}`);
  await ipasnieks.query(`ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO ${LOMA}`);
  await ipasnieks.query('COMMIT');
} catch (err) {
  await ipasnieks.query('ROLLBACK').catch(() => {});
  throw err;
} finally {
  await ipasnieks.end();
}

// Tā pati adrese, tikai cits lietotājs un parole
const url = new URL(process.env.DATABASE_URL.trim());
url.username = LOMA;
url.password = parole;
const adrese = url.toString();

// Ieraksta env failā (aizvieto esošo rindu vai pievieno beigās)
const saturs = existsSync(envFails) ? readFileSync(envFails, 'utf8') : '';
const rinda = `DATABASE_URL_READONLY=${adrese}`;
const jauns = /^DATABASE_URL_READONLY=.*$/m.test(saturs)
  ? saturs.replace(/^DATABASE_URL_READONLY=.*$/m, rinda)
  : `${saturs}${saturs && !saturs.endsWith('\n') ? '\n' : ''}${rinda}\n`;
writeFileSync(envFails, jauns);
console.log(`Lietotājs ${LOMA} gatavs; DATABASE_URL_READONLY ierakstīts failā ${envFails}.`);

// Pārbaude: lasīt var, rakstīt nevar (arī skaidri atverot READ WRITE transakciju)
const lasitajs = new pg.Client({ connectionString: arStinguSsl(adrese) });
await lasitajs.connect();
try {
  const { rows: [r] } = await lasitajs.query('SELECT count(*)::int AS n FROM temas');
  console.log(`✔ lasīšana: ${r.n} tēmas`);
  // 1. slānis: noklusējumā tikai lasīšanas transakcija (25006).
  // 2. slānis: pat skaidri atverot READ WRITE transakciju, nav tiesību rakstīt (42501).
  for (const [nosaukums, sql, rakstisanasTransakcija] of [
    ['INSERT', "INSERT INTO temas (nosaukums) VALUES ('mcp-tests')", false],
    ['INSERT READ WRITE transakcijā', "INSERT INTO temas (nosaukums) VALUES ('mcp-tests')", true],
    ['DELETE READ WRITE transakcijā', 'DELETE FROM atbildes_speletaju', true],
    ['CREATE TABLE READ WRITE transakcijā', 'CREATE TABLE mcp_tests (x int)', true],
  ]) {
    try {
      // Katra pārbaude savā transakcijā, kas beigās tiek atcelta (ROLLBACK)
      await lasitajs.query(rakstisanasTransakcija ? 'BEGIN TRANSACTION READ WRITE' : 'BEGIN');
      await lasitajs.query(sql);
      console.error(`✖ ${nosaukums} IZDEVĀS — tiesības nav pareizas!`);
      process.exitCode = 1;
    } catch (err) {
      console.log(`✔ ${nosaukums} noraidīts (${err.code})`);
    } finally {
      await lasitajs.query('ROLLBACK').catch(() => {});
    }
  }
} finally {
  await lasitajs.end();
}
