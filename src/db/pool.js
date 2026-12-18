import 'dotenv/config';
import pg from 'pg';

if (!process.env.DATABASE_URL) {
  throw new Error('Nav iestatīts vides mainīgais DATABASE_URL. Skat. .env.example.');
}

// Neon adresē ir sslmode=require. pg 8 to jau tagad uztver kā verify-full (sertifikāta
// pārbaude), bet pg 9 to padarīs vājāku. Norādām verify-full skaidri, lai drošība nemainītos.
function arStinguSsl(adrese) {
  const url = new URL(adrese);
  if (['require', 'prefer', 'verify-ca'].includes(url.searchParams.get('sslmode'))) {
    url.searchParams.set('sslmode', 'verify-full');
  }
  return url.toString();
}

// Savienojuma adrese nāk tikai no vides mainīgā
export const pool = new pg.Pool({
  connectionString: arStinguSsl(process.env.DATABASE_URL),
  max: 10,
  idleTimeoutMillis: 30_000,
});

pool.on('error', (err) => {
  console.error('Datubāzes savienojuma kļūda:', err.message);
});
