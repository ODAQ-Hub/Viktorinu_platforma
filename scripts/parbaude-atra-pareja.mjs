// Ātrās pārejas integrācijas pārbaude: ja visi tiešsaistē esošie dalībnieki atbildējuši, pareizā
// atbilde nāk ~0,5 s pēc pēdējās atbildes, nevis pēc taimera. 4 dalībnieki, taimeris 10 s:
//   J1 visi atbild ātri (dalībniekam A ir 2 savienojumi: skaitās viens dalībnieks)
//   J2 viens neatbild → gaida taimeri
//   J3 viens atvienojas, pārējie jau atbildējuši → ātrā pāreja pēc atvienošanās
//   J4 divi atbild vienlaikus → pareizā atbilde tieši vienu reizi
//   J5 pēdējā atbilde reizē ar taimera beigām → tieši viena pareizā atbilde, J6 taimeris neietekmēts
//   J6 tiešsaistē nav neviena → gaida taimeri
// Palaist pret TESTA datubāzi (raksta datus!), serverim jau jādarbojas (~1,5 min):
//   BAZE=http://localhost:3124 PAROLE=<testa parole> node --env-file=<testa .env> scripts/parbaude-atra-pareja.mjs
import { io } from 'socket.io-client';
import { pool } from '../src/db/pool.js';

const BAZE = process.env.BAZE ?? 'http://localhost:3124';
const PAROLE = process.env.PAROLE;
if (!PAROLE) throw new Error('Norādi PAROLE (vadītāja testa parole).');
const T = 10_000;
const RADISANA = 3000;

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

// ---------- Sagatavošana ----------
const ieeja = await fetch(`${BAZE}/vaditajs/ieiet`, { method: 'POST', redirect: 'manual', body: body({ parole: PAROLE, atpakal: '/' }) });
const sikdatne = ieeja.headers.get('set-cookie').split(';')[0];
const r = await fetch(`${BAZE}/vaditajs/speles`, {
  method: 'POST', redirect: 'manual', headers: { cookie: sikdatne },
  body: body({ temas: [1, 2, 3, 4], taimeris_s: T / 1000, jautajumu_skaits: 10, deriguma_stundas: 1 }),
});
const speleId = Number(r.headers.get('location').match(/speles\/(\d+)/)[1]);
const { rows: [spele] } = await pool.query('SELECT kods FROM speles WHERE id = $1', [speleId]);

const vaditajs = await savienot({ cookie: sikdatne });
await emit(vaditajs, 'vaditajs:skatit', { speleId });
// Vadītāja savienojums pieraksta visus jautājumus un pareizās atbildes ar laiku
const notikumi = [];
for (const n of ['jautajums', 'pareiza_atbilde']) vaditajs.on(n, (d) => notikumi.push({ n, nr: d.nr, t: performance.now(), d }));
const jautajumaLaiks = (nr) => notikumi.find((e) => e.n === 'jautajums' && e.nr === nr)?.t;
const pareizas = (nr) => notikumi.filter((e) => e.n === 'pareiza_atbilde' && e.nr === nr);
function gaiditNotikumu(n, nr, ms = T + 3000) {
  return new Promise((ok) => {
    const sakums = performance.now();
    const i = setInterval(() => {
      const e = notikumi.find((x) => x.n === n && x.nr === nr);
      if (e || performance.now() - sakums > ms) { clearInterval(i); ok(e ?? null); }
    }, 10);
  });
}

const d = {};
for (const vards of ['Ātrais', 'Bite', 'Cielava', 'Dzenis']) {
  const sock = await savienot();
  const atb = await emit(sock, 'pievienoties', { kods: spele.kods, vards });
  await emit(sock, 'balsot', { temaId: 1 });
  d[vards[0] === 'Ā' ? 'A' : vards[0]] = { sock, id: atb.dalibnieks.id, zetons: atb.zetons };
}
// A atver vēl vienu cilni (otrs savienojums tam pašam dalībniekam)
const aOtrs = await savienot();
await emit(aOtrs, 'pievienoties', { dalibnieksId: d.A.id, zetons: d.A.zetons });

const atbildet = (sock, nr, izvele = 0) => emit(sock, 'atbildet', { nr, izvele });
const saglabatoSkaits = async (nr) => {
  const { rows: [x] } = await pool.query(
    `SELECT count(*)::int AS n FROM atbildes_speletaju a JOIN kartas k ON k.id = a.karta_id
       JOIN kartas_jautajumi kj ON kj.karta_id = k.id AND kj.jautajums_id = a.jautajums_id
      WHERE k.spele_id = $1 AND kj.seciba = $2`,
    [speleId, nr],
  );
  return x.n;
};
// Pareizā atbilde sasniedz arī dalībnieku: pēc tās saņemšanas uzreiz skaita saglabātās atbildes datubāzē
let saglabatasPieRadisanas = {};
d.B.sock.on('pareiza_atbilde', async (p) => { saglabatasPieRadisanas[p.nr] = await saglabatoSkaits(p.nr); });

await emit(vaditajs, 'sakt', { speleId });

// ---------- J1: visi atbild ātri ----------
await gaiditNotikumu('jautajums', 1, 6000);
await gaidit(200);
const atb1 = await Promise.all([atbildet(d.A.sock, 1), atbildet(d.B.sock, 1, 1), atbildet(d.C.sock, 1), atbildet(d.D.sock, 1, 2)]);
const pedejaAtbilde1 = performance.now();
const otraCilne = await atbildet(aOtrs, 1, 3);
parbaude('J1: visas 4 atbildes pieņemtas, A otrā cilnē noraidīts', atb1.every((a) => a.ok) && otraCilne.ok === false, otraCilne.kluda);
const p1 = await gaiditNotikumu('pareiza_atbilde', 1);
const pec1 = Math.round(p1.t - pedejaAtbilde1);
parbaude('J1: pareizā atbilde ~0,5 s pēc pēdējās atbildes (negaida 10 s)', pec1 >= 450 && pec1 < 1200, `${pec1} ms`);
await gaidit(150);
parbaude('J1: pirms pareizās atbildes visas 4 atbildes jau datubāzē', saglabatasPieRadisanas[1] === 4, saglabatasPieRadisanas[1]);
parbaude('J1: sadalījumā visas 4 atbildes', p1.d.sadalijums.reduce((a, b) => a + b, 0) === 4, p1.d.sadalijums.join('/'));
const j2 = await gaiditNotikumu('jautajums', 2, RADISANA + 2000);
const radisana1 = Math.round(j2.t - p1.t);
parbaude('J1: pareizā atbilde redzama ~3 s, tad nākamais jautājums', radisana1 >= RADISANA - 50 && radisana1 < RADISANA + 800, `${radisana1} ms`);
const { rows: punkti1 } = await pool.query(
  `SELECT a.reakcija_ms, a.pareiza, a.punkti FROM atbildes_speletaju a JOIN kartas k ON k.id = a.karta_id
     JOIN kartas_jautajumi kj ON kj.karta_id = k.id AND kj.jautajums_id = a.jautajums_id
    WHERE k.spele_id = $1 AND kj.seciba = 1`,
  [speleId],
);
parbaude(
  'J1: punkti pēc formulas ar izvēlēto T = 10 s',
  punkti1.every((x) => x.punkti === (x.pareiza ? Math.round(500 + 500 * (1 - x.reakcija_ms / T)) : 0)),
  punkti1.map((x) => `${x.reakcija_ms}ms→${x.punkti}`).join(', '),
);

// ---------- J2: viens neatbild ----------
await gaidit(200);
await Promise.all([atbildet(d.A.sock, 2), atbildet(d.B.sock, 2), atbildet(d.C.sock, 2)]);
const p2 = await gaiditNotikumu('pareiza_atbilde', 2, T + 3000);
const pec2 = Math.round(p2.t - j2.t);
parbaude('J2: viens neatbild → pareizā atbilde tikai pēc taimera', pec2 >= T && pec2 < T + 1000, `${pec2} ms`);

// ---------- J3: viens atvienojas ----------
const j3 = await gaiditNotikumu('jautajums', 3, RADISANA + 2000);
await gaidit(200);
await Promise.all([atbildet(d.A.sock, 3), atbildet(d.B.sock, 3), atbildet(d.C.sock, 3)]);
await gaidit(1000);
parbaude('J3: kamēr D tiešsaistē un neatbild, pareizās atbildes nav', pareizas(3).length === 0);
const atvienots = performance.now();
d.D.sock.disconnect();
const p3 = await gaiditNotikumu('pareiza_atbilde', 3);
const pec3 = Math.round(p3.t - atvienots);
parbaude('J3: pēc D atvienošanās pareizā atbilde ~0,5 s', pec3 >= 400 && pec3 < 1200, `${pec3} ms (${Math.round(p3.t - j3.t)} ms no jautājuma)`);

// ---------- J4: divi atbild vienlaikus ----------
const j4 = await gaiditNotikumu('jautajums', 4, RADISANA + 2000);
await gaidit(200);
await atbildet(d.A.sock, 4);
const [b4, c4] = await Promise.all([atbildet(d.B.sock, 4, 1), atbildet(d.C.sock, 4, 2)]);
const p4 = await gaiditNotikumu('pareiza_atbilde', 4);
await gaidit(RADISANA - 500);
parbaude('J4: abas vienlaicīgās atbildes pieņemtas', b4.ok && c4.ok);
parbaude('J4: pareizā atbilde izsūtīta tieši vienu reizi', pareizas(4).length === 1, `${pareizas(4).length}×, ${Math.round(p4.t - j4.t)} ms`);
parbaude('J4: datubāzē 3 atbildes, sadalījumā 3', saglabatasPieRadisanas[4] === 3 && p4.d.sadalijums.reduce((a, b) => a + b, 0) === 3);

// ---------- J5: pēdējā atbilde reizē ar taimera beigām ----------
const j5 = await gaiditNotikumu('jautajums', 5, RADISANA + 2000);
await Promise.all([atbildet(d.A.sock, 5), atbildet(d.B.sock, 5)]);
await gaidit(T - (performance.now() - j5.t) + 150); // C atbild T + 150 ms (vēl pieņem iecietības logā)
const c5 = await atbildet(d.C.sock, 5);
const p5 = await gaiditNotikumu('pareiza_atbilde', 5);
const j6 = await gaiditNotikumu('jautajums', 6, RADISANA + 2000);
await gaidit(300);
parbaude('J5: pēdējā atbilde pie taimera beigām: pareizā atbilde tieši vienu reizi', pareizas(5).length === 1,
  `C ${c5.ok ? 'pieņemts' : c5.kluda}, pareizā ${Math.round(p5.t - j5.t)} ms`);
parbaude('J5: pirms pareizās atbildes saglabātas visas pieņemtās', saglabatasPieRadisanas[5] === (c5.ok ? 3 : 2), saglabatasPieRadisanas[5]);
parbaude('J6: jaunais jautājums ar pilnu taimeri', j6.d.atlikusiMs > T - 300, `${j6.d.atlikusiMs} ms`);

// ---------- J6: tiešsaistē nav neviena ----------
for (const s of [d.A.sock, aOtrs, d.B.sock, d.C.sock]) s.disconnect();
await gaidit(1500);
parbaude('J6: neviena tiešsaistē → ātrās pārejas nav', pareizas(6).length === 0);
const p6 = await gaiditNotikumu('pareiza_atbilde', 6, T + 3000);
const pec6 = Math.round(p6.t - j6.t);
parbaude('J6: pareizā atbilde pēc taimera', pec6 >= T && pec6 < T + 1000, `${pec6} ms`);
const visas = [1, 2, 3, 4, 5, 6].map((nr) => pareizas(nr).length);
parbaude('katram jautājumam pareizā atbilde tieši vienu reizi', visas.every((x) => x === 1), visas.join(','));

await emit(vaditajs, 'beigt', { speleId });
vaditajs.disconnect();
await pool.end();
console.log(kluduSkaits ? `\n${kluduSkaits} pārbaudes neizdevās.` : '\nVisas pārbaudes izdevās.');
process.exit(kluduSkaits ? 1 : 0);
