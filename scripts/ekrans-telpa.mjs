// Ekrānuzņēmumi uzgaidāmajai telpai (dalībnieks telefonā + vadītāja panelis).
// Palaist pret TESTA datubāzi:
//   BAZE=http://localhost:3124 PAROLE=<testa parole> EDGE=<msedge.exe> MAPE=<izvades mape> node scripts/ekrans-telpa.mjs
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { io } from 'socket.io-client';

const { BAZE = 'http://localhost:3124', PAROLE, EDGE, MAPE = '.' } = process.env;
if (!PAROLE || !EDGE) throw new Error('Norādi PAROLE un EDGE.');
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
const ports = 9333;
const profils = mkdtempSync(path.join(tmpdir(), 'edge-'));
const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${ports}`, `--user-data-dir=${profils}`, 'about:blank'], { stdio: 'ignore' });
let lapa;
for (let i = 0; i < 50 && !lapa; i++) {
  await gaidit(200);
  lapa = await fetch(`http://127.0.0.1:${ports}/json/list`).then((x) => x.json()).then((l) => l.find((t) => t.type === 'page')).catch(() => null);
}
const ws = new WebSocket(lapa.webSocketDebuggerUrl);
await new Promise((ok) => ws.addEventListener('open', ok));
let nr = 0;
const gaida = new Map();
ws.addEventListener('message', (e) => {
  const z = JSON.parse(e.data);
  if (z.id && gaida.has(z.id)) { gaida.get(z.id)(z); gaida.delete(z.id); }
});
const cdp = (method, params = {}) => new Promise((ok) => { const id = ++nr; gaida.set(id, ok); ws.send(JSON.stringify({ id, method, params })); });
const izpildit = (expr) => cdp('Runtime.evaluate', { expression: expr, awaitPromise: true });

async function izmers(platums, augstums, telefons) {
  await cdp('Emulation.setDeviceMetricsOverride', { width: platums, height: augstums, deviceScaleFactor: telefons ? 2 : 1, mobile: telefons });
}
async function atvert(adrese) {
  await cdp('Page.navigate', { url: adrese });
  await gaidit(1500);
}
async function uznemt(fails) {
  const { result } = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  writeFileSync(path.join(MAPE, fails), Buffer.from(result.data, 'base64'));
  console.log('saglabāts', fails);
}

await cdp('Page.enable');
await cdp('Runtime.enable');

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
const { result: { result: v } } = await izpildit(`document.querySelector('[data-vards]').textContent + ' | balss: ' + (document.querySelector('.balss-poga.izveleta')?.firstChild.textContent ?? 'nav')`);
console.log('pēc atjaunošanas:', v.value);

// 5. Vadītāja panelis telefonā un datorā
await cdp('Network.enable');
await cdp('Network.setCookie', { name: 'vaditajs', value: sikdatne.split('=').slice(1).join('='), url: BAZE });
await atvert(`${BAZE}/vaditajs/speles/${speleId}`);
await uznemt('telpa-4-panelis-telefons.png');
await izmers(1280, 900, false);
await atvert(`${BAZE}/vaditajs/speles/${speleId}`);
await uznemt('telpa-5-panelis-dators.png');
await atvert(`${BAZE}/vaditajs/speles`);
await uznemt('telpa-6-speles-dators.png');

ws.close();
edge.kill();
for (const s of klienti) s.close();
process.exit(0);
