// Ekrānuzņēmumi spēles gaitai: neizšķirts, jautājums, pieņemta izvēle, pareizā atbilde, kārtas rezultāti.
// Dalībnieks "Zibens" telefonā (pārlūkā), vadītājs datorā (pārlūkā), 3 roboti caur Socket.IO.
//   BAZE=http://localhost:3124 PAROLE=<testa parole> EDGE=<msedge.exe> MAPE=<mape> node scripts/ekrans-spele.mjs
import { io } from 'socket.io-client';
import { palaistParluku } from './parluks.mjs';

const { BAZE = 'http://localhost:3124', PAROLE, EDGE, MAPE = '.' } = process.env;
if (!PAROLE || !EDGE) throw new Error('Norādi PAROLE un EDGE.');
const gaidit = (ms) => new Promise((r) => setTimeout(r, ms));
const emit = (s, n, d) => new Promise((ok) => s.emit(n, d, ok));
const body = (o) => new URLSearchParams(Object.entries(o).flatMap(([k, v]) => [].concat(v).map((x) => [k, String(x)])));

const ieeja = await fetch(`${BAZE}/vaditajs/ieiet`, { method: 'POST', redirect: 'manual', body: body({ parole: PAROLE, atpakal: '/' }) });
const sikdatne = ieeja.headers.get('set-cookie').split(';')[0];
const r = await fetch(`${BAZE}/vaditajs/speles`, {
  method: 'POST', redirect: 'manual', headers: { cookie: sikdatne },
  body: body({ temas: [1, 2, 3, 4], taimeris_s: 10, jautajumu_skaits: 10, deriguma_stundas: 3 }),
});
const speleId = r.headers.get('location').match(/(\d+)$/)[1];
const html = await (await fetch(`${BAZE}/vaditajs/speles/${speleId}`, { headers: { cookie: sikdatne } })).text();
const kods = html.match(/class="spele-kods">(\d{6})</)[1];

// Roboti: balsis 1:1 (neizšķirts), atbild nejauši pēc 1–5 s
const roboti = [];
for (const [vards, tema] of [['Komēta', 1], ['Pūce', 2], ['Lācis', null]]) {
  const s = io(BAZE, { transports: ['websocket'] });
  await new Promise((ok) => s.once('connect', ok));
  await emit(s, 'pievienoties', { kods, vards });
  if (tema) await emit(s, 'balsot', { temaId: tema });
  s.on('jautajums', (j) => setTimeout(() => s.emit('atbildet', { nr: j.nr, izvele: Math.floor(Math.random() * 4) }, () => {}), 1000 + Math.random() * 4000));
  roboti.push(s);
}
const verotajs = roboti[0];
const nakamais = (n) => new Promise((ok) => verotajs.once(n, ok));

const parluks = await palaistParluku({ izpildamais: EDGE, mape: MAPE });
const D = parluks.lapa;
await D.izmers(390, 844, true);
await D.atvert(`${BAZE}/join?kods=${kods}`);
await D.izpildit(`document.querySelector('#vards').value='Zibens'; document.querySelector('[data-forma]').requestSubmit();`);

const V = await parluks.jaunaLapa();
await V.sikdatne('vaditajs', sikdatne.split('=').slice(1).join('='), BAZE);
await V.izmers(1280, 900, false);
await V.atvert(`${BAZE}/vaditajs/speles/${speleId}`);

// 1. Neizšķirts
await V.izpildit(`document.querySelector('[data-sakt]').click()`);
await gaidit(800);
await V.uznemt('spele-1-neizskirts.png');

// 2. Jautājums (dalībnieks vēl nav atbildējis)
const pirmais = nakamais('jautajums');
await V.izpildit(`document.querySelector('[data-neizskirts-pogas] button').click()`);
await pirmais;
await gaidit(2500);
await D.uznemt('spele-2-jautajums.png');

// 3. Izvēle pieņemta
await D.izpildit(`document.querySelectorAll('.atbilde-poga')[1].click()`);
await gaidit(2500);
await D.uznemt('spele-3-pienemta.png');
await V.uznemt('spele-4-panelis-jautajums.png');

// 4. Pareizā atbilde
await nakamais('pareiza_atbilde');
await gaidit(500);
await D.uznemt('spele-5-pareiza.png');
await V.uznemt('spele-6-panelis-pareiza.png');

// Pārējos jautājumus dalībnieks atbild nejauši
verotajs.on('jautajums', () => setTimeout(() => D.izpildit(`document.querySelectorAll('.atbilde-poga')[${Math.floor(Math.random() * 4)}].click()`), 1500));
await new Promise((ok) => verotajs.once('statistika', ok));
await gaidit(1000);
await D.uznemt('spele-7-rezultati.png');
await V.uznemt('spele-8-panelis-rezultati.png');

parluks.aizvert();
// Testa zarā neatstājam atvērtu spēli
const beidzejs = io(BAZE, { transports: ['websocket'], extraHeaders: { cookie: sikdatne } });
await new Promise((ok) => beidzejs.once('connect', ok));
await emit(beidzejs, 'beigt', { speleId: Number(speleId) });
beidzejs.close();
for (const s of roboti) s.close();
process.exit(0);
