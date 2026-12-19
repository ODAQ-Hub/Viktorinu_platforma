// 5 lietotnes ekrānuzņēmumi lietotāja pamācībai (docs/ekranuznemumi/lietotne/). Palaist pret TESTA datubāzi.
//   BAZE=http://localhost:3124 PAROLE=<testa parole> EDGE=<msedge.exe> MAPE=docs/ekranuznemumi/lietotne node scripts/ekrans-dokumentacija.mjs
// 1 tēmu bibliotēka ar meklēšanu (telefons) · 2 jautājuma forma ar datu pārbaudes paziņojumiem (telefons)
// 3 uzgaidāmā telpa ar balsošanu (telefons) · 4 jautājums ar taimeri (telefons) · 5 vadītāja panelis ar kārtas statistiku (dators)
import { io } from 'socket.io-client';
import { palaistParluku } from './parluks.mjs';

const { BAZE = 'http://localhost:3124', PAROLE, EDGE, MAPE = '.' } = process.env;
if (!PAROLE || !EDGE) throw new Error('Norādi PAROLE un EDGE.');
const gaidit = (ms) => new Promise((r) => setTimeout(r, ms));
const emit = (s, n, d) => new Promise((ok) => s.emit(n, d, ok));
const body = (o) => new URLSearchParams(Object.entries(o).flatMap(([k, v]) => [].concat(v).map((x) => [k, String(x)])));

const ieeja = await fetch(`${BAZE}/vaditajs/ieiet`, { method: 'POST', redirect: 'manual', body: body({ parole: PAROLE, atpakal: '/' }) });
const sikdatne = ieeja.headers.get('set-cookie').split(';')[0];
const sikdatnesVertiba = sikdatne.split('=').slice(1).join('=');

const parluks = await palaistParluku({ izpildamais: EDGE, mape: MAPE });
const D = parluks.lapa;
await D.izmers(390, 844, true);

// 1. Tēmu bibliotēka ar meklēšanu (publiska)
await D.atvert(`${BAZE}/temas?q=upe`);
await D.uznemt('biblioteka.png');

// 2. Jautājuma forma: vadītājs iesniedz nepilnīgu jautājumu → latviski kļūdu paziņojumi
await D.sikdatne('vaditajs', sikdatnesVertiba, BAZE);
await D.atvert(`${BAZE}/vaditajs/temas/1/jautajumi/jauns`);
await D.izpildit(`(() => {
  const f = document.querySelector('form.kartite');
  f.noValidate = true;
  f.querySelector('#teksts').value = 'Kura ir garākā upe Latvijā?';
  f.querySelector('#atbilde1').value = 'Gauja';
  f.querySelector('#atbilde2').value = 'Venta';
  f.requestSubmit();
})()`);
await gaidit(1500);
await D.izpildit('window.scrollTo(0, 0)');
await D.uznemt('forma-kludas.png');
// Dalībnieka lapā vadītāja sīkdatne nav vajadzīga
await D.cdp('Network.clearBrowserCookies');

// Spēle: 4 tēmas, 10 s, 10 jautājumi
const r = await fetch(`${BAZE}/vaditajs/speles`, {
  method: 'POST', redirect: 'manual', headers: { cookie: sikdatne },
  body: body({ temas: [1, 2, 3, 4], taimeris_s: 10, jautajumu_skaits: 10, deriguma_stundas: 3 }),
});
const speleId = Number(r.headers.get('location').match(/(\d+)$/)[1]);
const html = await (await fetch(`${BAZE}/vaditajs/speles/${speleId}`, { headers: { cookie: sikdatne } })).text();
const kods = html.match(/class="spele-kods">(\d{6})</)[1];

// Roboti ar dažādu ātrumu un balsīm
const roboti = [];
for (const [vards, tema, aizture] of [['Komēta', 3, 1500], ['Pūce', 3, 3500], ['Lācis', 1, 2500], ['Vāvere', 2, 5000]]) {
  const s = io(BAZE, { transports: ['websocket'] });
  await new Promise((ok) => s.once('connect', ok));
  await emit(s, 'pievienoties', { kods, vards });
  await emit(s, 'balsot', { temaId: tema });
  s.on('jautajums', (j) => setTimeout(() => s.emit('atbildet', { nr: j.nr, izvele: Math.floor(Math.random() * 4) }, () => {}), aizture + Math.random() * 2000));
  roboti.push(s);
}
const verotajs = roboti[0];

// 3. Uzgaidāmā telpa: dalībnieks "Zibens" pievienojas un nobalso
await D.atvert(`${BAZE}/join?kods=${kods}`);
await D.izpildit(`document.querySelector('#vards').value='Zibens'; document.querySelector('[data-forma]').requestSubmit();`);
await gaidit(1500);
await D.izpildit(`document.querySelectorAll('.balss-poga')[2].click()`);
await gaidit(1000);
await D.uznemt('uzgaidama-telpa.png');

const V = await parluks.jaunaLapa();
await V.sikdatne('vaditajs', sikdatnesVertiba, BAZE);
await V.izmers(1280, 900, false);
await V.atvert(`${BAZE}/vaditajs/speles/${speleId}`);

// 4. Jautājums ar taimeri (dalībnieks vēl domā)
const pirmais = new Promise((ok) => verotajs.once('jautajums', ok));
await V.izpildit(`document.querySelector('[data-sakt]').click()`);
await pirmais;
await gaidit(3000);
await D.uznemt('jautajums.png');
// Turpmākajos jautājumos dalībnieks atbild pēc ~2 s
verotajs.on('jautajums', () => setTimeout(() => D.izpildit(`document.querySelectorAll('.atbilde-poga')[${Math.floor(Math.random() * 4)}]?.click()`), 2000));
await D.izpildit(`document.querySelectorAll('.atbilde-poga')[0].click()`);

// 5. Vadītāja panelis pēc kārtas: reitings un nominācijas
await new Promise((ok) => verotajs.once('statistika', ok));
await gaidit(1500);
await V.uznemt('panelis-statistika.png');

parluks.aizvert();
// Testa zarā neatstājam nebeigtu spēli
const beidzejs = io(BAZE, { transports: ['websocket'], extraHeaders: { cookie: sikdatne } });
await new Promise((ok) => beidzejs.once('connect', ok));
await emit(beidzejs, 'beigt', { speleId });
beidzejs.close();
for (const s of roboti) s.close();
process.exit(0);
