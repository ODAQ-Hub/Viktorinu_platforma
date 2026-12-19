// Kārtu un statistikas integrācijas pārbaude ar īstiem Socket.IO klientiem. Palaist pret TESTA datubāzi:
//   BAZE=http://localhost:3124 PAROLE=<testa parole> node scripts/parbaude-kartas.mjs           (~3 min)
//   ... CETRAS=1 node scripts/parbaude-kartas.mjs   — visas 4 kārtas, spēle beidzas pati (~9 min)
import { io } from 'socket.io-client';

const BAZE = process.env.BAZE ?? 'http://localhost:3124';
const PAROLE = process.env.PAROLE;
const CETRAS = process.env.CETRAS === '1';
if (!PAROLE) throw new Error('Norādi PAROLE (vadītāja testa parole).');

let kluduSkaits = 0;
function parbaude(nosaukums, ok, info = '') {
  if (!ok) kluduSkaits++;
  console.log(`${ok ? '✔' : '✖'} ${nosaukums}${info !== '' ? `  [${info}]` : ''}`);
}
const gaidit = (ms) => new Promise((r) => setTimeout(r, ms));
const emit = (s, n, d) => new Promise((ok) => s.emit(n, d, ok));
const body = (o) => new URLSearchParams(Object.entries(o).flatMap(([k, v]) => [].concat(v).map((x) => [k, String(x)])));
function savienot(galvenes = {}) {
  return new Promise((ok, nok) => {
    const s = io(BAZE, { transports: ['websocket'], extraHeaders: galvenes, reconnection: false, forceNew: true });
    s.once('connect', () => ok(s));
    s.once('connect_error', nok);
  });
}
function nakamais(s, n, ms = 200000) {
  return new Promise((ok, nok) => {
    const t = setTimeout(() => nok(new Error(`nesagaidīja ${n}`)), ms);
    s.once(n, (d) => { clearTimeout(t); ok(d); });
  });
}
function gaiditTelpu(s, nosacijums) {
  return new Promise((ok) => {
    const f = (st) => { if (nosacijums(st)) { s.off('telpa:atjaunota', f); ok(st); } };
    s.on('telpa:atjaunota', f);
  });
}

// Pārbauda, vai nominācijas atbilst reitingam pēc noteikumiem
function nominacijasPareizas(st) {
  const { reitings, nominacijas: n, jautajumi } = st;
  const top = reitings[0];
  const okS = top.punkti > 0 ? n.supermens.length === 1 && n.supermens[0].id === top.id : n.supermens.length === 0;
  const maxP = Math.max(...reitings.map((r) => r.pareizas));
  const gud = reitings.filter((r) => r.pareizas === maxP && maxP > 0).map((r) => r.id).sort();
  const okG = JSON.stringify(n.gudrakais.map((x) => x.id).sort()) === JSON.stringify(gud);
  const kval = reitings.filter((r) => r.atbildetas > 0 && r.atbildetas * 2 >= jautajumi);
  const minL = Math.min(...kval.map((r) => r.videjaisLaiksMs));
  const okA = JSON.stringify(n.atrakais.map((x) => x.id).sort()) === JSON.stringify(kval.filter((r) => r.videjaisLaiksMs === minL).map((r) => r.id).sort());
  return okS && okG && okA;
}

// ---------- Sagatavošana ----------
const ieeja = await fetch(`${BAZE}/vaditajs/ieiet`, { method: 'POST', redirect: 'manual', body: body({ parole: PAROLE, atpakal: '/' }) });
const sikdatne = ieeja.headers.get('set-cookie').split(';')[0];
const r = await fetch(`${BAZE}/vaditajs/speles`, {
  method: 'POST', redirect: 'manual', headers: { cookie: sikdatne },
  body: body({ temas: [1, 2, 3, 4], taimeris_s: 10, jautajumu_skaits: 10, deriguma_stundas: 3 }),
});
const speleId = Number(r.headers.get('location').match(/(\d+)$/)[1]);
const html = await (await fetch(`${BAZE}/vaditajs/speles/${speleId}`, { headers: { cookie: sikdatne } })).text();
const kods = html.match(/class="spele-kods">(\d{6})</)[1];
console.log(`spēle ${speleId}, kods ${kods}${CETRAS ? ', 4 kārtas' : ''}`);

const V = await savienot({ cookie: sikdatne });
await emit(V, 'vaditajs:skatit', { speleId });
const sp = [];
for (const [vards, aizture] of [['Ātrā', 200], ['Lēnā', 2500], ['Klusā', null]]) {
  const s = await savienot();
  const a = await emit(s, 'pievienoties', { kods, vards });
  if (aizture !== null) {
    s.on('jautajums', (j) => setTimeout(() => s.emit('atbildet', { nr: j.nr, izvele: (j.nr * (aizture > 1000 ? 3 : 1)) % 4 }, () => {}), aizture));
  }
  sp.push({ s, vards, id: a.dalibnieks.id, zetons: a.zetons });
}
const [A, B, C] = sp;

// ---------- 1. kārta ----------
await emit(A.s, 'balsot', { temaId: 3 });
let a = await emit(V, 'sakt', { speleId });
parbaude('1. kārta sākta (Zinātne, viena balss)', a.ok === true);
a = await emit(V, 'nakama_karta', { speleId });
parbaude('kārtas laikā "Nākamā kārta" nav atļauta', !a.ok, a.kluda);

let stat = await nakamais(A.s, 'statistika');
parbaude('statistika: kārta 1, nav kopējā, spēle turpinās',
  stat.karta?.nr === 1 && stat.kopejais === null && stat.beigusies === false && stat.vairTemu === 3);
parbaude('kārtas nominācijas atbilst reitingam', nominacijasPareizas(stat.karta),
  `SUPERMENS ${stat.karta.nominacijas.supermens.map((x) => x.vards)}, Ātrākais ${stat.karta.nominacijas.atrakais.map((x) => x.vards)}, Gudrākais ${stat.karta.nominacijas.gudrakais.map((x) => x.vards)}`);
parbaude('Klusā (neatbildēja) nav Ātrākā un ir pēdējā',
  !stat.karta.nominacijas.atrakais.some((x) => x.id === C.id) && stat.karta.reitings.at(-1).id === C.id);

// Pirms "Nākamā kārta": sākt nevar, dalībnieks atvērt nevar, atgriezies redz rezultātus
a = await emit(V, 'sakt', { speleId });
parbaude('bez "Nākamā kārta" 2. kārtu sākt nevar', !a.ok && a.kluda.includes('Nākamā kārta'), a.kluda);
a = await emit(A.s, 'nakama_karta', { speleId });
parbaude('dalībnieks nevar atvērt nākamo kārtu', !a.ok && a.kluda.includes('vadītājam'), a.kluda);

// ---------- 2. kārta ----------
const telpa2 = gaiditTelpu(V, (st) => st.kartaNr === 2 && st.balsosana);
const nk = nakamais(B.s, 'nakama_karta');
a = await emit(V, 'nakama_karta', { speleId });
parbaude('vadītājs atver 2. kārtu, dalībnieki saņem nakama_karta', a.ok && (await nk).kartaNr === 2);
const st2 = await telpa2;
parbaude('telpā: balsošana atvērta, Zinātne nospēlēta', st2.temas.find((t) => t.id === 3).speleta && st2.temas.every((t) => t.balsis === 0));

// Atgriežoties balsošanas laikā rezultātus vairs nesūta
const C2 = await savienot();
let sanemtaStatistika = false;
C2.on('statistika', () => { sanemtaStatistika = true; });
await emit(C2, 'pievienoties', { dalibnieksId: C.id, zetons: C.zetons });
await gaidit(500);
parbaude('atgriežoties balsošanas laikā: uzgaidāmā telpa, nevis vecie rezultāti', !sanemtaStatistika);
C.s.close();
C.s = C2;

a = await emit(B.s, 'balsot', { temaId: 3 });
parbaude('par nospēlētu tēmu balsot nevar', !a.ok, a.kluda);
a = await emit(B.s, 'balsot', { temaId: 4 });
parbaude('balss par atlikušo tēmu', a.ok === true);
a = await emit(V, 'sakt', { speleId });
parbaude('2. kārta sākta', a.ok === true);

let pedejaStat;
if (!CETRAS) {
  // ---------- Beigas kārtas vidū ----------
  await nakamais(A.s, 'jautajums');
  await nakamais(A.s, 'pareiza_atbilde');
  await nakamais(A.s, 'jautajums');
  await gaidit(3000);
  a = await emit(B.s, 'beigt', { speleId });
  parbaude('dalībnieks nevar beigt spēli', !a.ok, a.kluda);
  const sb = nakamais(A.s, 'statistika');
  a = await emit(V, 'beigt', { speleId });
  pedejaStat = await sb;
  parbaude('vadītājs beidz spēli kārtas vidū', a.ok && pedejaStat.beigusies === true);
  parbaude('2. kārtā skaitās tikai parādītie jautājumi (2)', pedejaStat.karta.nr === 2 && pedejaStat.karta.jautajumi === 2, pedejaStat.karta.jautajumi);
  parbaude('kopējais: 12 jautājumi, punkti = kārtu summa',
    pedejaStat.kopejais.jautajumi === 12 &&
      pedejaStat.kopejais.reitings.find((x) => x.id === A.id).punkti ===
        stat.karta.reitings.find((x) => x.id === A.id).punkti + pedejaStat.karta.reitings.find((x) => x.id === A.id).punkti);
  let vels = false;
  A.s.on('pareiza_atbilde', () => { vels = true; });
  await gaidit(12000);
  parbaude('pēc beigām taimeris vairs nesūta notikumus', !vels);
} else {
  // ---------- Visas 4 kārtas ----------
  for (let nr = 2; nr <= 4; nr++) {
    stat = await nakamais(A.s, 'statistika');
    if (nr === 4) { pedejaStat = stat; break; }
    parbaude(`${nr}. kārta beigusies, spēle turpinās`, stat.karta.nr === nr && !stat.beigusies && stat.vairTemu === 4 - nr);
    // Gaidīšanu reģistrē PIRMS notikuma: serveris telpu izsūta vēl pirms apstiprinājuma
    const telpaP = gaiditTelpu(V, (st) => st.kartaNr === nr + 1 && st.balsosana);
    await emit(V, 'nakama_karta', { speleId });
    const t = (await telpaP).temas.find((x) => !x.speleta);
    await emit(A.s, 'balsot', { temaId: t.id });
    a = await emit(V, 'sakt', { speleId });
    parbaude(`${nr + 1}. kārta sākta`, a.ok === true, a.kluda);
  }
  // pedejaStat jau saņemts ciklā (4. kārtas statistika)
  parbaude('pēc 4. kārtas spēle beidzas pati ar kopējo reitingu',
    pedejaStat.karta.nr === 4 && pedejaStat.beigusies && pedejaStat.kopejais.jautajumi === 40);
  a = await emit(V, 'nakama_karta', { speleId });
  parbaude('5. kārtas nav', !a.ok, a.kluda);
}

// ---------- Pēc spēles beigām ----------
parbaude('kopējās nominācijas atbilst kopējam reitingam', nominacijasPareizas(pedejaStat.kopejais));
a = await emit(V, 'sakt', { speleId });
parbaude('beigušu spēli sākt nevar', !a.ok, a.kluda);
const D = await savienot();
a = await emit(D, 'pievienoties', { kods, vards: 'Vēlais' });
parbaude('beigušai spēlei pievienoties nevar', !a.ok && a.kluda.includes('vairs nav derīgs'), a.kluda);
a = await emit(D, 'pievienoties', { dalibnieksId: B.id, zetons: B.zetons });
parbaude('atgriežoties pēc beigām: spēle aizmirsta, saite uz rezultātiem', !a.ok && a.beigusies === true && a.speleId === speleId, JSON.stringify(a));
// Ar to pašu savienojumu var uzreiz pievienoties citai spēlei (vecā neatgriež)
a = await emit(D, 'pievienoties', { kods: '000000', vards: 'Vēlais' });
parbaude('pēc tam var ievadīt citu kodu (serveris to pārbauda kā jaunu)', !a.ok && a.lauks === 'kods', a.kluda);

const lapa = await fetch(`${BAZE}/speles/${speleId}`);
const lapasHtml = await lapa.text();
parbaude('rezultātu lapa /speles/:id publiski', lapa.status === 200 && lapasHtml.includes('Kopējais reitings') && lapasHtml.includes('Ātrā') && lapasHtml.includes('SUPERMENS'));
parbaude('beigušai spēlei kods redzams', lapasHtml.includes(`Kods ${kods}`));
const demo = await fetch(`${BAZE}/speles/1`);
const demoHtml = await demo.text();
parbaude('demo spēles rezultāti', demo.status === 200 && demoHtml.includes('1. kārta: Zinātne') && demoHtml.includes('Zibens'));
parbaude('neesoša spēle → 404', (await fetch(`${BAZE}/speles/999999`)).status === 404 && (await fetch(`${BAZE}/speles/abc`)).status === 404);

for (const x of [V, A.s, B.s, C.s, D]) x.close();
console.log(kluduSkaits ? `\n${kluduSkaits} pārbaudes NEIZDEVĀS` : '\nVisas pārbaudes izdevās');
console.log(`SPELE_ID=${speleId}`);
process.exit(kluduSkaits ? 1 : 0);
