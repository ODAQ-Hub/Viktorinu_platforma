// Tēmas dzēšanas integrācijas pārbaude: atcelšana, nespēlēta tēma, nospēlēta tēma (paslēpšana),
// tēma nebeigtā spēlē un mēģinājums bez vadītāja sesijas. Pārbauda arī, ka paslēptā tēma nav redzama
// bibliotēkā, spēles izveidē un MCP rīkos, bet vecās spēles rezultāti saglabājas.
// Palaist pret TESTA datubāzi (raksta datus!), serverim jau jādarbojas:
//   BAZE=http://localhost:3124 PAROLE=<testa parole> node --env-file=<testa .env> scripts/parbaude-dzesana.mjs
import { pool } from '../src/db/pool.js';
import { lasitajsPool as lasitajsPoolFn } from '../src/db/lasitajsPool.js';
const lasitajsPool = lasitajsPoolFn();
import { grutakieJautajumi, temasJautajumi, temuSaraksts } from '../src/mcp/riki.js';

const BAZE = process.env.BAZE ?? 'http://localhost:3124';
const PAROLE = process.env.PAROLE;
if (!PAROLE) throw new Error('Norādi PAROLE (vadītāja testa parole).');

let kluduSkaits = 0;
function parbaude(nosaukums, ok, info = '') {
  if (!ok) kluduSkaits++;
  console.log(`${ok ? '✔' : '✖'} ${nosaukums}${info !== '' ? `  [${info}]` : ''}`);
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
const lapa = async (cels, sikdatne) => {
  const r = await fetch(BAZE + cels, { redirect: 'manual', headers: sikdatne ? { cookie: sikdatne } : {} });
  return { status: r.status, html: await r.text() };
};
const temaEksiste = async (id) => (await pool.query('SELECT dzesta_laiks FROM temas WHERE id = $1', [id])).rows[0] ?? null;

// Tēma ar n jautājumiem (tieši datubāzē, lai pārbaude būtu ātra)
const zimogs = Date.now();
async function jaunaTema(nosaukums, n = 10) {
  const { rows: [t] } = await pool.query('INSERT INTO temas (nosaukums) VALUES ($1) RETURNING id', [nosaukums]);
  for (let i = 1; i <= n; i++) {
    const { rows: [j] } = await pool.query(
      'INSERT INTO jautajumi (tema_id, teksts) VALUES ($1, $2) RETURNING id',
      [t.id, `${nosaukums}: jautājums ${i}?`],
    );
    for (let s = 1; s <= 4; s++) {
      await pool.query('INSERT INTO atbildes (jautajums_id, teksts, ir_pareiza, seciba) VALUES ($1, $2, $3, $4)', [
        j.id, `Atbilde ${s}`, s === 1, s,
      ]);
    }
  }
  return t.id;
}

// ---------- Sagatavošana ----------
const ieeja = await forma('/vaditajs/ieiet', { parole: PAROLE, atpakal: '/' });
const sikdatne = ieeja.headers.get('set-cookie')?.split(';')[0];
parbaude('vadītājs piesakās', ieeja.status === 303 && Boolean(sikdatne));

// ---------- 1. Bez vadītāja sesijas ----------
const nespeleta = await jaunaTema(`Dzēšana nespēlēta ${zimogs}`, 3);
let r = await forma(`/vaditajs/temas/${nespeleta}/dzest`, {});
parbaude('bez sesijas: POST noraidīts (401)', r.status === 401);
parbaude('bez sesijas: tēma joprojām ir', Boolean(await temaEksiste(nespeleta)));
let l = await lapa(`/temas/${nespeleta}`);
parbaude('bez sesijas: poga "Dzēst" nav redzama', l.status === 200 && !l.html.includes('/dzest'));
l = await lapa(`/temas/${nespeleta}`, sikdatne);
parbaude('vadītājs: poga "Dzēst" redzama', l.html.includes(`/vaditajs/temas/${nespeleta}/dzest`) && l.html.includes('>Dzēst<'));

// ---------- 2. Atcelšana ----------
l = await lapa(`/vaditajs/temas/${nespeleta}/dzest`, sikdatne);
parbaude(
  'apstiprinājums: jautājums, nosaukums, pogas "Dzēst" un "Atcelt"',
  l.status === 200 && l.html.includes('Vai tiešām vēlies dzēst?') && l.html.includes(`Dzēšana nespēlēta ${zimogs}`) &&
    l.html.includes('>Dzēst</button>') && l.html.includes(`href="/temas/${nespeleta}">Atcelt</a>`),
);
parbaude('atcelšana: tēma neskarta (apstiprinājuma lapa neko nemaina)', (await temaEksiste(nespeleta))?.dzesta_laiks === null);

// ---------- 3. Nespēlēta tēma ----------
const { rows: [jSk] } = await pool.query('SELECT count(*)::int AS n FROM jautajumi WHERE tema_id = $1', [nespeleta]);
r = await forma(`/vaditajs/temas/${nespeleta}/dzest`, {}, sikdatne);
parbaude('nespēlēta: izdzēsta', r.status === 303 && r.headers.get('location')?.includes('dzesta=izdzesta'));
const { rows: [atlikums] } = await pool.query(
  `SELECT (SELECT count(*) FROM temas WHERE id = $1)::int AS t,
          (SELECT count(*) FROM jautajumi WHERE tema_id = $1)::int AS j`,
  [nespeleta],
);
parbaude('nespēlēta: tēma un jautājumi izdzēsti no datubāzes', jSk.n === 3 && atlikums.t === 0 && atlikums.j === 0);
l = await lapa(r.headers.get('location').replace(BAZE, ''), sikdatne);
parbaude('nespēlēta: bibliotēkā paziņojums', l.html.includes('izdzēsta kopā ar jautājumiem'));

// ---------- 4. Tēma nebeigtā spēlē ----------
const temas = [];
for (const v of ['A', 'B', 'C', 'D']) temas.push(await jaunaTema(`Dzēšana spēlē ${v} ${zimogs}`));
r = await forma('/vaditajs/speles', { temas, taimeris_s: 10, jautajumu_skaits: 10, deriguma_stundas: 1 }, sikdatne);
const speleId = Number(r.headers.get('location')?.match(/speles\/(\d+)/)?.[1]);
parbaude('spēle ar 4 jaunām tēmām izveidota', r.status === 303 && speleId > 0);
r = await forma(`/vaditajs/temas/${temas[0]}/dzest`, {}, sikdatne);
let html = await r.text();
parbaude('nebeigtā spēlē: noraidīts ar paziņojumu', r.status === 409 && html.includes('spēlē, kas vēl nav beigusies'));
parbaude('nebeigtā spēlē: tēma neskarta', (await temaEksiste(temas[0]))?.dzesta_laiks === null);

// ---------- 5. Nospēlēta tēma (tikai beigušās spēlēs) → paslēpta ----------
// Simulē nospēlētu kārtu ar vienu atbildi un beigušos spēli
const { rows: [karta] } = await pool.query(
  "INSERT INTO kartas (spele_id, tema_id, nr, statuss, beigas) VALUES ($1, $2, 1, 'pabeigta', now()) RETURNING id",
  [speleId, temas[0]],
);
const { rows: [jaut] } = await pool.query('SELECT id FROM jautajumi WHERE tema_id = $1 ORDER BY id LIMIT 1', [temas[0]]);
await pool.query('INSERT INTO kartas_jautajumi (karta_id, jautajums_id, seciba, paradits_laiks) VALUES ($1, $2, 1, now())', [karta.id, jaut.id]);
const { rows: [dal] } = await pool.query("INSERT INTO dalibnieki (spele_id, vards) VALUES ($1, 'Testētājs') RETURNING id", [speleId]);
const { rows: [atb] } = await pool.query('SELECT id FROM atbildes WHERE jautajums_id = $1 AND ir_pareiza', [jaut.id]);
await pool.query(
  'INSERT INTO atbildes_speletaju (karta_id, dalibnieks_id, jautajums_id, atbilde_id, reakcija_ms, pareiza, punkti) VALUES ($1, $2, $3, $4, 2000, true, 900)',
  [karta.id, dal.id, jaut.id, atb.id],
);
await pool.query("UPDATE speles SET statuss = 'beigusies' WHERE id = $1", [speleId]);

const nosaukums = `Dzēšana spēlē A ${zimogs}`;
r = await forma(`/vaditajs/temas/${temas[0]}/dzest`, {}, sikdatne);
parbaude('nospēlēta: paslēpta', r.status === 303 && r.headers.get('location')?.includes('dzesta=paslepta'));
const paslepta = await temaEksiste(temas[0]);
const { rows: [jPaliek] } = await pool.query('SELECT count(*)::int AS n FROM jautajumi WHERE tema_id = $1', [temas[0]]);
parbaude('nospēlēta: rinda un jautājumi paliek datubāzē ar dzesta_laiks', paslepta?.dzesta_laiks !== null && jPaliek.n === 10);
// Tēma, kas bija beigušā spēlē, bet netika spēlēta kārtā (tikai speles_temas), arī tiek paslēpta
r = await forma(`/vaditajs/temas/${temas[1]}/dzest`, {}, sikdatne);
parbaude('beigušā spēlē bez kārtas: paslēpta', r.headers.get('location')?.includes('dzesta=paslepta'));

l = await lapa('/temas');
parbaude('paslēptā: nav bibliotēkā', !l.html.includes(nosaukums));
l = await lapa(`/temas?q=${encodeURIComponent(nosaukums)}`);
parbaude('paslēptā: neatrod arī meklējot', !l.html.includes(`/temas/${temas[0]}"`));
parbaude('paslēptā: tēmas lapa 404', (await lapa(`/temas/${temas[0]}`, sikdatne)).status === 404);
parbaude('paslēptā: labošanas forma 404', (await lapa(`/vaditajs/temas/${temas[0]}/labot`, sikdatne)).status === 404);
parbaude('paslēptā: atkārtota dzēšana 404', (await forma(`/vaditajs/temas/${temas[0]}/dzest`, {}, sikdatne)).status === 404);
l = await lapa('/vaditajs/speles', sikdatne);
parbaude('paslēptā: nav spēles izveides sarakstā', !l.html.includes(`name="temas" value="${temas[0]}"`) && l.html.includes(`name="temas" value="${temas[2]}"`));
r = await forma('/vaditajs/speles', { temas: [temas[0], temas[2], temas[3], 1], taimeris_s: 10, jautajumu_skaits: 10, deriguma_stundas: 1 }, sikdatne);
parbaude('paslēptā: spēli ar to izveidot nevar', r.status === 422 && (await r.text()).includes('vairs neeksistē'));

const mcpSaraksts = await temuSaraksts(lasitajsPool, { meklet: `Dzēšana spēlē` });
parbaude('MCP temu_saraksts: paslēptās nav', !mcpSaraksts.includes(nosaukums) && mcpSaraksts.includes(`Dzēšana spēlē C ${zimogs}`));
parbaude('MCP temas_jautajumi pēc id: nav atrasta', (await temasJautajumi(lasitajsPool, { tema: String(temas[0]) })).includes('nav atrasta'));
parbaude('MCP temas_jautajumi pēc nosaukuma: nav atrasta', (await temasJautajumi(lasitajsPool, { tema: nosaukums })).includes('nav atrasta'));
parbaude('MCP grutakie_jautajumi: paslēptās tēmas jautājumu nav', !(await grutakieJautajumi(lasitajsPool, { minAtbildes: 1, limits: 100 })).includes(nosaukums));

l = await lapa(`/speles/${speleId}`);
parbaude('vecās spēles rezultāti strādā un rāda tēmu un dalībnieku', l.status === 200 && l.html.includes(nosaukums) && l.html.includes('Testētājs'));

// Nosaukumu var izmantot jaunai tēmai
r = await forma('/vaditajs/temas', { nosaukums, apraksts: '' }, sikdatne);
const jaunaId = Number(r.headers.get('location')?.match(/temas\/(\d+)/)?.[1]);
parbaude('paslēptās tēmas nosaukums brīvs jaunai tēmai', r.status === 303 && jaunaId > 0 && jaunaId !== temas[0]);
r = await forma('/vaditajs/temas', { nosaukums: nosaukums.toUpperCase(), apraksts: '' }, sikdatne);
parbaude('aktīvās tēmas nosaukums joprojām unikāls (arī citiem burtiem)', r.status === 422 && (await r.text()).includes('jau ir'));

await pool.end();
await lasitajsPool.end();
console.log(kluduSkaits ? `\n${kluduSkaits} pārbaudes neizdevās.` : '\nVisas pārbaudes izdevās.');
process.exit(kluduSkaits ? 1 : 0);
