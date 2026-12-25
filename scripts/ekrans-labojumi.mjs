// Ekrānuzņēmumi decembra labojumiem telefona izmērā (390×844) un vadītāja panelim datorā:
// spēles izveide (5–20 s), tēmas dzēšanas apstiprinājums, "Gatavojies!" (dalībnieks un vadītājs),
// pareizā atbilde uzreiz pēc tam, kad visi atbildējuši.
//   BAZE=http://localhost:3124 PAROLE=<testa parole> EDGE=<msedge.exe> MAPE=<mape> node scripts/ekrans-labojumi.mjs
import { io } from 'socket.io-client';
import { palaistParluku } from './parluks.mjs';

const { BAZE = 'http://localhost:3124', PAROLE, EDGE, MAPE = '.' } = process.env;
if (!PAROLE || !EDGE) throw new Error('Norādi PAROLE un EDGE.');
const gaidit = (ms) => new Promise((r) => setTimeout(r, ms));
const emit = (s, n, d) => new Promise((ok) => s.emit(n, d, ok));
const body = (o) => new URLSearchParams(Object.entries(o).flatMap(([k, v]) => [].concat(v).map((x) => [k, String(x)])));

const ieeja = await fetch(`${BAZE}/vaditajs/ieiet`, { method: 'POST', redirect: 'manual', body: body({ parole: PAROLE, atpakal: '/' }) });
const sikdatne = ieeja.headers.get('set-cookie').split(';')[0];
const [cNosaukums, cVertiba] = sikdatne.split('=');

const parluks = await palaistParluku({ izpildamais: EDGE, mape: MAPE });
const V = parluks.lapa; // vadītājs (pieteicies)
await V.sikdatne(cNosaukums, cVertiba, BAZE);
await V.izmers(390, 844, true);

// 1. Spēles izveide: taimeris 5–20 s
await V.atvert(`${BAZE}/vaditajs/speles`);
const opcijas = await V.izpildit(`[...document.querySelectorAll('#taimeris_s option')].map(o => o.value).join(',')`);
console.log('taimera izvēles:', opcijas);
await V.izpildit(`document.querySelector('#taimeris_s').scrollIntoView({block:'center'})`);
await V.uznemt('1-taimeris.png');

// 2. Tēmas dzēšanas apstiprinājums (jauna nespēlēta tēma)
const r = await fetch(`${BAZE}/vaditajs/temas`, { method: 'POST', redirect: 'manual', headers: { cookie: sikdatne }, body: body({ nosaukums: `Ekrāna tēma ${Date.now()}`, apraksts: 'Dzēšanas piemērs' }) });
const temaId = r.headers.get('location').match(/temas\/(\d+)/)[1];
await V.atvert(`${BAZE}/temas/${temaId}`);
await V.uznemt('2-tema-ar-dzest.png');
await V.atvert(`${BAZE}/vaditajs/temas/${temaId}/dzest`);
await V.uznemt('3-dzest-apstiprinajums.png');
await V.izpildit(`[...document.querySelectorAll('a')].find(a => a.textContent === 'Atcelt').click()`);
await gaidit(1200);
console.log('pēc "Atcelt":', await V.izpildit('location.pathname'));

// 3. Spēle: dalībnieks "Zibens" telefonā, vadītājs datorā, 2 roboti
const s = await fetch(`${BAZE}/vaditajs/speles`, { method: 'POST', redirect: 'manual', headers: { cookie: sikdatne }, body: body({ temas: [1, 2, 3, 4], taimeris_s: 20, jautajumu_skaits: 10, deriguma_stundas: 1 }) });
const speleId = s.headers.get('location').match(/(\d+)$/)[1];
const html = await (await fetch(`${BAZE}/vaditajs/speles/${speleId}`, { headers: { cookie: sikdatne } })).text();
const kods = html.match(/class="spele-kods">(\d{6})</)[1];

const D = await parluks.jaunaLapa();
await D.izmers(390, 844, true);
await D.atvert(`${BAZE}/join?kods=${kods}`);
await D.izpildit(`document.querySelector('#vards').value='Zibens'; document.querySelector('[data-forma]').requestSubmit();`);
await gaidit(1200);
const roboti = [];
for (const vards of ['Komēta', 'Pūce']) {
  const sock = io(BAZE, { transports: ['websocket'] });
  await new Promise((ok) => sock.once('connect', ok));
  await emit(sock, 'pievienoties', { kods, vards });
  await emit(sock, 'balsot', { temaId: 1 });
  sock.on('jautajums', (j) => setTimeout(() => sock.emit('atbildet', { nr: j.nr, izvele: 0 }, () => {}), 700));
  roboti.push(sock);
}
await V.izmers(1280, 900, false);
await V.atvert(`${BAZE}/vaditajs/speles/${speleId}`, 1500);

// "Sākt" no vadītāja paneļa, ekrānuzņēmumi pauzes laikā
await V.izpildit(`document.querySelector('[data-sakt]').click()`);
await gaidit(1200);
await D.uznemt('4-gatavojies-telefons.png');
await V.uznemt('5-gatavojies-panelis.png');

// Pirmais jautājums: Zibens atbild, roboti arī → pareizā atbilde ~0,5 s pēc pēdējās, nevis pēc 20 s
await gaidit(2500);
await D.izpildit(`document.querySelector('[data-j-atbildes] button').click()`);
await gaidit(1500);
await D.uznemt('6-visi-atbildejusi-telefons.png');
await V.uznemt('7-visi-atbildejusi-panelis.png');

await emit(io(BAZE, { transports: ['websocket'], extraHeaders: { cookie: sikdatne } }), 'beigt', { speleId: Number(speleId) });
for (const sock of roboti) sock.disconnect();
parluks.aizvert();
process.exit(0);
