// Ekrānuzņēmumi uzgaidāmajai telpai (dalībnieks telefonā + vadītāja panelis).
// Palaist pret TESTA datubāzi:
//   BAZE=http://localhost:3124 PAROLE=<testa parole> EDGE=<msedge.exe> MAPE=<izvades mape> node scripts/ekrans-telpa.mjs
import { io } from 'socket.io-client';
import { palaistParluku } from './parluks.mjs';

const { BAZE = 'http://localhost:3124', PAROLE, EDGE, MAPE = '.' } = process.env;
if (!PAROLE || !EDGE) throw new Error('Norādi PAROLE un EDGE.');
const emit = (s, n, d) => new Promise((ok) => s.emit(n, d, ok));
const gaidit = (ms) => new Promise((r) => setTimeout(r, ms));

// Vadītājs: pieteikšanās un spēle
const body = (o) => new URLSearchParams(Object.entries(o).flatMap(([k, v]) => [].concat(v).map((x) => [k, String(x)])));
const ieeja = await fetch(`${BAZE}/vaditajs/ieiet`, { method: 'POST', redirect: 'manual', body: body({ parole: PAROLE, atpakal: '/' }) });
const sikdatne = ieeja.headers.get('set-cookie').split(';')[0];
const r = await fetch(`${BAZE}/vaditajs/speles`, {
  method: 'POST', redirect: 'manual', headers: { cookie: sikdatne },
  body: body({ temas: [1, 2, 3, 4], taimeris_s: 15, jautajumu_skaits: 10, deriguma_stundas: 3 }),
});
const speleId = r.headers.get('location').match(/(\d+)$/)[1];
const html = await (await fetch(`${BAZE}/vaditajs/speles/${speleId}`, { headers: { cookie: sikdatne } })).text();
const kods = html.match(/class="spele-kods">(\d{6})</)[1];

// Daži izdomāti dalībnieki ar balsīm
const klienti = [];
for (const [vards, tema] of [['Komēta', 3], ['Pūce', 3], ['Lācis', 1], ['Vāvere', null], ['Ezītis', 4]]) {
  const s = io(BAZE, { transports: ['websocket'] });
  await new Promise((ok) => s.once('connect', ok));
  await new Promise((ok) => s.emit('pievienoties', { kods, vards }, ok));
  if (tema) await new Promise((ok) => s.emit('balsot', { temaId: tema }, ok));
  klienti.push(s);
}
klienti.at(-1).close(); // viens bezsaistē

// Pārlūks
const parluks = await palaistParluku({ izpildamais: EDGE, mape: MAPE });
const { izmers, atvert, izpildit, uznemt, sikdatne: iestatitSikdatni } = parluks.lapa;

// 1. Pievienošanās telefonā
await izmers(390, 844, true);
await atvert(`${BAZE}/join?kods=${kods}`);
await uznemt('telpa-1-pievienoties.png');

// 2. Kļūda: vārds aizņemts
await izpildit(`document.querySelector('#vards').value='pūce'; document.querySelector('[data-forma]').requestSubmit();`);
await gaidit(800);
await uznemt('telpa-2-kluda.png');

// 3. Uzgaidāmā telpa pēc pievienošanās un balsošanas
await izpildit(`document.querySelector('#vards').value='Zibens'; document.querySelector('[data-forma]').requestSubmit();`);
await gaidit(1000);
await izpildit(`document.querySelectorAll('.balss-poga')[2].click();`);
await gaidit(800);
await uznemt('telpa-3-dalibnieks.png');

// 4. Atjaunošana: identitāte no localStorage
await atvert(`${BAZE}/join?kods=${kods}`);
const v = await izpildit(`document.querySelector('[data-vards]').textContent + ' | balss: ' + (document.querySelector('.balss-poga.izveleta')?.firstChild.textContent ?? 'nav')`);
console.log('pēc atjaunošanas:', v);

// 5. Vadītāja panelis telefonā un datorā
await iestatitSikdatni('vaditajs', sikdatne.split('=').slice(1).join('='), BAZE);
await atvert(`${BAZE}/vaditajs/speles/${speleId}`);
await uznemt('telpa-4-panelis-telefons.png');
await izmers(1280, 900, false);
await atvert(`${BAZE}/vaditajs/speles/${speleId}`);
await uznemt('telpa-5-panelis-dators.png');
await atvert(`${BAZE}/vaditajs/speles`);
await uznemt('telpa-6-speles-dators.png');

parluks.aizvert();
// Testa zarā neatstājam atvērtu spēli
const beidzejs = io(BAZE, { transports: ['websocket'], extraHeaders: { cookie: sikdatne } });
await new Promise((ok) => beidzejs.once('connect', ok));
await emit(beidzejs, 'beigt', { speleId: Number(speleId) });
beidzejs.close();
for (const s of klienti) s.close();
process.exit(0);
