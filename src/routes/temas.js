// Tēmu bibliotēka un vienas tēmas skats (publiska lasīšana).
// Publiskajā skatā atbildes netiek rādītas, lai dalībnieki tās neredzētu pirms spēles.
import { Router } from 'express';
import { pool } from '../db/pool.js';

export const temasRouter = Router();

const KARTOSANA = {
  nosaukums: 't.nosaukums ASC',
  jaunakas: 't.izveidota DESC, t.id DESC',
  jautajumi: 'jautajumu_skaits DESC, t.nosaukums ASC',
  populararas: 'speleta DESC, t.nosaukums ASC',
};

// Spēlē vajag vismaz 10 jautājumus (jautājumu skaits spēlē ir 10–12)
const MIN_SPELEI = 10;

function droseLike(teksts) {
  return '%' + teksts.replace(/[\\%_]/g, (z) => '\\' + z) + '%';
}

temasRouter.get('/temas', async (req, res) => {
  const meklet = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
  const kartot = Object.hasOwn(KARTOSANA, req.query.kartot) ? req.query.kartot : 'nosaukums';
  const gatavas = req.query.gatavas === '1';

  const { rows: temas } = await pool.query(
    `SELECT t.id, t.nosaukums, t.apraksts,
            count(j.id)::int AS jautajumu_skaits,
            count(j.id) FILTER (WHERE j.avots = 'MI')::int AS mi_skaits,
            (SELECT count(*) FROM kartas k WHERE k.tema_id = t.id)::int AS speleta
       FROM temas t
       LEFT JOIN jautajumi j ON j.tema_id = t.id
      WHERE t.dzesta_laiks IS NULL
        AND ($1 = ''
         OR t.nosaukums ILIKE $2
         OR t.apraksts ILIKE $2
         OR EXISTS (SELECT 1 FROM jautajumi jj WHERE jj.tema_id = t.id AND jj.teksts ILIKE $2))
      GROUP BY t.id
     HAVING count(j.id) >= $3
      ORDER BY ${KARTOSANA[kartot]}`,
    [meklet, droseLike(meklet), gatavas ? MIN_SPELEI : 0],
  );

  res.render('temas/saraksts', {
    virsraksts: 'Tēmu bibliotēka',
    temas,
    meklet,
    kartot,
    gatavas,
    minSpelei: MIN_SPELEI,
    // Paziņojums pēc tēmas dzēšanas (nosaukums tiek parādīts ar EJS aizstāšanu)
    dzesta: ['izdzesta', 'paslepta'].includes(req.query.dzesta) ? req.query.dzesta : null,
    dzestaNosaukums: typeof req.query.nosaukums === 'string' ? req.query.nosaukums.slice(0, 100) : '',
  });
});

temasRouter.get('/temas/:id', async (req, res, next) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return next();

  const { rows: [tema] } = await pool.query(
    `SELECT t.id, t.nosaukums, t.apraksts, t.izveidota,
            (SELECT count(*) FROM kartas k WHERE k.tema_id = t.id)::int AS speleta
       FROM temas t WHERE t.id = $1 AND t.dzesta_laiks IS NULL`,
    [id],
  );
  if (!tema) return next();

  const grutiAtlase = ['1', '2', '3'].includes(req.query.gruti) ? Number(req.query.gruti) : null;

  const { rows: jautajumi } = await pool.query(
    `SELECT id, teksts, veids, attela_url, gruti, avots
       FROM jautajumi
      WHERE tema_id = $1 AND ($2::int IS NULL OR gruti = $2)
      ORDER BY id`,
    [id, grutiAtlase],
  );

  // Atbildes (arī pareizo) sūtām uz pārlūku tikai vadītājam
  if (req.irVaditajs && jautajumi.length > 0) {
    const { rows: atbildes } = await pool.query(
      `SELECT jautajums_id, teksts, ir_pareiza FROM atbildes
        WHERE jautajums_id = ANY($1::int[]) ORDER BY jautajums_id, seciba`,
      [jautajumi.map((j) => j.id)],
    );
    for (const j of jautajumi) j.atbildes = atbildes.filter((a) => a.jautajums_id === j.id);
  }

  const { rows: [skaits] } = await pool.query(
    'SELECT count(*)::int AS kopa FROM jautajumi WHERE tema_id = $1',
    [id],
  );

  res.render('temas/skats', {
    virsraksts: tema.nosaukums,
    tema,
    jautajumi,
    kopa: skaits.kopa,
    grutiAtlase,
    minSpelei: MIN_SPELEI,
    saglabats: ['tema', 'jautajums', 'mi'].includes(req.query.saglabats) ? req.query.saglabats : null,
    saglabatoSkaits: Math.min(Math.max(Number.parseInt(req.query.skaits, 10) || 0, 0), 10),
  });
});
