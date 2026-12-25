// MCP rīku vaicājumi un teksta formatēšana. Visi rīki TIKAI LASA (db = tikai lasīšanas savienojums).
// Rīki atgriež latvisku tekstu, ko Claude var tieši izmantot atbildē. Ja nekas nav atrasts, to pasaka skaidri.
import { spelesStatistika } from '../spele/statistika.js';

const LAIKA_JOSLA = 'Europe/Riga';
const datums = (d) => new Date(d).toLocaleString('lv-LV', { timeZone: LAIKA_JOSLA, dateStyle: 'medium', timeStyle: 'short' });
const sek = (ms) => (ms == null ? '–' : `${(ms / 1000).toFixed(1).replace('.', ',')} s`);
const procenti = (dala, viss) => (viss > 0 ? `${Math.round((dala / viss) * 100)} %` : '–');
const BURTI = ['A', 'B', 'C', 'D'];
// Latviešu skaitļa saskaņošana: 1, 21, 31 … → vienskaitlis (izņemot 11)
const sk = (n, viens, daudz) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? viens : daudz}`;

function likeParaugs(teksts) {
  return `%${teksts.replace(/[\\%_]/g, (z) => `\\${z}`)}%`;
}

// Tēmu meklē pēc id vai nosaukuma (precīzi, tad daļēji). Atgriež { tema } vai { kluda }.
async function atrastTemu(db, tema) {
  const t = String(tema).trim();
  if (/^\d+$/.test(t)) {
    const { rows } = await db.query('SELECT id, nosaukums, apraksts FROM temas WHERE id = $1 AND dzesta_laiks IS NULL', [Number(t)]);
    return rows[0] ? { tema: rows[0] } : { kluda: `Tēma ar id ${t} nav atrasta. Izmanto temu_saraksts, lai redzētu esošās tēmas.` };
  }
  const { rows: precizi } = await db.query('SELECT id, nosaukums, apraksts FROM temas WHERE lower(nosaukums) = lower($1) AND dzesta_laiks IS NULL', [t]);
  if (precizi[0]) return { tema: precizi[0] };
  const { rows: daleji } = await db.query(
    "SELECT id, nosaukums, apraksts FROM temas WHERE nosaukums ILIKE $1 ESCAPE '\\' AND dzesta_laiks IS NULL ORDER BY nosaukums LIMIT 10",
    [likeParaugs(t)],
  );
  if (daleji.length === 1) return { tema: daleji[0] };
  if (daleji.length > 1) {
    return { kluda: `Nosaukumam „${t}” atbilst vairākas tēmas: ${daleji.map((x) => `„${x.nosaukums}” (id ${x.id})`).join(', ')}. Precizē tēmu.` };
  }
  return { kluda: `Tēma „${t}” nav atrasta. Izmanto temu_saraksts, lai redzētu esošās tēmas.` };
}

// Tēmas, kas iekļautas vēl nebeigtā spēlē (kods derīgs vai kārta notiek). Visas 4 spēles tēmas dalībnieki
// redz jau uzgaidāmajā telpā, tāpēc slēpjam ne tikai pašreizējo, bet arī nākamo kārtu tēmu pareizās atbildes.
const SLEPTS = 'šī tēma ir iekļauta spēlē, kas vēl nav beigusies, tāpēc pareizās atbildes netiek rādītas';
async function slepjamasTemas(db) {
  const { rows } = await db.query(
    `SELECT DISTINCT st.tema_id
       FROM speles_temas st JOIN speles s ON s.id = st.spele_id
      WHERE s.statuss <> 'beigusies'
        AND (s.koda_deriguma_beigas > now()
             OR EXISTS (SELECT 1 FROM kartas k WHERE k.spele_id = s.id AND k.statuss = 'notiek'))`,
  );
  return new Set(rows.map((r) => r.tema_id));
}

// ---------- 1. temu_saraksts ----------
export async function temuSaraksts(db, { meklet } = {}) {
  const m = meklet?.trim() || null;
  const { rows } = await db.query(
    `SELECT t.id, t.nosaukums, t.apraksts,
            (SELECT count(*)::int FROM jautajumi j WHERE j.tema_id = t.id) AS jautajumi,
            (SELECT count(*)::int FROM kartas k WHERE k.tema_id = t.id AND k.statuss = 'pabeigta') AS speleta
       FROM temas t
      WHERE t.dzesta_laiks IS NULL AND ($1::text IS NULL OR t.nosaukums ILIKE $1 ESCAPE '\\' OR t.apraksts ILIKE $1 ESCAPE '\\'
         OR EXISTS (SELECT 1 FROM jautajumi j WHERE j.tema_id = t.id AND j.teksts ILIKE $1 ESCAPE '\\'))
      ORDER BY t.nosaukums
      LIMIT 100`,
    [m ? likeParaugs(m) : null],
  );
  if (!rows.length) {
    return m ? `Neviena tēma neatbilst meklējumam „${m}”.` : 'Bibliotēkā vēl nav nevienas tēmas.';
  }
  const virsraksts = m ? `Meklējumam „${m}” atbilst ${sk(rows.length, 'tēma', 'tēmas')}:` : `Bibliotēkā ir ${sk(rows.length, 'tēma', 'tēmas')}:`;
  return [
    virsraksts,
    ...rows.map(
      (t) =>
        `- „${t.nosaukums}” (id ${t.id}): ${sk(t.jautajumi, 'jautājums', 'jautājumi')}, spēlēta ${sk(t.speleta, 'reizi', 'reizes')}${t.apraksts ? `. ${t.apraksts}` : ''}`,
    ),
  ].join('\n');
}

// ---------- 2. temas_jautajumi ----------
export async function temasJautajumi(db, { tema, gruti } = {}) {
  const atr = await atrastTemu(db, tema);
  if (atr.kluda) return atr.kluda;
  const t = atr.tema;
  const { rows } = await db.query(
    `SELECT j.id, j.teksts, j.veids, j.attela_url, j.gruti, j.avots,
            json_agg(json_build_object('teksts', a.teksts, 'ir_pareiza', a.ir_pareiza) ORDER BY a.seciba) AS atbildes
       FROM jautajumi j JOIN atbildes a ON a.jautajums_id = j.id
      WHERE j.tema_id = $1 AND ($2::int IS NULL OR j.gruti = $2)
      GROUP BY j.id ORDER BY j.id`,
    [t.id, gruti ?? null],
  );
  if (!rows.length) {
    return gruti
      ? `Tēmā „${t.nosaukums}” nav jautājumu ar grūtību ${gruti}.`
      : `Tēmā „${t.nosaukums}” vēl nav neviena jautājuma.`;
  }
  const slept = (await slepjamasTemas(db)).has(t.id);
  const rindas = [
    `Tēma „${t.nosaukums}” (id ${t.id}): ${sk(rows.length, 'jautājums', 'jautājumi')}${gruti ? ` ar grūtību ${gruti}` : ''}.`,
  ];
  if (slept) rindas.push(`Uzmanību: ${SLEPTS}.`);
  rows.forEach((j, i) => {
    rindas.push('');
    rindas.push(`${i + 1}. ${j.teksts} [grūtība ${j.gruti}, avots ${j.avots}${j.attela_url ? `, attēls ${j.attela_url}` : ''}]`);
    j.atbildes.forEach((a, k) => rindas.push(`   ${BURTI[k]}) ${a.teksts}${!slept && a.ir_pareiza ? '  ← pareizā' : ''}`));
  });
  return rindas.join('\n');
}

// ---------- 3. viktorinas_rezultati ----------
function formatetReitingu(dati) {
  const n = dati.nominacijas;
  const nom = (kas, f) => (kas.length ? `${kas.map((x) => x.vards).join(', ')} (${f(kas[0])})` : 'nav');
  return [
    `   SUPERMENS: ${nom(n.supermens, (x) => `${x.punkti} p.`)}; Ātrākais: ${nom(n.atrakais, (x) => `vid. ${sek(x.videjaisLaiksMs)}`)}; Gudrākais: ${nom(n.gudrakais, (x) => `${x.pareizas} pareizi`)}`,
    ...dati.reitings.map(
      (r) => `   ${r.vieta}. ${r.vards}: ${r.punkti} p., pareizi ${r.pareizas}/${dati.jautajumi}, vid. laiks ${sek(r.videjaisLaiksMs)}`,
    ),
  ];
}

function formatetSpeli(stat) {
  const s = stat.spele;
  const beigusies = s.statuss === 'beigusies';
  const statuss = { gaida: 'vēl nav sākusies', notiek: 'notiek', beigusies: 'beigusies' }[s.statuss];
  const rindas = [
    `Spēle ${beigusies ? s.kods : '(kods paslēpts, jo spēle vēl nav beigusies)'}: ${datums(s.izveidota)}, ${statuss}, ${sk(stat.kartas.length, 'kārta', 'kārtas')}, taimeris ${s.taimeris_s} s.`,
  ];
  if (!stat.kartas.length) {
    rindas.push('   Šajā spēlē vēl nav nospēlēta neviena kārta.');
    return rindas.join('\n');
  }
  if (stat.kartas.length > 1 && stat.kopejais) {
    rindas.push(`Kopējais reitings (${stat.kopejais.jautajumi} jautājumi):`, ...formatetReitingu(stat.kopejais));
  }
  for (const k of stat.kartas) {
    rindas.push(`${k.nr}. kārta: ${k.tema} (${k.jautajumi} jautājumi${k.statuss === 'notiek' ? ', notiek' : ''}):`, ...formatetReitingu(k));
  }
  return rindas.join('\n');
}

export async function viktorinasRezultati(db, { kods, datums: diena } = {}) {
  let speles;
  if (kods) {
    ({ rows: speles } = await db.query('SELECT id FROM speles WHERE kods = $1', [kods]));
    if (!speles.length) return `Spēle ar kodu ${kods} nav atrasta.`;
  } else if (diena) {
    ({ rows: speles } = await db.query(
      `SELECT id FROM speles WHERE (izveidota AT TIME ZONE '${LAIKA_JOSLA}')::date = $1::date ORDER BY izveidota LIMIT 10`,
      [diena],
    ));
    if (!speles.length) return `${diena} nav notikusi neviena spēle.`;
  } else {
    ({ rows: speles } = await db.query('SELECT id FROM speles ORDER BY izveidota DESC LIMIT 1'));
    if (!speles.length) return 'Vēl nav nevienas spēles.';
  }
  const teksti = [];
  for (const { id } of speles) teksti.push(formatetSpeli(await spelesStatistika(db, id)));
  const ievads = !kods && !diena ? 'Nav norādīts kods vai datums, tāpēc rādu pēdējo spēli.\n\n' : '';
  return ievads + teksti.join('\n\n');
}

// ---------- 4. dalibnieka_statistika ----------
export async function dalibniekaStatistika(db, { vards, kods } = {}) {
  const v = vards.trim();
  const { rows } = await db.query(
    `SELECT d.id, d.vards, s.id AS spele_id, s.kods, s.statuss, s.izveidota,
            count(a.id)::int AS atbildetas,
            count(a.id) FILTER (WHERE a.pareiza)::int AS pareizas,
            coalesce(sum(a.punkti), 0)::int AS punkti,
            round(avg(a.reakcija_ms))::int AS vid_ms
       FROM dalibnieki d
       JOIN speles s ON s.id = d.spele_id
       LEFT JOIN atbildes_speletaju a ON a.dalibnieks_id = d.id
      WHERE lower(d.vards) = lower($1) AND ($2::text IS NULL OR s.kods = $2)
      GROUP BY d.id, s.id
      ORDER BY s.izveidota DESC
      LIMIT 20`,
    [v, kods ?? null],
  );
  if (!rows.length) {
    const { rows: lidzigi } = await db.query(
      "SELECT DISTINCT vards FROM dalibnieki WHERE vards ILIKE $1 ESCAPE '\\' ORDER BY vards LIMIT 5",
      [likeParaugs(v)],
    );
    const kur = kods ? ` spēlē ${kods}` : '';
    return `Dalībnieks „${v}”${kur} nav atrasts.${lidzigi.length ? ` Līdzīgi vārdi: ${lidzigi.map((x) => `„${x.vards}”`).join(', ')}.` : ''}`;
  }
  const rindas = [`Dalībnieks „${rows[0].vards}”: ${sk(rows.length, 'spēle', 'spēles')}.`];
  let kopa = { punkti: 0, pareizas: 0, atbildetas: 0, jautajumi: 0, laiks: 0 };
  for (const r of rows) {
    const stat = await spelesStatistika(db, r.spele_id);
    const vieta = stat.kopejais?.reitings.find((x) => x.id === r.id)?.vieta;
    const jautajumi = stat.kopejais?.jautajumi ?? 0;
    const kodsTeksts = r.statuss === 'beigusies' ? `spēle ${r.kods}` : 'spēle (kods paslēpts, vēl nav beigusies)';
    rindas.push(
      `- ${kodsTeksts}, ${datums(r.izveidota)}: ${r.punkti} p.${vieta ? `, ${vieta}. vieta no ${stat.kopejais.reitings.length}` : ''}; ` +
        `pareizi ${r.pareizas} no ${jautajumi} jautājumiem (${procenti(r.pareizas, jautajumi)}), ` +
        `atbildēti ${r.atbildetas} (pareizo īpatsvars no atbildētajiem ${procenti(r.pareizas, r.atbildetas)}); ` +
        `vidējais laiks ${sek(r.vid_ms)}`,
    );
    kopa = {
      punkti: kopa.punkti + r.punkti,
      pareizas: kopa.pareizas + r.pareizas,
      atbildetas: kopa.atbildetas + r.atbildetas,
      jautajumi: kopa.jautajumi + jautajumi,
      laiks: kopa.laiks + (r.vid_ms ?? 0) * r.atbildetas,
    };
  }
  if (rows.length > 1) {
    rindas.push(
      `Kopā: ${kopa.punkti} p., pareizi ${kopa.pareizas} no ${kopa.jautajumi} (${procenti(kopa.pareizas, kopa.jautajumi)}), ` +
        `vidējais laiks ${sek(kopa.atbildetas ? kopa.laiks / kopa.atbildetas : null)}.`,
    );
  }
  rindas.push('Piezīme: vārds ir unikāls tikai vienas spēles ietvaros, tāpēc dažādās spēlēs tas var būt dažādi cilvēki.');
  return rindas.join('\n');
}

// ---------- 5. grutakie_jautajumi ----------
export async function grutakieJautajumi(db, { tema, limits = 10, minAtbildes = 3 } = {}) {
  let temaId = null;
  let temasNosaukums = null;
  if (tema !== undefined && tema !== null && String(tema).trim()) {
    const atr = await atrastTemu(db, tema);
    if (atr.kluda) return atr.kluda;
    temaId = atr.tema.id;
    temasNosaukums = atr.tema.nosaukums;
  }
  const { rows } = await db.query(
    `SELECT j.id, j.teksts, j.tema_id, t.nosaukums AS tema,
            count(a.id)::int AS atbildes,
            count(a.id) FILTER (WHERE a.pareiza)::int AS pareizas,
            (SELECT at.teksts FROM atbildes at WHERE at.jautajums_id = j.id AND at.ir_pareiza) AS pareiza
       FROM jautajumi j
       JOIN temas t ON t.id = j.tema_id
       JOIN atbildes_speletaju a ON a.jautajums_id = j.id
      WHERE t.dzesta_laiks IS NULL AND ($1::int IS NULL OR j.tema_id = $1)
      GROUP BY j.id, t.nosaukums
     HAVING count(a.id) >= $2
      ORDER BY count(a.id) FILTER (WHERE a.pareiza)::float / count(a.id), count(a.id) DESC, j.id
      LIMIT $3`,
    [temaId, minAtbildes, limits],
  );
  const kur = temasNosaukums ? ` tēmā „${temasNosaukums}”` : '';
  if (!rows.length) {
    return `Nav jautājumu${kur}, uz kuriem spēlēs būtu iesniegtas vismaz ${minAtbildes} atbildes. Pamēģini mazāku minAtbildes vai citu tēmu.`;
  }
  const slept = await slepjamasTemas(db);
  return [
    `Grūtākie jautājumi${kur} (zemākais pareizo atbilžu īpatsvars; skaitās tikai iesniegtās atbildes, vismaz ${minAtbildes}):`,
    ...rows.map(
      (j, i) =>
        `${i + 1}. ${j.teksts} (tēma „${j.tema}”): pareizi ${j.pareizas} no ${j.atbildes} (${procenti(j.pareizas, j.atbildes)}); ` +
        `pareizā atbilde: ${slept.has(j.tema_id) ? '(paslēpta: tēma iekļauta vēl nebeigtā spēlē)' : j.pareiza}`,
    ),
  ].join('\n');
}
