// MCP servera pārbaude ar oficiālo SDK klientu. Palaist pret TESTA datubāzi (serverim jābūt iestatītam
// DATABASE_URL_READONLY). Pārbauda visus 5 rīkus, "nekas nav atrasts" gadījumus un to, ka spēlējamās
// tēmas pareizās atbildes netiek atklātas.
//   BAZE=http://localhost:3125 PAROLE=<testa parole> node scripts/parbaude-mcp.mjs
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { io } from 'socket.io-client';

const BAZE = process.env.BAZE ?? 'http://localhost:3125';
const PAROLE = process.env.PAROLE;
if (!PAROLE) throw new Error('Norādi PAROLE (vadītāja testa parole).');

let kluduSkaits = 0;
function parbaude(nosaukums, ok, info = '') {
  if (!ok) kluduSkaits++;
  console.log(`${ok ? '✔' : '✖'} ${nosaukums}${info !== '' ? `  [${String(info).slice(0, 140).replaceAll('\n', ' ⏎ ')}]` : ''}`);
}

const klients = new Client({ name: 'viktorinas-parbaude', version: '1.0.0' });
await klients.connect(new StreamableHTTPClientTransport(new URL(`${BAZE}/mcp`)));
async function riks(name, args = {}) {
  const r = await klients.callTool({ name, arguments: args });
  return { teksts: r.content?.map((c) => c.text).join('\n') ?? '', kluda: Boolean(r.isError) };
}

// ---------- Rīku saraksts ----------
const { tools } = await klients.listTools();
const vardi = tools.map((t) => t.name).sort();
parbaude('5 rīki ar pareiziem nosaukumiem',
  JSON.stringify(vardi) === JSON.stringify(['dalibnieka_statistika', 'grutakie_jautajumi', 'temas_jautajumi', 'temu_saraksts', 'viktorinas_rezultati']), vardi.join(', '));
parbaude('visi rīki atzīmēti kā tikai lasoši', tools.every((t) => t.annotations?.readOnlyHint === true && t.annotations?.destructiveHint === false));
parbaude('katram rīkam latvisks apraksts ar "Lieto, kad"', tools.every((t) => t.description.includes('Lieto')));

// Testa zarā nedrīkst būt nebeigtu spēļu ar tēmām 1–4, citādi to atbildes ir paslēptas
const sakotneji = await riks('temas_jautajumi', { tema: 4 });
parbaude('sākumā testa zarā nav nebeigtu spēļu ar šīm tēmām', !sakotneji.teksts.includes('vēl nav beigusies'));

// ---------- temu_saraksts ----------
let r = await riks('temu_saraksts');
parbaude('temu_saraksts: visas tēmas ar skaitu un spēlēšanas reizēm', r.teksts.includes('„Zinātne”') && /jautājumi, spēlēta \d+ reizes/.test(r.teksts), r.teksts.split('\n')[0]);
r = await riks('temu_saraksts', { meklet: 'Ventas' });
parbaude('temu_saraksts: meklē arī jautājumu tekstos', r.teksts.includes('Latvijas daba'), r.teksts.split('\n')[0]);
r = await riks('temu_saraksts', { meklet: 'zzz-neeksistē' });
parbaude('temu_saraksts: nekas nav atrasts', r.teksts.includes('Neviena tēma neatbilst'), r.teksts);

// ---------- temas_jautajumi ----------
r = await riks('temas_jautajumi', { tema: 'Vēsture' });
const pareizo = (r.teksts.match(/← pareizā/g) ?? []).length;
const jautajumu = (r.teksts.match(/^\d+\. /gm) ?? []).length;
parbaude('temas_jautajumi: katram jautājumam 4 atbildes un 1 pareizā',
  jautajumu >= 12 && pareizo === jautajumu && (r.teksts.match(/^ {3}[ABCD]\) /gm) ?? []).length === jautajumu * 4, `${jautajumu} jaut., ${pareizo} pareizās`);
r = await riks('temas_jautajumi', { tema: 4, gruti: 3 });
parbaude('temas_jautajumi: pēc id un grūtības', r.teksts.includes('ar grūtību 3'), r.teksts.split('\n')[0]);
r = await riks('temas_jautajumi', { tema: 999999 });
parbaude('temas_jautajumi: neesoša tēma', r.teksts.includes('nav atrasta'), r.teksts);
r = await riks('temas_jautajumi', { tema: 'ģeogrāfija' });
parbaude('temas_jautajumi: vairākas atbilstošas → lūdz precizēt', r.teksts.includes('vairākas tēmas'), r.teksts);

// ---------- viktorinas_rezultati ----------
r = await riks('viktorinas_rezultati', { kods: '482913' });
parbaude('viktorinas_rezultati: demo spēle pēc koda', r.teksts.includes('SUPERMENS: Zibens') && r.teksts.includes('1. kārta: Zinātne'), r.teksts.split('\n')[0]);
r = await riks('viktorinas_rezultati', { datums: '2026-12-10' });
parbaude('viktorinas_rezultati: pēc datuma', r.teksts.includes('482913'));
r = await riks('viktorinas_rezultati', { kods: '000000' });
parbaude('viktorinas_rezultati: nav atrasta', r.teksts.includes('nav atrasta'), r.teksts);
r = await riks('viktorinas_rezultati', { datums: '2001-01-01' });
parbaude('viktorinas_rezultati: datumā nav spēļu', r.teksts.includes('nav notikusi neviena spēle'), r.teksts);
r = await riks('viktorinas_rezultati', { kods: '12' });
parbaude('viktorinas_rezultati: nederīgs kods → kļūda', r.kluda, r.teksts);

// ---------- dalibnieka_statistika ----------
r = await riks('dalibnieka_statistika', { vards: 'zibens' });
parbaude('dalibnieka_statistika: atrod (reģistrnejutīgi), punkti un īpatsvars', r.teksts.includes('Dalībnieks „Zibens”') && r.teksts.includes('pareizo īpatsvars') && r.teksts.includes('482913'), r.teksts.split('\n')[1]);
r = await riks('dalibnieka_statistika', { vards: 'Zib' });
parbaude('dalibnieka_statistika: nav atrasts, piedāvā līdzīgus', r.teksts.includes('nav atrasts') && r.teksts.includes('„Zibens”'), r.teksts);
r = await riks('dalibnieka_statistika', { vards: 'Neesošais' });
parbaude('dalibnieka_statistika: nav atrasts', r.teksts.includes('nav atrasts'), r.teksts);

// ---------- grutakie_jautajumi ----------
r = await riks('grutakie_jautajumi', { limits: 5 });
const procentuSaraksts = [...r.teksts.matchAll(/\((\d+) %\)/g)].map((m) => Number(m[1]));
parbaude('grutakie_jautajumi: sakārtoti pēc pareizo īpatsvara', procentuSaraksts.length === 5 && procentuSaraksts.every((p, i, a) => i === 0 || a[i - 1] <= p), procentuSaraksts.join(', '));
r = await riks('grutakie_jautajumi', { tema: 'Zinātne', minAtbildes: 100 });
parbaude('grutakie_jautajumi: nekas neatbilst', r.teksts.includes('Nav jautājumu'), r.teksts);

// ---------- Spēlējamās tēmas pareizās atbildes netiek atklātas ----------
const body = (o) => new URLSearchParams(Object.entries(o).flatMap(([k, v]) => [].concat(v).map((x) => [k, String(x)])));
const ieeja = await fetch(`${BAZE}/vaditajs/ieiet`, { method: 'POST', redirect: 'manual', body: body({ parole: PAROLE, atpakal: '/' }) });
const sikdatne = ieeja.headers.get('set-cookie').split(';')[0];
const sp = await fetch(`${BAZE}/vaditajs/speles`, {
  method: 'POST', redirect: 'manual', headers: { cookie: sikdatne },
  body: body({ temas: [1, 2, 3, 4], taimeris_s: 20, jautajumu_skaits: 10, deriguma_stundas: 1 }),
});
const speleId = Number(sp.headers.get('location').match(/(\d+)$/)[1]);
const html = await (await fetch(`${BAZE}/vaditajs/speles/${speleId}`, { headers: { cookie: sikdatne } })).text();
const kods = html.match(/class="spele-kods">(\d{6})</)[1];
const savienot = (h = {}) => new Promise((ok) => { const s = io(BAZE, { transports: ['websocket'], extraHeaders: h, forceNew: true }); s.once('connect', () => ok(s)); });
const emit = (s, n, d) => new Promise((ok) => s.emit(n, d, ok));
const V = await savienot({ cookie: sikdatne });
const D = await savienot();
await emit(D, 'pievienoties', { kods, vards: 'MCP tests' });
await emit(D, 'balsot', { temaId: 1 });
await emit(V, 'sakt', { speleId });
r = await riks('temas_jautajumi', { tema: 1 });
parbaude('spēles laikā: pašreizējās tēmas pareizās atbildes paslēptas', r.teksts.includes('vēl nav beigusies') && !r.teksts.includes('← pareizā'), r.teksts.split('\n')[1]);
r = await riks('temas_jautajumi', { tema: 2 });
parbaude('spēles laikā: arī nākamo kārtu tēmu atbildes paslēptas', r.teksts.includes('vēl nav beigusies') && !r.teksts.includes('← pareizā'));
r = await riks('grutakie_jautajumi', { tema: 3, minAtbildes: 1 });
parbaude('spēles laikā: grutakie_jautajumi arī neatklāj pareizo', r.teksts.includes('paslēpta') && !/pareizā atbilde: [^(]/.test(r.teksts), r.teksts.split('\n')[1]);
r = await riks('viktorinas_rezultati', { kods });
parbaude('spēles laikā: aktīvās spēles kods netiek izpausts', r.teksts.includes('kods paslēpts'), r.teksts.split('\n')[0]);
await emit(V, 'beigt', { speleId });
r = await riks('temas_jautajumi', { tema: 1 });
parbaude('pēc spēles: pareizās atbildes atkal redzamas', r.teksts.includes('← pareizā'));
V.close();
D.close();

// ---------- HTTP ----------
parbaude('GET /mcp → 405', (await fetch(`${BAZE}/mcp`)).status === 405);

await klients.close();
console.log(kluduSkaits ? `\n${kluduSkaits} pārbaudes NEIZDEVĀS` : '\nVisas pārbaudes izdevās');
process.exit(kluduSkaits ? 1 : 0);
