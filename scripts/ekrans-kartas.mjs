// Ekrānuzņēmumi kārtu statistikai: kārtas rezultāti, nākamās kārtas balsošana, spēles beigas, rezultātu lapa.
//   BAZE=http://localhost:3124 PAROLE=<testa parole> EDGE=<msedge.exe> MAPE=<mape> node scripts/ekrans-kartas.mjs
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

// Roboti ar dažādu ātrumu; atbild nejauši
const roboti = [];
for (const [vards, aizture] of [['Komēta', 1500], ['Pūce', 4000], ['Lācis', 2500], ['Vāvere', 6000]]) {
  const s = io(BAZE, { transports: ['websocket'] });
  await new Promise((ok) => s.once('connect', ok));
  await emit(s, 'pievienoties', { kods, vards });
  s.on('jautajums', (j) => setTimeout(() => s.emit('atbildet', { nr: j.nr, izvele: Math.floor(Math.random() * 4) }, () => {}), aizture + Math.random() * 2000));
  roboti.push(s);
}
const verotajs = roboti[0];
await emit(verotajs, 'balsot', { temaId: 3 });

const parluks = await palaistParluku({ izpildamais: EDGE, mape: MAPE });
const D = parluks.lapa;
await D.izmers(390, 844, true);
await D.atvert(`${BAZE}/join?kods=${kods}`);
await D.izpildit(`document.querySelector('#vards').value='Zibens'; document.querySelector('[data-forma]').requestSubmit();`);
verotajs.on('jautajums', () => setTimeout(() => D.izpildit(`document.querySelectorAll('.atbilde-poga')[${Math.floor(Math.random() * 4)}].click()`), 1000));

const V = await parluks.jaunaLapa();
await V.sikdatne('vaditajs', sikdatne.split('=').slice(1).join('='), BAZE);
await V.izmers(1280, 900, false);
await V.atvert(`${BAZE}/vaditajs/speles/${speleId}`);
await V.izpildit(`document.querySelector('[data-sakt]').click()`);

// 1. kārtas rezultāti
await new Promise((ok) => verotajs.once('statistika', ok));
await gaidit(1000);
await D.uznemt('kartas-1-dalibnieks-rezultati.png');
await V.uznemt('kartas-2-panelis-rezultati.png');

// Nākamā kārta → balsošana par atlikušajām tēmām
await V.izpildit(`document.querySelector('[data-nakama]').click()`);
await gaidit(1200);
await D.izpildit(`document.querySelectorAll('.balss-poga')[1].click()`);
await gaidit(800);
await D.uznemt('kartas-3-dalibnieks-balso-2.png');
await V.uznemt('kartas-4-panelis-balsosana-2.png');

// Beigt spēli (apstiprinājuma logu apstiprinām automātiski)
await V.izpildit(`window.confirm = () => true; document.querySelector('[data-beigt]').click()`);
await gaidit(1500);
await D.uznemt('kartas-5-dalibnieks-beigas.png');
await V.uznemt('kartas-6-panelis-beigas.png');

// Publiskā rezultātu lapa
await D.atvert(`${BAZE}/speles/${speleId}`);
await D.uznemt('kartas-7-rezultati-telefons.png');
await V.atvert(`${BAZE}/speles/1`);
await V.uznemt('kartas-8-demo-rezultati-dators.png');

parluks.aizvert();
// Testa zarā neatstājam atvērtu spēli
const beidzejs = io(BAZE, { transports: ['websocket'], extraHeaders: { cookie: sikdatne } });
await new Promise((ok) => beidzejs.once('connect', ok));
await emit(beidzejs, 'beigt', { speleId: Number(speleId) });
beidzejs.close();
for (const s of roboti) s.close();
process.exit(0);
