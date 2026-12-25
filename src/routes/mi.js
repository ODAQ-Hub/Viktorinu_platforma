// "Ģenerēt ar MI": vadītājs pieprasa melnrakstus, pārskata un labo tos, un tikai tad saglabā.
// Visas šīs lapas aizsargā pieprasitVaditaju (server.js), kas pieprasa vadītāja sesiju.
import { Router } from 'express';
import { pool } from '../db/pool.js';
import { ievietotJautajumu } from '../db/jautajumi.js';
import { generetJautajumus, atlikusieIzsaukumi, MiKluda, MAX_JAUTAJUMU, LIMITS_STUNDA } from '../mi/generet.js';
import {
  jautajumsNoFormas,
  jautajumsShema,
  kludasPecLauka,
  miPieprasijumsShema,
} from '../validacija/temas.js';

export const miRouter = Router();

async function atrastTemu(param) {
  const id = Number(param);
  if (!Number.isSafeInteger(id) || id < 1) return null;
  const { rows: [tema] } = await pool.query('SELECT id, nosaukums, apraksts FROM temas WHERE id = $1 AND dzesta_laiks IS NULL', [id]);
  return tema ?? null;
}

function pieprasijumaForma(res, { tema, vertibas, kludas = {}, kluda = null }, statuss = 200) {
  res.status(statuss).render('mi/pieprasijums', {
    virsraksts: `Ģenerēt ar MI: ${tema.nosaukums}`,
    tema,
    vertibas,
    kludas,
    kluda,
    atlikusi: atlikusieIzsaukumi(),
    limits: LIMITS_STUNDA,
    maxJautajumu: MAX_JAUTAJUMU,
  });
}

function melnrakstaForma(res, { tema, jautajumi, kludas = [], kopkluda = null, izmesti = 0 }, statuss = 200) {
  res.status(statuss).render('mi/melnraksts', {
    virsraksts: `MI melnraksts: ${tema.nosaukums}`,
    tema,
    jautajumi,
    kludas,
    kopkluda,
    izmesti,
  });
}

miRouter.get('/vaditajs/temas/:id/mi', async (req, res, next) => {
  const tema = await atrastTemu(req.params.id);
  if (!tema) return next();
  pieprasijumaForma(res, { tema, vertibas: { skaits: '5', gruti: '2', noradijumi: '' } });
});

miRouter.post('/vaditajs/temas/:id/mi', async (req, res, next) => {
  const tema = await atrastTemu(req.params.id);
  if (!tema) return next();

  const parbaude = miPieprasijumsShema.safeParse(req.body);
  if (!parbaude.success) {
    return pieprasijumaForma(res, { tema, vertibas: req.body, kludas: kludasPecLauka(parbaude.error) }, 422);
  }
  const { skaits, gruti, noradijumi } = parbaude.data;

  const { rows } = await pool.query(
    'SELECT teksts FROM jautajumi WHERE tema_id = $1 ORDER BY id LIMIT 300',
    [tema.id],
  );

  try {
    const { jautajumi, izmesti } = await generetJautajumus({
      tema,
      esosie: rows.map((r) => r.teksts),
      skaits,
      gruti,
      noradijumi,
    });
    const vertibas = jautajumi.map((j) => ({
      saglabat: '1',
      teksts: j.teksts,
      atbilde1: j.atbildes[0],
      atbilde2: j.atbildes[1],
      atbilde3: j.atbildes[2],
      atbilde4: j.atbildes[3],
      pareiza: String(j.pareizas_indekss),
      gruti: String(j.gruti),
      paskaidrojums: j.paskaidrojums,
    }));
    melnrakstaForma(res, { tema, jautajumi: vertibas, izmesti });
  } catch (err) {
    if (err instanceof MiKluda) {
      return pieprasijumaForma(res, { tema, vertibas: req.body, kluda: err.message }, 502);
    }
    throw err;
  }
});

miRouter.post('/vaditajs/temas/:id/mi/saglabat', async (req, res, next) => {
  const tema = await atrastTemu(req.params.id);
  if (!tema) return next();

  const skaits = Math.min(Math.max(Number.parseInt(req.body.skaits, 10) || 0, 0), MAX_JAUTAJUMU);
  const jautajumi = [];
  const kludas = [];
  const saglabajami = [];

  for (let i = 0; i < skaits; i++) {
    const p = `j${i}_`;
    const vertibas = {
      saglabat: req.body[`${p}saglabat`] === '1' ? '1' : '',
      teksts: req.body[`${p}teksts`],
      atbilde1: req.body[`${p}atbilde1`],
      atbilde2: req.body[`${p}atbilde2`],
      atbilde3: req.body[`${p}atbilde3`],
      atbilde4: req.body[`${p}atbilde4`],
      pareiza: req.body[`${p}pareiza`],
      gruti: req.body[`${p}gruti`],
      paskaidrojums: typeof req.body[`${p}paskaidrojums`] === 'string' ? req.body[`${p}paskaidrojums`].slice(0, 1000) : '',
    };
    jautajumi.push(vertibas);
    kludas.push({});
    if (!vertibas.saglabat) continue;

    const r = jautajumsShema.safeParse({ ...jautajumsNoFormas(req.body, p), veids: 'teksts', attela_url: '' });
    if (r.success) saglabajami.push(r.data);
    else kludas[i] = kludasPecLauka(r.error);
  }

  if (kludas.some((k) => Object.keys(k).length > 0)) {
    return melnrakstaForma(
      res,
      { tema, jautajumi, kludas, kopkluda: 'Dažos atzīmētajos jautājumos ir kļūdas. Izlabo tās vai noņem atzīmi "Saglabāt".' },
      422,
    );
  }
  if (saglabajami.length === 0) {
    return melnrakstaForma(
      res,
      { tema, jautajumi, kludas, kopkluda: 'Atzīmē vismaz vienu jautājumu, ko saglabāt.' },
      422,
    );
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const j of saglabajami) await ievietotJautajumu(client, tema.id, j, 'MI');
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  res.redirect(303, `/temas/${tema.id}?saglabats=mi&skaits=${saglabajami.length}`);
});
