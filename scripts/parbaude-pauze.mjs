// 2 s pauzes "Gatavojies!" integrācijas pārbaude ar īstiem Socket.IO klientiem: pauze pirms
// 1. jautājuma, dubults "Sākt", atbilde pauzē, atgriešanās pauzē, paradits_laiks pēc pauzes un
// "Beigt spēli" pauzes laikā. Palaist pret TESTA datubāzi (raksta datus!), serverim jau jādarbojas:
//   BAZE=http://localhost:3124 PAROLE=<testa parole> node --env-file=<testa .env> scripts/parbaude-pauze.mjs
import { io } from 'socket.io-client';
import { pool } from '../src/db/pool.js';

const BAZE = process.env.BAZE ?? 'http://localhost:3124';
const PAROLE = process.env.PAROLE;
if (!PAROLE) throw new Error('Norādi PAROLE (vadītāja testa parole).');
const PAUZE = 2000;

let kluduSkaits = 0;
function parbaude(nosaukums, ok, info = '') {
  if (!ok) kluduSkaits++;
  console.log(`${ok ? '✔' : '✖'} ${nosaukums}${info !== '' ? `  [${info}]` : ''}`);
}
const gaidit = (ms) => new Promise((r) => setTimeout(r, ms));
const emit = (s, notikums, dati) => new Promise((ok) => s.emit(notikums, dati, ok));
const body = (o) => new URLSearchParams(Object.entries(o).flatMap(([k, v]) => [].concat(v).map((x) => [k, String(x)])));
function savienot(galvenes = {}) {
  return new Promise((ok, nok) => {
    const s = io(BAZE, { transports: ['websocket'], extraHeaders: galvenes, reconnection: false, forceNew: true });
    s.once('connect', () => ok(s));
    s.once('connect_error', nok);
  });
}
function nakamais(s, notikums, ms = 10000) {
  return new Promise((ok, nok) => {
    const t = setTimeout(() => nok(new Error(`nesagaidīja ${notikums}`)), ms);
    s.once(notikums, (d) => { clearTimeout(t); ok(d); });
  });
}
// Ieraksta, kad katrs notikums pienāca (ms no sākuma)
function ierakstitaji(s, notikumi) {
  const z = [];
  for (const n of notikumi) s.on(n, (d) => z.push({ n, t: performance.now(), d }));
  return z;
}

const ieeja = await fetch(`${BAZE}/vaditajs/ieiet`, { method: 'POST', redirect: 'manual', body: body({ parole: PAROLE, atpakal: '/' }) });
const sikdatne = ieeja.headers.get('set-cookie').split(';')[0];

async function jaunaSpele() {
  const r = await fetch(`${BAZE}/vaditajs/speles`, {
    method: 'POST', redirect: 'manual', headers: { cookie: sikdatne },
    body: body({ temas: [1, 2, 3, 4], taimeris_s: 5, jautajumu_skaits: 10, deriguma_stundas: 1 }),
  });
  const speleId = Number(r.headers.get('location').match(/speles\/(\d+)/)[1]);
  const { rows: [s] } = await pool.query('SELECT kods FROM speles WHERE id = $1', [speleId]);
  const vaditajs = await savienot({ cookie: sikdatne });
  await emit(vaditajs, 'vaditajs:skatit', { speleId });
  const dalibnieki = [];
  for (const vards of ['Pauze1', 'Pauze2', 'Pauze3']) {
    const sock = await savienot();
    const atb = await emit(sock, 'pievienoties', { kods: s.kods, vards });
    await emit(sock, 'balsot', { temaId: 1 });
    dalibnieki.push({ sock, atb, vards });
  }
  return { speleId, kods: s.kods, vaditajs, dalibnieki };
}

// ---------- 1. Pauze, dubults "Sākt", atbilde pauzē, atgriešanās pauzē ----------
{
  const { speleId, vaditajs, dalibnieki } = await jaunaSpele();
  const zurnali = dalibnieki.map((d) => ierakstitaji(d.sock, ['gatavojies', 'jautajums']));
  const vZurnals = ierakstitaji(vaditajs, ['gatavojies', 'jautajums']);
  const t0 = performance.now();
  const [a1, a2] = await Promise.all([emit(vaditajs, 'sakt', { speleId }), emit(vaditajs, 'sakt', { speleId })]);
  const okSkaits = [a1, a2].filter((a) => a?.ok).length;
  parbaude('dubults "Sākt": sākta tieši viena kārta', okSkaits === 1, [a1, a2].map((a) => a.ok ? 'ok' : a.kluda).join(' | '));
  const { rows: [kartas] } = await pool.query('SELECT count(*)::int AS n FROM kartas WHERE spele_id = $1', [speleId]);
  parbaude('datubāzē viena kārta', kartas.n === 1);

  await gaidit(300);
  parbaude('visi dalībnieki un vadītājs saņēma "gatavojies"', [...zurnali, vZurnals].every((z) => z.some((e) => e.n === 'gatavojies')));
  const g = zurnali[0].find((e) => e.n === 'gatavojies')?.d;
  parbaude('"gatavojies" satur kārtas nr un tēmu, bez jautājuma', g?.kartaNr === 1 && typeof g.tema === 'string' && !('teksts' in g) && !('atbildes' in g));
  parbaude('pauzes laikā jautājums vēl nav izsūtīts', zurnali.every((z) => !z.some((e) => e.n === 'jautajums')));

  const atbPauze = await emit(dalibnieki[0].sock, 'atbildet', { nr: 1, izvele: 0 });
  parbaude('atbilde pauzes laikā noraidīta', atbPauze?.ok === false, atbPauze?.kluda);

  // Atgriešanās pauzes laikā: jauns savienojums ar to pašu dalībnieku
  dalibnieki[2].sock.disconnect();
  const atgriezies = await savienot();
  const atgZurnals = ierakstitaji(atgriezies, ['gatavojies', 'jautajums']);
  const atgAtb = await emit(atgriezies, 'pievienoties', { dalibnieksId: dalibnieki[2].atb.dalibnieks.id, zetons: dalibnieki[2].atb.zetons });
  await gaidit(200);
  const atgG = atgZurnals.find((e) => e.n === 'gatavojies');
  parbaude('atgriežoties pauzē: saņem "gatavojies" (nevis jautājumu)', atgAtb?.ok && atgG && !atgZurnals.some((e) => e.n === 'jautajums'),
    atgG ? `atlikuši ${atgG.d.atlikusiMs} ms` : '');
  dalibnieki[2].sock = atgriezies;
  zurnali[2] = atgZurnals;

  const j = await nakamais(dalibnieki[0].sock, 'jautajums', 5000).catch(() => null);
  await gaidit(100);
  const laiki = [...zurnali, vZurnals].map((z) => z.find((e) => e.n === 'jautajums')?.t);
  const pec = laiki.map((t) => Math.round(t - t0));
  parbaude('1. jautājums pienāk ~2 s pēc "Sākt" visiem', laiki.every(Boolean) && Math.min(...pec) >= PAUZE - 50 && Math.max(...pec) < PAUZE + 1200, pec.join(', ') + ' ms');
  parbaude('visi saņem jautājumu vienlaikus (< 150 ms starpība)', Math.max(...laiki) - Math.min(...laiki) < 150, `${Math.round(Math.max(...laiki) - Math.min(...laiki))} ms`);
  parbaude('taimeris sākas pēc pauzes (atlikuši ~5 s)', j?.atlikusiMs > 4700 && j?.atlikusiMs <= 5000, `${j?.atlikusiMs} ms`);
  parbaude('jautajums bez pareizās atbildes', j && !('pareiza' in j) && !('pareizaIdx' in j));

  const { rows: [laiks] } = await pool.query(
    `SELECT extract(epoch FROM kj.paradits_laiks - k.sakums) * 1000 AS ms
       FROM kartas k JOIN kartas_jautajumi kj ON kj.karta_id = k.id AND kj.seciba = 1 WHERE k.spele_id = $1`,
    [speleId],
  );
  parbaude('paradits_laiks ierakstīts pēc pauzes', Number(laiks.ms) >= PAUZE - 50, `${Math.round(laiks.ms)} ms pēc kārtas izveides`);

  // Reakcijas laiks skaitās no jautājuma, ne no "Sākt"
  await gaidit(400);
  await emit(dalibnieki[0].sock, 'atbildet', { nr: 1, izvele: 0 });
  const { rows: [reak] } = await pool.query(
    `SELECT a.reakcija_ms FROM atbildes_speletaju a JOIN kartas k ON k.id = a.karta_id WHERE k.spele_id = $1`,
    [speleId],
  );
  parbaude('reakcijas laiks skaitās no jautājuma izsūtīšanas', reak && reak.reakcija_ms < 1500, `${reak?.reakcija_ms} ms`);

  await emit(vaditajs, 'beigt', { speleId });
  for (const d of dalibnieki) d.sock.disconnect();
  vaditajs.disconnect();
}

// ---------- 2. "Beigt spēli" pauzes laikā ----------
{
  const { speleId, vaditajs, dalibnieki } = await jaunaSpele();
  const z = ierakstitaji(dalibnieki[0].sock, ['gatavojies', 'jautajums', 'statistika']);
  const sakts = await emit(vaditajs, 'sakt', { speleId });
  await gaidit(500);
  const beigts = await emit(vaditajs, 'beigt', { speleId });
  parbaude('"Beigt" pauzes laikā: pieņemts', sakts?.ok && beigts?.ok);
  await gaidit(PAUZE + 1500);
  parbaude('"Beigt" pauzes laikā: jautājums netika izsūtīts', z.some((e) => e.n === 'gatavojies') && !z.some((e) => e.n === 'jautajums'));
  parbaude('"Beigt" pauzes laikā: dalībnieki saņem gala statistiku', z.some((e) => e.n === 'statistika' && e.d.beigusies));
  const { rows: [r] } = await pool.query(
    `SELECT count(*) FILTER (WHERE kj.paradits_laiks IS NOT NULL)::int AS paraditi, s.statuss
       FROM speles s JOIN kartas k ON k.spele_id = s.id JOIN kartas_jautajumi kj ON kj.karta_id = k.id
      WHERE s.id = $1 GROUP BY s.statuss`,
    [speleId],
  );
  parbaude('"Beigt" pauzes laikā: neviens jautājums nav atzīmēts kā parādīts, spēle beigusies', r.paraditi === 0 && r.statuss === 'beigusies');
  for (const d of dalibnieki) d.sock.disconnect();
  vaditajs.disconnect();
}

await pool.end();
console.log(kluduSkaits ? `\n${kluduSkaits} pārbaudes neizdevās.` : '\nVisas pārbaudes izdevās.');
process.exit(kluduSkaits ? 1 : 0);
