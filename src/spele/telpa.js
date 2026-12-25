// Spēles izveide, dalībnieku pievienošana, balsošana un uzgaidāmās telpas stāvoklis (datubāze).
import crypto from 'node:crypto';
import { pool } from '../db/pool.js';
import { MAX_DALIBNIEKU, TEMU_SKAITS } from '../validacija/speles.js';

// Kļūda, kuras ziņojumu drīkst rādīt lietotājam. `lauks` norāda formas lauku.
export class SpelesKluda extends Error {
  constructor(zinojums, lauks = '_') {
    super(zinojums);
    this.lauks = lauks;
  }
}

const UNIKALS_PARKAPUMS = '23505';

function jaunsKods() {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
}

export async function izveidotSpeli({ temas, taimeris_s, jautajumu_skaits, deriguma_stundas }) {
  const { rows: temuDati } = await pool.query(
    `SELECT t.id, t.nosaukums, count(j.id)::int AS skaits
       FROM temas t LEFT JOIN jautajumi j ON j.tema_id = t.id
      WHERE t.id = ANY($1::int[]) AND t.dzesta_laiks IS NULL
      GROUP BY t.id`,
    [temas],
  );
  if (temuDati.length !== TEMU_SKAITS) {
    throw new SpelesKluda('Kāda no izvēlētajām tēmām vairs neeksistē. Atjauno lapu un izvēlies vēlreiz.', 'temas');
  }
  const parMaz = temuDati.filter((t) => t.skaits < jautajumu_skaits);
  if (parMaz.length) {
    const saraksts = parMaz.map((t) => `„${t.nosaukums}” (${t.skaits})`).join(', ');
    throw new SpelesKluda(
      `Tēmās ir mazāk jautājumu nekā spēles jautājumu skaits (${jautajumu_skaits}): ${saraksts}. Pievieno jautājumus vai samazini skaitu.`,
      'temas',
    );
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // FOR SHARE: kamēr spēle tiek veidota, tās tēmas nevar vienlaikus izdzēst vai paslēpt
    const { rowCount: aktivas } = await client.query(
      'SELECT 1 FROM temas WHERE id = ANY($1::int[]) AND dzesta_laiks IS NULL FOR SHARE',
      [temas],
    );
    if (aktivas !== TEMU_SKAITS) {
      throw new SpelesKluda('Kāda no izvēlētajām tēmām vairs neeksistē. Atjauno lapu un izvēlies vēlreiz.', 'temas');
    }
    let spele;
    for (let meginajums = 0; !spele; meginajums++) {
      try {
        await client.query('SAVEPOINT kods');
        ({ rows: [spele] } = await client.query(
          `INSERT INTO speles (kods, taimeris_s, jautajumu_skaits, koda_deriguma_beigas)
           VALUES ($1, $2, $3, now() + make_interval(hours => $4)) RETURNING id, kods`,
          [jaunsKods(), taimeris_s, jautajumu_skaits, deriguma_stundas],
        ));
      } catch (err) {
        // Kods jau aizņemts (ļoti reti): mēģinām citu
        if (err.code !== UNIKALS_PARKAPUMS || meginajums >= 9) throw err;
        await client.query('ROLLBACK TO SAVEPOINT kods');
      }
    }
    for (const temaId of temas) {
      await client.query('INSERT INTO speles_temas (spele_id, tema_id) VALUES ($1, $2)', [spele.id, temaId]);
    }
    await client.query('COMMIT');
    return spele;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function mainitDerigumu(speleId, stundas) {
  const { rowCount } = await pool.query(
    `UPDATE speles SET koda_deriguma_beigas = now() + make_interval(hours => $2)
      WHERE id = $1 AND statuss <> 'beigusies'`,
    [speleId, stundas],
  );
  return rowCount > 0;
}

export async function pievienotDalibnieku({ kods, vards }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Bloķējam spēles rindu, lai divi vienlaicīgi pievienotie nepārsniegtu 15 dalībniekus
    const { rows: [spele] } = await client.query(
      `SELECT id, kods, statuss, koda_deriguma_beigas < now() AS beidzies
         FROM speles WHERE kods = $1 FOR UPDATE`,
      [kods],
    );
    if (!spele) throw new SpelesKluda('Nepareizs spēles kods. Pārbaudi to un mēģini vēlreiz.', 'kods');
    if (spele.statuss === 'beigusies' || spele.beidzies) {
      throw new SpelesKluda('Šīs spēles kods vairs nav derīgs. Palūdz vadītājam jaunu kodu.', 'kods');
    }
    const { rows: [{ skaits }] } = await client.query(
      'SELECT count(*)::int AS skaits FROM dalibnieki WHERE spele_id = $1',
      [spele.id],
    );
    if (skaits >= MAX_DALIBNIEKU) {
      throw new SpelesKluda(`Spēlē jau ir ${MAX_DALIBNIEKU} dalībnieki. Vairāk pievienoties nevar.`, 'kods');
    }
    let dalibnieks;
    try {
      ({ rows: [dalibnieks] } = await client.query(
        'INSERT INTO dalibnieki (spele_id, vards) VALUES ($1, $2) RETURNING id, vards',
        [spele.id, vards],
      ));
    } catch (err) {
      if (err.code === UNIKALS_PARKAPUMS) {
        throw new SpelesKluda(`Vārds „${vards}” šajā spēlē jau ir aizņemts. Izvēlies citu.`, 'vards');
      }
      throw err;
    }
    await client.query('COMMIT');
    return { speleId: spele.id, kods: spele.kods, dalibnieks };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// Atgriešanās pēc savienojuma pārrāvuma (žetons jau pārbaudīts)
export async function atrastDalibnieku(dalibnieksId) {
  const { rows: [d] } = await pool.query(
    `SELECT d.id, d.vards, d.spele_id, s.kods, s.statuss
       FROM dalibnieki d JOIN speles s ON s.id = d.spele_id
      WHERE d.id = $1`,
    [dalibnieksId],
  );
  if (!d) throw new SpelesKluda('Tavs dalībnieka ieraksts vairs nav atrodams. Pievienojies vēlreiz.');
  // Beigušās spēles dalībnieku atpakaļ nelaiž (socket.js): pārlūks spēli aizmirst un rāda koda ievadi
  return {
    speleId: d.spele_id,
    kods: d.kods,
    beigusies: d.statuss === 'beigusies',
    dalibnieks: { id: d.id, vards: d.vards },
  };
}

// Kārtas numurs, par kuru tagad balso: nospēlēto kāršu skaits + 1
async function balsosanasKarta(client, speleId) {
  const { rows: [r] } = await client.query(
    `SELECT count(*)::int AS kartas,
            count(*) FILTER (WHERE statuss = 'notiek')::int AS notiek
       FROM kartas WHERE spele_id = $1`,
    [speleId],
  );
  return { nr: r.kartas + 1, notiek: r.notiek > 0 };
}

export async function balsot({ dalibnieksId, speleId, temaId }) {
  const { rows: [spele] } = await pool.query('SELECT statuss FROM speles WHERE id = $1', [speleId]);
  if (!spele || spele.statuss === 'beigusies') throw new SpelesKluda('Spēle jau ir beigusies.');
  const karta = await balsosanasKarta(pool, speleId);
  if (karta.notiek) throw new SpelesKluda('Kārta jau notiek. Balsot varēs pirms nākamās kārtas.');
  if (karta.nr > TEMU_SKAITS) throw new SpelesKluda('Visas tēmas jau ir nospēlētas.');

  const { rows: [deriga] } = await pool.query(
    `SELECT 1 FROM speles_temas st
      WHERE st.spele_id = $1 AND st.tema_id = $2
        AND NOT EXISTS (SELECT 1 FROM kartas k WHERE k.spele_id = $1 AND k.tema_id = $2)`,
    [speleId, temaId],
  );
  if (!deriga) throw new SpelesKluda('Par šo tēmu nevar balsot.');

  await pool.query(
    `INSERT INTO balsis (dalibnieks_id, karta_nr, tema_id) VALUES ($1, $2, $3)
     ON CONFLICT (dalibnieks_id, karta_nr) DO UPDATE SET tema_id = EXCLUDED.tema_id`,
    [dalibnieksId, karta.nr, temaId],
  );
}

export async function manaBalss(dalibnieksId, speleId) {
  const karta = await balsosanasKarta(pool, speleId);
  const { rows: [b] } = await pool.query(
    'SELECT tema_id FROM balsis WHERE dalibnieks_id = $1 AND karta_nr = $2',
    [dalibnieksId, karta.nr],
  );
  return b?.tema_id ?? null;
}

// Uzgaidāmās telpas stāvoklis visiem istabas dalībniekiem. Nesatur atbildes.
export async function telpasStavoklis(speleId) {
  const { rows: [spele] } = await pool.query(
    `SELECT id, kods, statuss, taimeris_s, jautajumu_skaits, koda_deriguma_beigas
       FROM speles WHERE id = $1`,
    [speleId],
  );
  if (!spele) return null;
  const karta = await balsosanasKarta(pool, speleId);

  const { rows: temas } = await pool.query(
    `SELECT t.id, t.nosaukums,
            EXISTS (SELECT 1 FROM kartas k WHERE k.spele_id = $1 AND k.tema_id = t.id) AS speleta,
            (SELECT count(*)::int FROM balsis b JOIN dalibnieki d ON d.id = b.dalibnieks_id
              WHERE d.spele_id = $1 AND b.karta_nr = $2 AND b.tema_id = t.id) AS balsis
       FROM speles_temas st JOIN temas t ON t.id = st.tema_id
      WHERE st.spele_id = $1
      ORDER BY t.nosaukums`,
    [speleId, karta.nr],
  );
  const { rows: dalibnieki } = await pool.query(
    `SELECT d.id, d.vards,
            EXISTS (SELECT 1 FROM balsis b WHERE b.dalibnieks_id = d.id AND b.karta_nr = $2) AS balsojis
       FROM dalibnieki d WHERE d.spele_id = $1 ORDER BY d.pievienojies, d.id`,
    [speleId, karta.nr],
  );
  return {
    spele: {
      id: spele.id,
      kods: spele.kods,
      statuss: spele.statuss,
      taimeris_s: spele.taimeris_s,
      jautajumu_skaits: spele.jautajumu_skaits,
      koda_deriguma_beigas: spele.koda_deriguma_beigas,
    },
    kartaNr: karta.nr,
    kartaNotiek: karta.notiek,
    maxDalibnieku: MAX_DALIBNIEKU,
    temas,
    dalibnieki,
  };
}
