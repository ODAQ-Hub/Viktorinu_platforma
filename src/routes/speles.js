// Spēles: dalībnieka lapa /join un vadītāja spēļu saraksts, izveide un panelis.
// /vaditajs/... lapas aizsargā pieprasitVaditaju (server.js).
import { Router } from 'express';
import { pool } from '../db/pool.js';
import { kludasPecLauka } from '../validacija/temas.js';
import { TEMU_SKAITS, derigumsShema, kodsShema, speleNoFormas, speleShema } from '../validacija/speles.js';
import { SpelesKluda, izveidotSpeli, mainitDerigumu } from '../spele/telpa.js';
import { spelesStatistika } from '../spele/statistika.js';

export const spelesRouter = Router();

// ---------- Dalībnieks ----------

spelesRouter.get('/join', (req, res) => {
  const kods = kodsShema.safeParse(req.query.kods);
  res.render('spele/dalibnieks', {
    virsraksts: 'Pievienoties spēlei',
    kods: kods.success ? kods.data : '',
  });
});

// Vienas spēles rezultāti (publiski): katras kārtas un kopējais reitings ar nominācijām.
// Kods redzams tikai beigušai spēlei, kad ar to vairs nevar pievienoties.
spelesRouter.get('/speles/:id', async (req, res, next) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return next();
  const stat = await spelesStatistika(pool, id);
  if (!stat) return next();
  res.render('spele/rezultati', { virsraksts: 'Spēles rezultāti', stat });
});

// ---------- Vadītājs ----------

async function spelesFormasDati() {
  const { rows: temas } = await pool.query(
    `SELECT t.id, t.nosaukums, count(j.id)::int AS skaits
       FROM temas t LEFT JOIN jautajumi j ON j.tema_id = t.id
      WHERE t.dzesta_laiks IS NULL
      GROUP BY t.id ORDER BY t.nosaukums`,
  );
  const { rows: speles } = await pool.query(
    `SELECT s.id, s.kods, s.statuss, s.izveidota, s.koda_deriguma_beigas,
            s.koda_deriguma_beigas < now() AS beidzies,
            (SELECT count(*)::int FROM dalibnieki d WHERE d.spele_id = s.id) AS dalibnieki
       FROM speles s ORDER BY s.izveidota DESC LIMIT 30`,
  );
  return { temas, speles };
}

async function spelesSaraksts(res, { vertibas, kludas = {} }, statuss = 200) {
  const { temas, speles } = await spelesFormasDati();
  res.status(statuss).render('spele/saraksts', {
    virsraksts: 'Spēles',
    temas,
    speles,
    vertibas,
    kludas,
    temuSkaits: TEMU_SKAITS,
  });
}

spelesRouter.get('/vaditajs/speles', async (req, res) => {
  await spelesSaraksts(res, {
    vertibas: { temas: [], taimeris_s: '15', jautajumu_skaits: '10', deriguma_stundas: '3' },
  });
});

spelesRouter.post('/vaditajs/speles', async (req, res) => {
  const forma = speleNoFormas(req.body);
  const parbaude = speleShema.safeParse(forma);
  if (!parbaude.success) {
    return spelesSaraksts(res, { vertibas: forma, kludas: kludasPecLauka(parbaude.error) }, 422);
  }
  try {
    const spele = await izveidotSpeli(parbaude.data);
    res.redirect(303, `/vaditajs/speles/${spele.id}`);
  } catch (err) {
    if (err instanceof SpelesKluda) {
      return spelesSaraksts(res, { vertibas: forma, kludas: { [err.lauks]: err.message } }, 422);
    }
    throw err;
  }
});

async function atrastSpeli(param) {
  const id = Number(param);
  if (!Number.isSafeInteger(id) || id < 1) return null;
  const { rows: [spele] } = await pool.query(
    `SELECT id, kods, statuss, taimeris_s, jautajumu_skaits, koda_deriguma_beigas,
            koda_deriguma_beigas < now() AS beidzies
       FROM speles WHERE id = $1`,
    [id],
  );
  return spele ?? null;
}

function pievienosanasAdrese(req, kods) {
  return `${req.protocol}://${req.get('host')}/join?kods=${kods}`;
}

async function panelis(req, res, spele, { kludas = {}, saglabats = false } = {}, statuss = 200) {
  res.status(statuss).render('spele/panelis', {
    virsraksts: `Spēle ${spele.kods}`,
    spele,
    adrese: pievienosanasAdrese(req, spele.kods),
    kludas,
    saglabats,
  });
}

spelesRouter.get('/vaditajs/speles/:id', async (req, res, next) => {
  const spele = await atrastSpeli(req.params.id);
  if (!spele) return next();
  await panelis(req, res, spele, { saglabats: req.query.saglabats === 'derigums' });
});

spelesRouter.post('/vaditajs/speles/:id/derigums', async (req, res, next) => {
  const spele = await atrastSpeli(req.params.id);
  if (!spele) return next();
  const parbaude = derigumsShema.safeParse(req.body);
  if (!parbaude.success) return panelis(req, res, spele, { kludas: kludasPecLauka(parbaude.error) }, 422);
  if (!(await mainitDerigumu(spele.id, parbaude.data.deriguma_stundas))) {
    return panelis(req, res, spele, { kludas: { deriguma_stundas: 'Beigušās spēles kodu mainīt nevar.' } }, 422);
  }
  res.redirect(303, `/vaditajs/speles/${spele.id}?saglabats=derigums`);
});
