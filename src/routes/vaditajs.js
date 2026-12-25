// Vadītāja formas: tēmu un jautājumu pievienošana un labošana.
// Visas šīs lapas aizsargā pieprasitVaditaju (server.js), kas pieprasa vadītāja sesiju.
import { Router } from 'express';
import { pool } from '../db/pool.js';
import { ievietotJautajumu } from '../db/jautajumi.js';
import {
  JAUTAJUMA_VEIDI,
  jautajumsNoFormas,
  jautajumsShema,
  kludasPecLauka,
  temaShema,
} from '../validacija/temas.js';

export const vaditajsRouter = Router();

function idNo(param) {
  const id = Number(param);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

const UNIKALS_PARKAPUMS = '23505';

// ---------- Tēmas ----------

function temaForma(res, { tema = null, vertibas, kludas = {} }, statuss = 200) {
  res.status(statuss).render('vaditajs/tema-forma', {
    virsraksts: tema ? `Labot tēmu: ${tema.nosaukums}` : 'Jauna tēma',
    tema,
    vertibas,
    kludas,
  });
}

async function saglabatTemu(req, res, tema) {
  const rezultats = temaShema.safeParse(req.body);
  if (!rezultats.success) {
    return temaForma(res, { tema, vertibas: req.body, kludas: kludasPecLauka(rezultats.error) }, 422);
  }
  const { nosaukums, apraksts } = rezultats.data;
  try {
    const { rows: [saglabata] } = tema
      ? await pool.query(
          'UPDATE temas SET nosaukums = $1, apraksts = $2 WHERE id = $3 RETURNING id',
          [nosaukums, apraksts, tema.id],
        )
      : await pool.query(
          'INSERT INTO temas (nosaukums, apraksts) VALUES ($1, $2) RETURNING id',
          [nosaukums, apraksts],
        );
    res.redirect(303, `/temas/${saglabata.id}?saglabats=tema`);
  } catch (err) {
    if (err.code === UNIKALS_PARKAPUMS) {
      return temaForma(
        res,
        { tema, vertibas: req.body, kludas: { nosaukums: 'Tēma ar šādu nosaukumu jau ir.' } },
        422,
      );
    }
    throw err;
  }
}

async function atrastTemu(id) {
  if (!id) return null;
  const { rows: [tema] } = await pool.query(
    'SELECT id, nosaukums, apraksts FROM temas WHERE id = $1 AND dzesta_laiks IS NULL',
    [id],
  );
  return tema ?? null;
}

vaditajsRouter.get('/vaditajs/temas/jauna', (req, res) => {
  temaForma(res, { vertibas: { nosaukums: '', apraksts: '' } });
});

vaditajsRouter.post('/vaditajs/temas', (req, res) => saglabatTemu(req, res, null));

vaditajsRouter.get('/vaditajs/temas/:id/labot', async (req, res, next) => {
  const tema = await atrastTemu(idNo(req.params.id));
  if (!tema) return next();
  temaForma(res, { tema, vertibas: tema });
});

vaditajsRouter.post('/vaditajs/temas/:id', async (req, res, next) => {
  const tema = await atrastTemu(idNo(req.params.id));
  if (!tema) return next();
  await saglabatTemu(req, res, tema);
});

// ---------- Tēmas dzēšana ----------
// GET parāda apstiprinājumu ("Vai tiešām vēlies dzēst?"), dzēš tikai POST.
// - tēma nav nevienā spēlē → izdzēš (jautājumi un atbildes ar CASCADE);
// - tēma ir spēlē, kas nav beigusies → noraida;
// - tēma ir tikai beigušās spēlēs → paslēpj (dzesta_laiks), jo kartas → temas ir RESTRICT
//   un veco spēļu rezultātiem jāsaglabājas.
const NEBEIGTA_SPELE =
  'Tēma ir iekļauta spēlē, kas vēl nav beigusies, tāpēc to nevar dzēst. Vispirms beidz spēli vadītāja panelī.';

function dzesanasLapa(res, tema, kluda = null, statuss = 200) {
  res.status(statuss).render('vaditajs/tema-dzest', { virsraksts: `Dzēst tēmu: ${tema.nosaukums}`, tema, kluda });
}

vaditajsRouter.get('/vaditajs/temas/:id/dzest', async (req, res, next) => {
  const tema = await atrastTemu(idNo(req.params.id));
  if (!tema) return next();
  const { rows: [s] } = await pool.query('SELECT count(*)::int AS skaits FROM jautajumi WHERE tema_id = $1', [tema.id]);
  dzesanasLapa(res, { ...tema, skaits: s.skaits });
});

vaditajsRouter.post('/vaditajs/temas/:id/dzest', async (req, res, next) => {
  const id = idNo(req.params.id);
  if (!id) return next();
  const client = await pool.connect();
  let rezultats;
  let tema;
  try {
    await client.query('BEGIN');
    // FOR UPDATE: vienlaikus nevar izveidot spēli ar šo tēmu (spēles izveide lieto FOR SHARE)
    ({ rows: [tema] } = await client.query(
      'SELECT id, nosaukums FROM temas WHERE id = $1 AND dzesta_laiks IS NULL FOR UPDATE',
      [id],
    ));
    if (!tema) {
      await client.query('ROLLBACK');
      return next();
    }
    const { rows: [speles] } = await client.query(
      `SELECT count(*)::int AS visas,
              count(*) FILTER (WHERE s.statuss <> 'beigusies')::int AS nebeigtas
         FROM speles_temas st JOIN speles s ON s.id = st.spele_id
        WHERE st.tema_id = $1`,
      [id],
    );
    if (speles.nebeigtas > 0) {
      rezultats = 'nebeigta';
    } else if (speles.visas === 0) {
      await client.query('DELETE FROM temas WHERE id = $1', [id]);
      rezultats = 'izdzesta';
    } else {
      await client.query('UPDATE temas SET dzesta_laiks = now() WHERE id = $1', [id]);
      rezultats = 'paslepta';
    }
    await client.query(rezultats === 'nebeigta' ? 'ROLLBACK' : 'COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  if (rezultats === 'nebeigta') return dzesanasLapa(res, tema, NEBEIGTA_SPELE, 409);
  res.redirect(303, `/temas?dzesta=${rezultats}&nosaukums=${encodeURIComponent(tema.nosaukums)}`);
});

// ---------- Jautājumi ----------

function jautajumsForma(res, { tema, jautajums = null, vertibas, kludas = {} }, statuss = 200) {
  res.status(statuss).render('vaditajs/jautajums-forma', {
    virsraksts: jautajums ? 'Labot jautājumu' : 'Jauns jautājums',
    tema,
    jautajums,
    vertibas,
    kludas,
    veidi: JAUTAJUMA_VEIDI,
  });
}

const tuksasVertibas = {
  teksts: '',
  veids: 'teksts',
  attela_url: '',
  gruti: '2',
  atbilde1: '',
  atbilde2: '',
  atbilde3: '',
  atbilde4: '',
  pareiza: '',
};

vaditajsRouter.get('/vaditajs/temas/:id/jautajumi/jauns', async (req, res, next) => {
  const tema = await atrastTemu(idNo(req.params.id));
  if (!tema) return next();
  jautajumsForma(res, { tema, vertibas: tuksasVertibas });
});

vaditajsRouter.post('/vaditajs/temas/:id/jautajumi', async (req, res, next) => {
  const tema = await atrastTemu(idNo(req.params.id));
  if (!tema) return next();

  const rezultats = jautajumsShema.safeParse(jautajumsNoFormas(req.body));
  if (!rezultats.success) {
    return jautajumsForma(res, { tema, vertibas: req.body, kludas: kludasPecLauka(rezultats.error) }, 422);
  }
  const j = rezultats.data;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await ievietotJautajumu(client, tema.id, j, 'manuali');
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  res.redirect(303, `/temas/${tema.id}?saglabats=jautajums`);
});

async function atrastJautajumu(id) {
  if (!id) return null;
  const { rows: [jautajums] } = await pool.query(
    `SELECT j.id, j.tema_id, j.teksts, j.veids, j.attela_url, j.gruti, j.avots,
            t.nosaukums AS tema_nosaukums
       FROM jautajumi j JOIN temas t ON t.id = j.tema_id
      WHERE j.id = $1 AND t.dzesta_laiks IS NULL`,
    [id],
  );
  if (!jautajums) return null;
  const { rows: atbildes } = await pool.query(
    'SELECT seciba, teksts, ir_pareiza FROM atbildes WHERE jautajums_id = $1 ORDER BY seciba',
    [id],
  );
  return { ...jautajums, atbildes };
}

function vertibasNoJautajuma(j) {
  const v = {
    teksts: j.teksts,
    veids: j.veids,
    attela_url: j.attela_url ?? '',
    gruti: String(j.gruti),
    pareiza: '',
  };
  j.atbildes.forEach((a) => {
    v[`atbilde${a.seciba}`] = a.teksts;
    if (a.ir_pareiza) v.pareiza = String(a.seciba - 1);
  });
  return v;
}

vaditajsRouter.get('/vaditajs/jautajumi/:id/labot', async (req, res, next) => {
  const jautajums = await atrastJautajumu(idNo(req.params.id));
  if (!jautajums) return next();
  const tema = { id: jautajums.tema_id, nosaukums: jautajums.tema_nosaukums };
  jautajumsForma(res, { tema, jautajums, vertibas: vertibasNoJautajuma(jautajums) });
});

vaditajsRouter.post('/vaditajs/jautajumi/:id', async (req, res, next) => {
  const jautajums = await atrastJautajumu(idNo(req.params.id));
  if (!jautajums) return next();
  const tema = { id: jautajums.tema_id, nosaukums: jautajums.tema_nosaukums };

  const rezultats = jautajumsShema.safeParse(jautajumsNoFormas(req.body));
  if (!rezultats.success) {
    return jautajumsForma(
      res,
      { tema, jautajums, vertibas: req.body, kludas: kludasPecLauka(rezultats.error) },
      422,
    );
  }
  const j = rezultats.data;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      'UPDATE jautajumi SET teksts = $1, veids = $2, attela_url = $3, gruti = $4 WHERE id = $5',
      [j.teksts, j.veids, j.attela_url, j.gruti, jautajums.id],
    );
    // Vispirms noņem pareizo atzīmi visām, lai indekss "tikai 1 pareiza" nesaķertos starp soļiem.
    // Atbildes atjauno pēc secības, lai saglabātos to id (uz tiem atsaucas spēlētāju atbildes).
    await client.query('UPDATE atbildes SET ir_pareiza = false WHERE jautajums_id = $1', [jautajums.id]);
    for (let i = 0; i < 4; i++) {
      await client.query(
        `INSERT INTO atbildes (jautajums_id, seciba, teksts, ir_pareiza) VALUES ($1, $2, $3, $4)
         ON CONFLICT (jautajums_id, seciba) DO UPDATE SET teksts = EXCLUDED.teksts, ir_pareiza = EXCLUDED.ir_pareiza`,
        [jautajums.id, i + 1, j.atbildes[i], i === j.pareizas_indekss],
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  res.redirect(303, `/temas/${tema.id}?saglabats=jautajums`);
});
