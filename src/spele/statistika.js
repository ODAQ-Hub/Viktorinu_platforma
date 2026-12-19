// Spēles statistika: katras kārtas un kopējais reitings ar nominācijām.
// Funkcijas saņem datubāzes savienojumu (`db`), lai tās varētu lietot gan lietotne (pool),
// gan MCP serveris ar tikai lasīšanas savienojumu.
import { aprekinatNominacijas, kopejaisLaiks, sakartotReitingu, videjaisLaiks } from './punkti.js';

function sagatavotReitingu(rindas, jautajumi, taimerisMs) {
  const arLaiku = rindas.map((r) => ({ ...r, kopejaisLaiksMs: kopejaisLaiks(r, jautajumi, taimerisMs) }));
  const reitings = sakartotReitingu(arLaiku).map((r) => ({ ...r, videjaisLaiksMs: videjaisLaiks(r) }));
  return { jautajumi, reitings, nominacijas: aprekinatNominacijas(reitings, jautajumi) };
}

// Atgriež { spele, kartas: [{ id, nr, tema, statuss, jautajumi, reitings, nominacijas }], kopejais } vai null.
// Jautājumu skaits = parādītie jautājumi (ja spēle beigta kārtas vidū, neparādītie neskaitās).
// Kārtas reitingā ir dalībnieki, kas pievienojās līdz kārtas sākumam vai tajā atbildēja.
export async function spelesStatistika(db, speleId) {
  const { rows: [spele] } = await db.query(
    'SELECT id, kods, statuss, taimeris_s, jautajumu_skaits, izveidota FROM speles WHERE id = $1',
    [speleId],
  );
  if (!spele) return null;

  const { rows: kartas } = await db.query(
    `SELECT k.id, k.nr, k.statuss, k.sakums, k.beigas, t.nosaukums AS tema,
            (SELECT count(*)::int FROM kartas_jautajumi kj
              WHERE kj.karta_id = k.id AND kj.paradits_laiks IS NOT NULL) AS jautajumi
       FROM kartas k JOIN temas t ON t.id = k.tema_id
      WHERE k.spele_id = $1
      ORDER BY k.nr`,
    [speleId],
  );
  const { rows: dalibnieki } = await db.query(
    'SELECT id, vards, pievienojies FROM dalibnieki WHERE spele_id = $1 ORDER BY id',
    [speleId],
  );
  const { rows: summas } = await db.query(
    `SELECT a.karta_id, a.dalibnieks_id,
            sum(a.punkti)::int AS punkti,
            count(*) FILTER (WHERE a.pareiza)::int AS pareizas,
            count(*)::int AS atbildetas,
            sum(a.reakcija_ms)::int AS kopejais_laiks_ms
       FROM atbildes_speletaju a JOIN kartas k ON k.id = a.karta_id
      WHERE k.spele_id = $1
      GROUP BY a.karta_id, a.dalibnieks_id`,
    [speleId],
  );
  const summa = new Map(summas.map((s) => [`${s.karta_id}:${s.dalibnieks_id}`, s]));
  const rinda = (d, s) => ({
    id: d.id,
    vards: d.vards,
    punkti: s?.punkti ?? 0,
    pareizas: s?.pareizas ?? 0,
    atbildetas: s?.atbildetas ?? 0,
    atbilzuLaiksMs: s?.kopejais_laiks_ms ?? 0,
  });
  const taimerisMs = spele.taimeris_s * 1000;

  const kartuStatistika = kartas.map((k) => {
    const rindas = dalibnieki
      .map((d) => ({ d, s: summa.get(`${k.id}:${d.id}`) }))
      .filter(({ d, s }) => s || d.pievienojies <= k.sakums)
      .map(({ d, s }) => rinda(d, s));
    return { id: k.id, nr: k.nr, tema: k.tema, statuss: k.statuss, sakums: k.sakums, ...sagatavotReitingu(rindas, k.jautajumi, taimerisMs) };
  });

  // Kopējais: visu kāršu summas; jautājumu skaits = visu kāršu parādītie jautājumi
  let kopejais = null;
  if (kartas.length) {
    const kopa = new Map();
    for (const s of summas) {
      const v = kopa.get(s.dalibnieks_id) ?? { punkti: 0, pareizas: 0, atbildetas: 0, kopejais_laiks_ms: 0 };
      for (const lauks of Object.keys(v)) v[lauks] += s[lauks];
      kopa.set(s.dalibnieks_id, v);
    }
    const pirmaSakums = kartas[0].sakums;
    const rindas = dalibnieki
      .filter((d) => kopa.has(d.id) || d.pievienojies <= pirmaSakums)
      .map((d) => rinda(d, kopa.get(d.id)));
    kopejais = sagatavotReitingu(rindas, kartas.reduce((s, k) => s + k.jautajumi, 0), taimerisMs);
  }

  return { spele, kartas: kartuStatistika, kopejais };
}
