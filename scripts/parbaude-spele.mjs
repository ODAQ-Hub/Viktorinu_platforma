// Vienas pilnas kārtas integrācijas pārbaude ar īstiem Socket.IO klientiem (~2,5 min, jo
// servera taimeris tiešām skaita 2 s + 10 × (10 s + 3 s)). Palaist pret TESTA datubāzi:
//   BAZE=http://localhost:3124 PAROLE=<testa parole> node scripts/parbaude-spele.mjs
import { io } from 'socket.io-client';

const BAZE = process.env.BAZE ?? 'http://localhost:3124';
const PAROLE = process.env.PAROLE;
if (!PAROLE) throw new Error('Norādi PAROLE (vadītāja testa parole).');
const T_S = 10;
const JAUTAJUMI = 10;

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
function nakamais(s, notikums, ms = 20000) {
  return new Promise((ok, nok) => {
    const t = setTimeout(() => nok(new Error(`nesagaidīja ${notikums}`)), ms);
    s.once(notikums, (d) => { clearTimeout(t); ok(d); });
  });
}

// ---------- Sagatavošana ----------
const ieeja = await fetch(`${BAZE}/vaditajs/ieiet`, { method: 'POST', redirect: 'manual', body: body({ parole: PAROLE, atpakal: '/' }) });
const sikdatne = ieeja.headers.get('set-cookie').split(';')[0];
const r = await fetch(`${BAZE}/vaditajs/speles`, {
  method: 'POST', redirect: 'manual', headers: { cookie: sikdatne },
  body: body({ temas: [1, 2, 3, 4], taimeris_s: T_S, jautajumu_skaits: JAUTAJUMI, deriguma_stundas: 3 }),
});
const speleId = Number(r.headers.get('location').match(/(\d+)$/)[1]);
const html = await (await fetch(`${BAZE}/vaditajs/speles/${speleId}`, { headers: { cookie: sikdatne } })).text();
const kods = html.match(/class="spele-kods">(\d{6})</)[1];
console.log(`spēle ${speleId}, kods ${kods}, taimeris ${T_S} s, ${JAUTAJUMI} jautājumi`);

const V = await savienot({ cookie: sikdatne });
await emit(V, 'vaditajs:skatit', { speleId });

const speletaji = {};
for (const vards of ['Ātrais', 'Lēnais', 'Klusais']) {
  const s = await savienot();
  const a = await emit(s, 'pievienoties', { kods, vards });
  speletaji[vards] = { s, id: a.dalibnieks.id, zetons: a.zetons, jautajumi: [], rezultati: [] };
}
const { Ātrais: A, Lēnais: B, Klusais: C } = speletaji;

// ---------- Sākšana ----------
let a = await emit(A.s, 'sakt', { speleId });
parbaude('dalībnieks nevar sākt spēli', !a.ok && a.kluda.includes('vadītājam'), a.kluda);

await emit(A.s, 'balsot', { temaId: 1 });
await emit(B.s, 'balsot', { temaId: 2 });
a = await emit(V, 'sakt', { speleId });
parbaude('neizšķirts 1:1 → vadītājam jāizvēlas', !a.ok && a.neizskirts?.map((t) => t.id).sort().join() === '1,2', JSON.stringify(a.neizskirts));
a = await emit(V, 'sakt', { speleId, temaId: 3 });
parbaude('nevar izvēlēties tēmu, kas nav starp vadošajām', !a.ok && Boolean(a.neizskirts));

for (const sp of Object.values(speletaji)) {
  sp.s.on('jautajums', (j) => sp.jautajumi.push({ ...j, sanemts: Date.now() }));
  sp.s.on('pareiza_atbilde', (p) => sp.rezultati.push({ ...p, sanemts: Date.now() }));
}
const pirmais = nakamais(A.s, 'jautajums');
const sakums = Date.now();
a = await emit(V, 'sakt', { speleId, temaId: 2 });
parbaude('vadītājs izšķir neizšķirtu un sāk kārtu', a.ok === true);
a = await emit(V, 'sakt', { speleId, temaId: 2 });
parbaude('otrreiz sākt nevar', !a.ok && a.kluda.includes('notiek'), a.kluda);
a = await emit(B.s, 'balsot', { temaId: 1 });
parbaude('kārtas laikā balsot nevar', !a.ok, a.kluda);

// ---------- Jautājumi ----------
let iepriekshPunkti = new Map();
for (let nr = 1; nr <= JAUTAJUMI; nr++) {
  const j = { ...(nr === 1 ? await pirmais : await nakamais(A.s, 'jautajums')), sanemts: Date.now() };
  const teksts = JSON.stringify(j);
  if (nr === 1) {
    parbaude('jautajums: 4 atbilžu teksti, nav pareizās atbildes un id',
      j.atbildes.length === 4 && j.atbildes.every((x) => typeof x === 'string') && !/pareiz|ir_pareiza|"id"/.test(teksts), teksts.slice(0, 120));
    parbaude('jautajums: tēma "Pasaules ģeogrāfija", nr 1/10', j.tema === 'Pasaules ģeogrāfija' && j.nr === 1 && j.kopa === JAUTAJUMI);
  }

  // Ātrais atbild uzreiz, Lēnais pēc ~3 s, Klusais neatbild
  a = await emit(A.s, 'atbildet', { nr, izvele: nr % 4 });
  if (nr === 1) {
    parbaude('apstiprinājumā nav pareizības un punktu', a.ok && !('pareiza' in a) && !('punkti' in a), JSON.stringify(a));
    const otrs = await emit(A.s, 'atbildet', { nr, izvele: 1 });
    parbaude('otrreiz atbildēt nevar', !otrs.ok && otrs.kluda.includes('jau atbildēji'), otrs.kluda);
    const nepareizsNr = await emit(B.s, 'atbildet', { nr: 5, izvele: 1 });
    parbaude('atbilde uz neaktīvu jautājumu: noraidīta', !nepareizsNr.ok, nepareizsNr.kluda);
    const slikta = await emit(B.s, 'atbildet', { nr, izvele: 7 });
    parbaude('izvēle ārpus 0–3: noraidīta', !slikta.ok, slikta.kluda);
  }
  if (nr === 3) {
    // Klusais pazaudē savienojumu un atgriežas ar žetonu: saņem to pašu jautājumu ar atlikušo laiku
    C.s.close();
    C.s = await savienot();
    const atgr = nakamais(C.s, 'jautajums');
    await emit(C.s, 'pievienoties', { dalibnieksId: C.id, zetons: C.zetons });
    const jc = await atgr;
    parbaude('atgriežoties saņem pašreizējo jautājumu ar atlikušo laiku',
      jc.nr === 3 && jc.atlikusiMs > 0 && jc.atlikusiMs < T_S * 1000 && jc.tavaIzvele === null, `atlikuši ${jc.atlikusiMs} ms`);
    C.s.on('pareiza_atbilde', (p) => C.rezultati.push(p));
  }
  await gaidit(3000);
  const bAtb = await emit(B.s, 'atbildet', { nr, izvele: (nr + 1) % 4 });
  if (nr === 4) {
    // Lēnais atgriežas pēc atbildes: redz savu izvēli, otrreiz atbildēt nevar
    B.s.close();
    B.s = await savienot();
    const atgr = nakamais(B.s, 'jautajums');
    await emit(B.s, 'pievienoties', { dalibnieksId: B.id, zetons: B.zetons });
    const jb = await atgr;
    parbaude('atgriežoties redz savu iesniegto izvēli', bAtb.ok && jb.tavaIzvele === (nr + 1) % 4, `tavaIzvele ${jb.tavaIzvele}`);
    B.s.on('pareiza_atbilde', (p) => B.rezultati.push(p));
    B.s.on('jautajums', (x) => B.jautajumi.push(x));
  }

  const p = await nakamais(A.s, 'pareiza_atbilde');
  const ilgums = Date.now() - j.sanemts;
  if (nr === 1) {
    parbaude(`pareizā atbilde pēc taimera (~${T_S * 1000 + 300} ms)`, ilgums >= T_S * 1000 && ilgums < T_S * 1000 + 1500, `${ilgums} ms`);
    const vels = await emit(B.s, 'atbildet', { nr, izvele: 0 });
    parbaude('pēc taimera atbildēt nevar', !vels.ok && vels.kluda.includes('beidzies'), vels.kluda);
  }
  const ra = p.rezultati[A.id];
  const rb = p.rezultati[B.id];
  const okA = ra.pareiza ? ra.punkti >= 900 && ra.punkti <= 1000 : ra.punkti === 0;
  const okB = rb.pareiza ? rb.punkti >= 500 && rb.punkti < 900 : rb.punkti === 0;
  const okC = !p.rezultati[C.id] || p.rezultati[C.id].punkti === 0;
  const okKopa = ra.kopa === (iepriekshPunkti.get(A.id) ?? 0) + ra.punkti;
  iepriekshPunkti = new Map([[A.id, ra.kopa], [B.id, rb.kopa]]);
  parbaude(`${nr}. jautājums: punkti pēc formulas (Ātrais ${ra.pareiza ? '✓' : '✗'} ${ra.punkti}, Lēnais ${rb.pareiza ? '✓' : '✗'} ${rb.punkti})`,
    okA && okB && okC && okKopa && p.pareiza >= 0 && p.pareiza <= 3 && p.sadalijums.reduce((x, y) => x + y) === 2);
}

// ---------- Kārtas beigas ----------
const telpaPec = new Promise((ok) => {
  const f = (st) => { if (st.kartaNr === 2) { V.off('telpa:atjaunota', f); ok(st); } };
  V.on('telpa:atjaunota', f);
});
const stat = await nakamais(A.s, 'statistika', 8000);
const kopejais = Date.now() - sakums;
// + 2 s pauze "Gatavojies!" kārtas sākumā. Klusais neatbild, tāpēc ātrā pāreja te nenotiek: katrs jautājums ilgst T + 0,3 s.
parbaude(`kārta ilga ~2 s + ${JAUTAJUMI} × ${T_S + 3.3} s`, Math.abs(kopejais - (2000 + JAUTAJUMI * (T_S * 1000 + 3300))) < 4000, `${kopejais} ms`);
const ra = stat.karta.reitings.find((x) => x.id === A.id);
const rc = stat.karta.reitings.find((x) => x.id === C.id);
parbaude('statistika (no datubāzes) sakrīt ar punktiem atmiņā', ra.punkti === iepriekshPunkti.get(A.id) && stat.karta.reitings.find((x) => x.id === B.id).punkti === iepriekshPunkti.get(B.id));
parbaude('neatbildējušajam 0 punkti un 0 atbildes', rc.punkti === 0 && rc.atbildetas === 0);
parbaude('reitings sakārtots pēc punktiem', stat.karta.reitings.every((x, i, arr) => i === 0 || arr[i - 1].punkti >= x.punkti), stat.karta.reitings.map((x) => `${x.vieta}. ${x.vards} ${x.punkti}`).join(', '));

const telpa = await telpaPec;
parbaude('pēc kārtas: nākamā kārta 2, nekas nenotiek, tēma nospēlēta',
  telpa.kartaNr === 2 && !telpa.kartaNotiek && telpa.temas.find((t) => t.id === 2).speleta);

// Pēc kārtas atgriezies dalībnieks redz rezultātus
const D = await savienot();
const statD = nakamais(D, 'statistika');
await emit(D, 'pievienoties', { dalibnieksId: C.id, zetons: C.zetons });
parbaude('atgriežoties pēc kārtas redz rezultātus', (await statD).karta.nr === 1);

await emit(V, 'beigt', { speleId }); // testa zarā neatstājam atvērtu spēli
for (const s of [V, A.s, B.s, C.s, D]) s.close();
console.log(kluduSkaits ? `\n${kluduSkaits} pārbaudes NEIZDEVĀS` : '\nVisas pārbaudes izdevās');
console.log(`SPELE_ID=${speleId} KODS=${kods}`);
process.exit(kluduSkaits ? 1 : 0);
