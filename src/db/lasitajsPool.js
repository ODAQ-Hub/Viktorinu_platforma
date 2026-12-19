// Tikai lasīšanas savienojums MCP serverim (lietotājs ar SELECT tiesībām, sk. src/db/lasitajs.js).
// Izveido slinki: ja DATABASE_URL_READONLY nav iestatīts, lietotne strādā, tikai /mcp atbild ar kļūdu.
import pg from 'pg';
import { arStinguSsl } from './pool.js';

let lasitajs = null;

export function irLasitajsKonfigurets() {
  return Boolean(process.env.DATABASE_URL_READONLY?.trim());
}

export function lasitajsPool() {
  if (!irLasitajsKonfigurets()) throw new Error('Nav iestatīts DATABASE_URL_READONLY.');
  if (!lasitajs) {
    lasitajs = new pg.Pool({
      connectionString: arStinguSsl(process.env.DATABASE_URL_READONLY, 'DATABASE_URL_READONLY'),
      max: 5,
      idleTimeoutMillis: 30_000,
    });
    lasitajs.on('error', (err) => console.error('Lasīšanas savienojuma kļūda:', err.message));
  }
  return lasitajs;
}
