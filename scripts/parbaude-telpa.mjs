// Uzgaidāmās telpas integrācijas pārbaude ar īstiem Socket.IO klientiem.
// Palaist pret TESTA datubāzi (raksta datus!):
//   BAZE=http://localhost:3124 PAROLE=<testa parole> node scripts/parbaude-telpa.mjs
import { io } from 'socket.io-client';

const BAZE = process.env.BAZE ?? 'http://localhost:3124';
const PAROLE = process.env.PAROLE;
if (!PAROLE) throw new Error('Norādi PAROLE (vadītāja testa parole).');

let kluduSkaits = 0;
function parbaude(nosaukums, ok, info = '') {
  if (!ok) kluduSkaits++;
  console.log(`${ok ? '✔' : '✖'} ${nosaukums}${info ? `  [${info}]` : ''}`);
}

async function forma(cels, dati, sikdatne) {
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(dati)) for (const x of [].concat(v)) body.append(k, String(x));
  return fetch(BAZE + cels, {
    method: 'POST',
    redirect: 'manual',
    headers: { 'content-type': 'application/x-www-form-urlencoded', ...(sikdatne ? { cookie: sikdatne } : {}) },
    body,
  });
}

function savienot(galvenes = {}) {
  return new Promise((ok, nok) => {
    const s = io(BAZE, { transports: ['websocket'], extraHeaders: galvenes, reconnection: false, forceNew: true });
    s.once('connect', () => ok(s));
    s.once('connect_error', (e) => nok(e));
  });
}

const emit = (s, notikums, dati) => new Promise((ok) => s.emit(notikums, dati, ok));
const gaidit = (ms) => new Promise((r) => setTimeout(r, ms));
// Gaida nākamo telpas stāvokli, kas atbilst nosacījumam (vecāki izsūtījumi var pienākt vēlāk par ack)
function nakamaTelpa(s, nosacijums = () => true, ms = 3000) {
  return new Promise((ok) => {
    const t = setTimeout(() => { s.off('telpa:atjaunota', f); ok(null); }, ms);
    function f(st) {
      if (!nosacijums(st)) return;
      clearTimeout(t);
      s.off('telpa:atjaunota', f);
      ok(st);
    }
    s.on('telpa:atjaunota', f);
  });
}

// ---------- Vadītājs ----------
const ieeja = await forma('/vaditajs/ieiet', { parole: PAROLE, atpakal: '/vaditajs/speles' });
const sikdatne = ieeja.headers.get('set-cookie')?.split(';')[0];
parbaude('vadītājs piesakās', ieeja.status === 303 && Boolean(sikdatne));

let r = await forma('/vaditajs/speles', { temas: [1, 2, 3], taimeris_s: 15, jautajumu_skaits: 10, deriguma_stundas: 3 }, sikdatne);
let html = await r.text();
parbaude('spēle ar 3 tēmām: noraidīta', r.status === 422 && html.includes('Izvēlies tieši 4 tēmas'));

r = await forma('/vaditajs/speles', { temas: [1, 2, 3, 4], taimeris_s: 25, jautajumu_skaits: 13, deriguma_stundas: 3 }, sikdatne);
html = await r.text();
parbaude('taimeris 25 s un 13 jautājumi: noraidīti', r.status === 422 && html.includes('no 10 līdz 20 sekundēm') && html.includes('no 10 līdz 12'));

r = await forma('/vaditajs/temas', { nosaukums: `Mazā tēma ${Date.now()}`, apraksts: '' }, sikdatne);
const mazaTemaId = Number(r.headers.get('location')?.match(/temas\/(\d+)/)?.[1]);
r = await forma('/vaditajs/speles', { temas: [1, 2, 3, mazaTemaId], taimeris_s: 15, jautajumu_skaits: 10, deriguma_stundas: 3 }, sikdatne);
html = await r.text();
parbaude('tēma ar 0 jautājumiem: noraidīta', r.status === 422 && html.includes('mazāk jautājumu nekā spēles jautājumu skaits'));

r = await forma('/vaditajs/speles', { temas: [1, 2, 3, 4], taimeris_s: 15, jautajumu_skaits: 10, deriguma_stundas: 3 });
parbaude('bez sesijas spēli izveidot nevar', r.status === 401);

r = await forma('/vaditajs/speles', { temas: [1, 2, 3, 4], taimeris_s: 12, jautajumu_skaits: 11, deriguma_stundas: 3 }, sikdatne);
const speleId = Number(r.headers.get('location')?.match(/speles\/(\d+)/)?.[1]);
html = await (await fetch(`${BAZE}/vaditajs/speles/${speleId}`, { headers: { cookie: sikdatne } })).text();
const kods = html.match(/class="spele-kods">(\d{6})</)?.[1];
parbaude('spēle izveidota ar 6 ciparu kodu', Boolean(speleId && kods), `id ${speleId}, kods ${kods}`);

// ---------- Socket.IO ----------
await savienot({ origin: 'http://ļauna-vietne.lv' }).then(
  (s) => { s.close(); parbaude('svešas vietnes savienojums: noraidīts', false); },
  () => parbaude('svešas vietnes savienojums: noraidīts', true),
);

const vaditajs = await savienot({ cookie: sikdatne });
const svesais = await savienot();
let a = await emit(svesais, 'vaditajs:skatit', { speleId });
parbaude('vaditajs:skatit bez sesijas: noraidīts', a.ok === false, a.kluda);
a = await emit(vaditajs, 'vaditajs:skatit', { speleId });
parbaude('vaditajs:skatit ar sesiju', a.ok === true);

const A = await savienot();
a = await emit(A, 'pievienoties', { kods: '000000', vards: 'Zibens' });
parbaude('nepareizs kods', !a.ok && a.kluda.includes('Nepareizs spēles kods'), a.kluda);
a = await emit(A, 'pievienoties', { kods: '12ab', vards: 'Zibens' });
parbaude('kods nav 6 cipari', !a.ok && a.kluda.includes('6 cipariem'), a.kluda);
a = await emit(A, 'pievienoties', { kods, vards: 'Zi' });
parbaude('vārds īsāks par 3', !a.ok && a.kluda.includes('vismaz 3'), a.kluda);
a = await emit(A, 'pievienoties', { kods, vards: 'x'.repeat(21) });
parbaude('vārds garāks par 20', !a.ok && a.kluda.includes('garāks par 20'), a.kluda);

const vaditajaTelpa = nakamaTelpa(vaditajs, (s) => s.dalibnieki.some((d) => d.vards === 'Zibens'));
a = await emit(A, 'pievienoties', { kods, vards: '  Zibens ' });
parbaude('pievienojas "Zibens" (atstarpes noņemtas)', a.ok && a.dalibnieks.vards === 'Zibens' && typeof a.zetons === 'string');
const A_id = a.dalibnieks.id;
const A_zetons = a.zetons;
let st = await vaditajaTelpa;
parbaude('vadītājs reāllaikā redz jauno dalībnieku', st.dalibnieki.some((d) => d.vards === 'Zibens' && d.tiessaiste));
parbaude('telpas stāvoklī nav atbilžu', !JSON.stringify(st).includes('ir_pareiza'));

const B = await savienot();
a = await emit(B, 'pievienoties', { kods, vards: 'ZIBENS' });
parbaude('vārds aizņemts (citi burtu lielumi)', !a.ok && a.kluda.includes('jau ir aizņemts'), a.kluda);

const citi = [];
for (let i = 2; i <= 15; i++) {
  const s = await savienot();
  const x = await emit(s, 'pievienoties', { kods, vards: `Spēlētājs ${i}` });
  if (!x.ok) console.log('   neizdevās', i, x.kluda);
  citi.push(s);
}
a = await emit(B, 'pievienoties', { kods, vards: 'Sešpadsmitais' });
parbaude('16. dalībnieks: noraidīts', !a.ok && a.kluda.includes('jau ir 15'), a.kluda);

// Balsošana
const temas = st.temas;
a = await emit(A, 'balsot', { temaId: temas[0].id });
parbaude('balso par 1. tēmu', a.ok && a.manaBalss === temas[0].id);
await emit(citi[0], 'balsot', { temaId: temas[0].id });
const balsuSkaits = (s, id) => s.temas.find((t) => t.id === id)?.balsis;
const telpaPecMainas = nakamaTelpa(vaditajs, (s) => balsuSkaits(s, temas[1].id) === 1);
a = await emit(A, 'balsot', { temaId: temas[1].id });
st = await telpaPecMainas;
parbaude('balsi var mainīt, skaiti pareizi', a.ok && st && balsuSkaits(st, temas[0].id) === 1,
  st && JSON.stringify(Object.fromEntries(st.temas.map((t) => [t.id, t.balsis]))));
a = await emit(A, 'balsot', { temaId: 999999 });
parbaude('balss par svešu tēmu: noraidīta', !a.ok, a.kluda);
a = await emit(B, 'balsot', { temaId: temas[0].id });
parbaude('nepievienojies nevar balsot', !a.ok, a.kluda);

// Atgriešanās
const telpaPecAtvienosanas = nakamaTelpa(vaditajs, (s) => s.dalibnieki.find((d) => d.id === A_id)?.tiessaiste === false);
A.close();
st = await telpaPecAtvienosanas;
parbaude('pēc atvienošanās Zibens ir bezsaistē', Boolean(st));

const A2 = await savienot();
a = await emit(A2, 'pievienoties', { dalibnieksId: A_id, zetons: A_zetons });
parbaude('atgriežas ar žetonu: tas pats vārds un balss', a.ok && a.dalibnieks.vards === 'Zibens' && a.manaBalss === temas[1].id);
const C = await savienot();
a = await emit(C, 'pievienoties', { dalibnieksId: A_id, zetons: 'viltots' });
parbaude('viltots žetons: noraidīts', !a.ok, a.kluda);
a = await emit(C, 'pievienoties', { dalibnieksId: A_id + 1, zetons: A_zetons });
parbaude('cita dalībnieka id ar savu žetonu: noraidīts', !a.ok, a.kluda);

// Nepareizi apstiprinājuma dati nedrīkst nogāzt serveri
svesais.emit('pievienoties', null);
svesais.emit('balsot', 'x');
svesais.emit('pievienoties', { kods: { $gt: '' }, vards: ['a'] }, () => {});
await gaidit(300);
const vesels = await fetch(`${BAZE}/veseliba`).then((x) => x.json());
parbaude('serveris dzīvs pēc nederīgiem notikumiem', vesels.statuss === 'ok');

// Koda minēšanas limits (pēdējais: bloķē šo IP uz 10 min)
// (katrā savienojumā ir arī savs 30 mēģinājumu limits, tāpēc vairāki savienojumi kā klasē)
let D, pedeja;
for (let i = 0; i < 42; i++) {
  if (i % 20 === 0) { D?.close(); D = await savienot(); }
  pedeja = await emit(D, 'pievienoties', { kods: String(100000 + i), vards: 'Minētājs' });
  if (i === 37) parbaude('39. nepareizais kods (kopā ar 000000) vēl nebloķē', pedeja.kluda?.includes('Nepareizs spēles kods'), pedeja.kluda);
}
parbaude('pēc 40 nepareiziem kodiem: bloķēts', !pedeja.ok && pedeja.kluda.includes('Pārāk daudz nepareizu kodu'), pedeja.kluda);

await emit(vaditajs, 'beigt', { speleId }); // testa zarā neatstājam atvērtu spēli
for (const s of [vaditajs, svesais, A2, B, C, D, ...citi]) s.close();
console.log(kluduSkaits ? `\n${kluduSkaits} pārbaudes NEIZDEVĀS` : '\nVisas pārbaudes izdevās');
console.log(`SPELE_ID=${speleId} KODS=${kods}`);
process.exit(kluduSkaits ? 1 : 0);
