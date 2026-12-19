import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { pool } from './db/pool.js';
import { temasRouter } from './routes/temas.js';
import { vaditajsRouter } from './routes/vaditajs.js';
import { miRouter } from './routes/mi.js';
import { ieejaRouter, noteiktVaditaju, pieprasitVaditaju } from './routes/ieeja.js';
import { spelesRouter } from './routes/speles.js';
import { izveidotSocketServeri } from './spele/socket.js';
import { mcpRouter } from './mcp/serveris.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORTS = Number(process.env.PORT) || 3000;

const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.disable('x-powered-by');
// Render priekšā ir viens starpniekserveris: tad req.secure un req.ip ir pareizi
app.set('trust proxy', 1);

// Pamata drošības galvenes: lapas nedrīkst ielikt citā vietnē (clickjacking)
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'same-origin',
  });
  next();
});

app.use(express.static(path.join(__dirname, '..', 'public')));
app.use(express.urlencoded({ extended: false }));
app.use(express.json());
app.use(noteiktVaditaju);

app.get('/', (req, res) => {
  res.render('sakums', { virsraksts: 'Viktorīnu platforma' });
});

app.use(temasRouter);
app.use(ieejaRouter); // /vaditajs/ieiet un /iziet ir pieejami bez sesijas
app.use('/vaditajs', pieprasitVaditaju); // visas pārējās /vaditajs lapas tikai vadītājam
app.use(vaditajsRouter);
app.use(miRouter);
app.use(spelesRouter);

// MCP serveris Claude: tikai lasīšanas rīki (sk. src/mcp/serveris.js)
app.use(mcpRouter);

// Render veselības pārbaude: serveris un datubāze
app.get('/veseliba', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ statuss: 'ok', datubaze: 'ok' });
  } catch (err) {
    console.error('Veselības pārbaude: datubāze nav pieejama:', err.message);
    res.status(503).json({ statuss: 'kluda', datubaze: 'nav pieejama' });
  }
});

app.use((req, res) => {
  res.status(404).render('kluda', {
    virsraksts: 'Lapa nav atrasta',
    zinojums: 'Šāda lapa neeksistē. Pārbaudi adresi vai atgriezies sākumā.',
  });
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).render('kluda', {
    virsraksts: 'Servera kļūda',
    zinojums: 'Kaut kas nogāja greizi. Mēģini vēlreiz pēc brīža.',
  });
});

// Express un Socket.IO uz viena HTTP servera (Render: viens Web Service)
const httpServeris = http.createServer(app);
izveidotSocketServeri(httpServeris);

httpServeris.listen(PORTS, () => {
  console.log(`Serveris darbojas: http://localhost:${PORTS}`);
  // Diagnostika: tikai vai mainīgais ir iestatīts (jā/nē) un līdzīgu mainīgo NOSAUKUMI, nekad vērtības
  const vides = ['DATABASE_URL', 'DATABASE_URL_READONLY', 'ANTHROPIC_API_KEY', 'VADITAJA_PAROLE', 'SESIJAS_ATSLEGA'];
  console.log('Vides mainīgie:', vides.map((v) => `${v}=${process.env[v]?.trim() ? 'jā' : 'nē'}`).join(', '));
  const lidzigi = Object.keys(process.env).filter((k) => /READ|DATABASE/i.test(k) && !vides.includes(k));
  if (lidzigi.length) console.log('Līdzīgi nosaukumi (pārbaudi rakstību):', lidzigi.map((k) => JSON.stringify(k)).join(', '));
});
