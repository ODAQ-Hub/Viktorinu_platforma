// Spēles dzinējs: kārtas sākšana, jautājumu izsūtīšana, servera taimeris, atbildes un punkti.
// Pulkstenis ir TIKAI serverī. Pareizā atbilde glabājas tikai servera atmiņā un tiek izsūtīta
// notikumā `pareiza_atbilde` pēc taimera beigām. Notikums `jautajums` to nekad nesatur:
// atbildes ir sajauktas un dalībnieks sūta tikai indeksu 0–3.
import crypto from 'node:crypto';
import { pool } from '../db/pool.js';
import { TEMU_SKAITS } from '../validacija/speles.js';
import { aprekinatPunktus, izveletiesTemu, sajaukt } from './punkti.js';
import { spelesStatistika } from './statistika.js';
import { SpelesKluda, telpasStavoklis } from './telpa.js';

export const PAREIZAS_RADISANA_MS = 3000;
// Kārtas sākumā visi 2 s redz "Gatavojies!", tikai tad visiem vienlaikus tiek izsūtīts 1. jautājums.
// Taimeris, paradits_laiks un reakcijas laiks sākas tikai pēc pauzes. Starp jautājumiem pauzes nav.
export const PAUZE_MS = 2000;
// Tīkla aizkave: atbildes, kas izsūtītas pēdējā brīdī, pieņem vēl 300 ms. Reakcijas laiku
// ierobežo ar T, un pareizo atbildi izsūta tikai pēc šī loga, tāpēc to nevar izmantot.
export const IECIETIBA_MS = 300;
// Ja uz jautājumu jau atbildējuši visi tiešsaistē esošie dalībnieki, pareizo atbildi rāda pēc 0,5 s,
// negaidot taimera beigas. Punktu formulā T joprojām ir izvēlētais taimeris.
export const ATRA_PAREJA_MS = 500;
const UNIKALS_PARKAPUMS = '23505';
const randomInt = (n) => crypto.randomInt(n);

// tiessaistesDalibnieki(speleId) → Set ar tiešsaistē esošo dalībnieku id (unikāli dalībnieki,
// nevis savienojumi; vadītājs tur nav). Nāk no socket.js.
export function izveidotDzineju({ io, istaba, izsutitTelpu, tiessaistesDalibnieki = () => new Set() }) {
  const aktivas = new Map(); // speleId → kārtas stāvoklis atmiņā
  const sakas = new Set(); // aizsardzība pret dubultu "Sākt" klikšķi
  // Spēles, kurās pēc kārtas vadītājs ir atvēris balsošanu par nākamo kārtu ("Nākamā kārta").
  // Pirms 1. kārtas balsošana ir atvērta vienmēr. Pēc pārstartēšanas vadītājs pogu nospiež vēlreiz.
  const balsosana = new Set();

  const irAktiva = (speleId) => aktivas.has(speleId);
  const balsosanaAtverta = (speleId, kartaNr) => kartaNr === 1 || balsosana.has(speleId);

  // ---------- Kārtas sākšana ----------
  async function sakt(speleId, temaIzvele = null) {
    if (aktivas.has(speleId) || sakas.has(speleId)) throw new SpelesKluda('Kārta jau notiek.');
    sakas.add(speleId);
    try {
      // Ja serveris pārstartējās kārtas laikā, turpinām to pašu kārtu
      const { rows: [nepabeigta] } = await pool.query(
        "SELECT id FROM kartas WHERE spele_id = $1 AND statuss = 'notiek'",
        [speleId],
      );
      if (nepabeigta) {
        const st = await ieladetKartu(nepabeigta.id);
        aktivas.set(speleId, st);
        await izsutitTelpu(speleId);
        saktPauzi(st);
        return { ok: true, turpinata: true };
      }

      const telpa = await telpasStavoklis(speleId);
      if (!telpa) throw new SpelesKluda('Spēle nav atrasta.');
      if (telpa.spele.statuss === 'beigusies') throw new SpelesKluda('Spēle jau ir beigusies.');
      if (!telpa.dalibnieki.length) throw new SpelesKluda('Vēl nav neviena dalībnieka.');
      if (telpa.kartaNr > TEMU_SKAITS) throw new SpelesKluda('Visas tēmas jau ir nospēlētas.');
      if (!balsosanaAtverta(speleId, telpa.kartaNr)) {
        throw new SpelesKluda('Vispirms nospied “Nākamā kārta”, lai dalībnieki varētu nobalsot par tēmu.');
      }

      const izvele = izveletiesTemu(telpa.temas, temaIzvele);
      if (izvele.kluda) throw new SpelesKluda(izvele.kluda);
      if (izvele.neizskirts) {
        return {
          ok: false,
          kluda: 'Balsis sadalījās vienādi. Izvēlies, kuru tēmu spēlēt.',
          neizskirts: telpa.temas.filter((t) => izvele.neizskirts.includes(t.id)).map((t) => ({ id: t.id, nosaukums: t.nosaukums })),
        };
      }

      const kartaId = await izveidotKartu(speleId, izvele.temaId, telpa.kartaNr, telpa.spele.jautajumu_skaits);
      balsosana.delete(speleId);
      const st = await ieladetKartu(kartaId);
      aktivas.set(speleId, st);
      await izsutitTelpu(speleId);
      saktPauzi(st);
      return { ok: true };
    } finally {
      sakas.delete(speleId);
    }
  }

  async function izveidotKartu(speleId, temaId, nr, jautajumuSkaits) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT 1 FROM speles WHERE id = $1 FOR UPDATE', [speleId]);
      const { rows: [karta] } = await client.query(
        'INSERT INTO kartas (spele_id, tema_id, nr) VALUES ($1, $2, $3) RETURNING id',
        [speleId, temaId, nr],
      );
      const { rows: jautajumi } = await client.query(
        'SELECT id FROM jautajumi WHERE tema_id = $1 ORDER BY random() LIMIT $2',
        [temaId, jautajumuSkaits],
      );
      if (jautajumi.length < jautajumuSkaits) {
        throw new SpelesKluda(`Tēmā ir tikai ${jautajumi.length} jautājumi, bet vajag ${jautajumuSkaits}.`);
      }
      for (const [i, j] of jautajumi.entries()) {
        await client.query(
          'INSERT INTO kartas_jautajumi (karta_id, jautajums_id, seciba) VALUES ($1, $2, $3)',
          [karta.id, j.id, i + 1],
        );
      }
      await client.query("UPDATE speles SET statuss = 'notiek' WHERE id = $1", [speleId]);
      await client.query('COMMIT');
      return karta.id;
    } catch (err) {
      await client.query('ROLLBACK');
      if (err.code === UNIKALS_PARKAPUMS) throw new SpelesKluda('Šī kārta jau ir sākta.');
      throw err;
    } finally {
      client.release();
    }
  }

  async function ieladetKartu(kartaId) {
    const { rows: [k] } = await pool.query(
      `SELECT k.id, k.spele_id, k.nr, k.tema_id, t.nosaukums AS tema, s.taimeris_s
         FROM kartas k JOIN temas t ON t.id = k.tema_id JOIN speles s ON s.id = k.spele_id
        WHERE k.id = $1`,
      [kartaId],
    );
    const { rows } = await pool.query(
      `SELECT kj.seciba, kj.paradits_laiks IS NOT NULL AS paradits,
              j.id, j.teksts, j.veids, j.attela_url,
              json_agg(json_build_object('id', a.id, 'teksts', a.teksts, 'ir_pareiza', a.ir_pareiza)
                       ORDER BY a.seciba) AS atbildes
         FROM kartas_jautajumi kj
         JOIN jautajumi j ON j.id = kj.jautajums_id
         JOIN atbildes a ON a.jautajums_id = j.id
        WHERE kj.karta_id = $1
        GROUP BY kj.seciba, kj.paradits_laiks, j.id
        ORDER BY kj.seciba`,
      [kartaId],
    );
    const jautajumi = rows.map((r) => {
      const atbildes = sajaukt(r.atbildes, randomInt);
      return {
        id: r.id,
        seciba: r.seciba,
        paradits: r.paradits,
        teksts: r.teksts,
        veids: r.veids,
        attela_url: r.attela_url,
        atbildes, // [{ id, teksts, ir_pareiza }] sajauktā secībā (tikai serverī)
        pareizaIdx: atbildes.findIndex((a) => a.ir_pareiza),
      };
    });
    // Turpinot pēc pārstartēšanas, jau parādītos jautājumus izlaižam
    const pirmaisNeparaditais = jautajumi.findIndex((j) => !j.paradits);
    return {
      speleId: k.spele_id,
      kartaId: k.id,
      nr: k.nr,
      tema: k.tema,
      taimerisMs: k.taimeris_s * 1000,
      jautajumi,
      idx: (pirmaisNeparaditais === -1 ? jautajumi.length : pirmaisNeparaditais) - 1,
      faze: 'gaida',
      izsutitsMs: 0,
      beigasMs: 0,
      pauzesBeigasMs: 0,
      zime: 0, // jautājuma kārtas numurs: vecs taimeris ar citu zīmi neko nedara
      atbildes: new Map(), // dalibnieksId → { izvele, reakcijaMs, pareiza, punkti }
      saglabatas: new Set(), // dalībnieki, kuru atbilde jau ir datubāzē
      saglabajas: new Set(), // vēl nepabeigtās atbilžu saglabāšanas (Promise)
      atrsTaimeris: null, // ātrās pārejas (0,5 s) taimeris
      kopa: await kartasKopsummas(k.id), // dalibnieksId → punkti šajā kārtā
      pedejaPareiza: null,
      taimeris: null,
    };
  }

  async function kartasKopsummas(kartaId) {
    const { rows } = await pool.query(
      'SELECT dalibnieks_id, sum(punkti)::int AS punkti FROM atbildes_speletaju WHERE karta_id = $1 GROUP BY dalibnieks_id',
      [kartaId],
    );
    return new Map(rows.map((r) => [r.dalibnieks_id, r.punkti]));
  }

  // Taimera solis ar kļūdu apstrādi: ja datubāze uz brīdi nav pieejama, kārta tiek
  // "apturēta" un vadītājs to var turpināt ar pogu (tas pats ceļš kā pēc pārstartēšanas).
  function dzinejsSolis(st, fn) {
    Promise.resolve()
      .then(() => fn(st))
      .catch(async (err) => {
        console.error('spēles dzinējs:', err);
        clearTimeout(st.taimeris);
        clearTimeout(st.atrsTaimeris);
        if (aktivas.get(st.speleId) === st) aktivas.delete(st.speleId);
        await izsutitTelpu(st.speleId).catch(() => {});
      });
  }

  // ---------- Pauze "Gatavojies!" kārtas sākumā ----------
  // Kārta jau ir `aktivas`, tāpēc otrs "Sākt" klikšķis tiek noraidīts. "Beigt" notīra st.taimeris
  // un izņem kārtu no `aktivas`, tāpēc pirmais jautājums netiek izsūtīts.
  function saktPauzi(st) {
    if (aktivas.get(st.speleId) !== st) return;
    st.faze = 'gatavojas';
    st.pauzesBeigasMs = Date.now() + PAUZE_MS;
    io.to(istaba(st.speleId)).emit('gatavojies', gatavojiesZina(st));
    st.taimeris = setTimeout(
      () => dzinejsSolis(st, (s) => s.faze === 'gatavojas' && nakamaisJautajums(s)),
      PAUZE_MS,
    );
  }

  function gatavojiesZina(st) {
    return { kartaNr: st.nr, tema: st.tema, atlikusiMs: Math.max(0, st.pauzesBeigasMs - Date.now()) };
  }

  // ---------- Jautājuma cikls ----------
  function publiskaisJautajums(st, dalibnieksId = null) {
    const j = st.jautajumi[st.idx];
    return {
      kartaNr: st.nr,
      tema: st.tema,
      nr: st.idx + 1,
      kopa: st.jautajumi.length,
      teksts: j.teksts,
      veids: j.veids,
      attela_url: j.attela_url,
      atbildes: j.atbildes.map((a) => a.teksts), // bez id un bez ir_pareiza
      taimeris_s: st.taimerisMs / 1000,
      atlikusiMs: st.faze === 'jautajums' ? Math.max(0, st.beigasMs - Date.now()) : 0,
      tavaIzvele: dalibnieksId !== null ? (st.atbildes.get(dalibnieksId)?.izvele ?? null) : null,
    };
  }

  async function dalibniekuSkaits(speleId) {
    const { rows: [r] } = await pool.query('SELECT count(*)::int AS n FROM dalibnieki WHERE spele_id = $1', [speleId]);
    return r.n;
  }

  async function atbilzuSkaits(st) {
    return { nr: st.idx + 1, atbildejusi: st.atbildes.size, dalibnieki: await dalibniekuSkaits(st.speleId) };
  }

  async function nakamaisJautajums(st) {
    if (aktivas.get(st.speleId) !== st) return; // kārta apturēta
    st.idx++;
    if (st.idx >= st.jautajumi.length) return beigtKartu(st);

    st.faze = 'gaida';
    await pool.query('UPDATE kartas_jautajumi SET paradits_laiks = now() WHERE karta_id = $1 AND seciba = $2', [
      st.kartaId,
      st.jautajumi[st.idx].seciba,
    ]);
    st.atbildes = new Map();
    st.saglabatas = new Set();
    st.saglabajas = new Set();
    st.pedejaPareiza = null;
    const zime = ++st.zime;
    st.faze = 'jautajums';
    st.izsutitsMs = Date.now();
    st.beigasMs = st.izsutitsMs + st.taimerisMs;
    io.to(istaba(st.speleId)).emit('jautajums', publiskaisJautajums(st));
    st.taimeris = setTimeout(() => dzinejsSolis(st, (s) => paraditPareizo(s, zime)), st.taimerisMs + IECIETIBA_MS);
    io.to(istaba(st.speleId)).emit('atbilzu_skaits', await atbilzuSkaits(st));
  }

  // ---------- Ātrā pāreja: visi tiešsaistē esošie dalībnieki jau atbildējuši ----------
  function visiAtbildejusi(st) {
    const tiessaiste = tiessaistesDalibnieki(st.speleId);
    if (!tiessaiste.size) return false; // tiešsaistē neviena: gaidām taimeri
    for (const id of tiessaiste) if (!st.saglabatas.has(id)) return false;
    return true;
  }

  // Izsauc pēc katras saglabātas atbildes un kad dalībnieks atvienojas (socket.js)
  function parbauditVisusAtbildejusus(speleId) {
    const st = aktivas.get(speleId);
    if (!st || st.faze !== 'jautajums' || st.atrsTaimeris || !visiAtbildejusi(st)) return;
    const zime = st.zime;
    st.atrsTaimeris = setTimeout(() => {
      st.atrsTaimeris = null;
      if (st.zime !== zime || st.faze !== 'jautajums') return;
      // 0,5 s laikā kāds varēja pievienoties no jauna: tad gaidām viņa atbildi vai taimeri
      if (!visiAtbildejusi(st)) return;
      dzinejsSolis(st, (s) => paraditPareizo(s, zime));
    }, ATRA_PAREJA_MS);
  }

  // Pareizo atbildi katram jautājumam izsūta tieši vienu reizi: to var izsaukt gan taimeris, gan
  // ātrā pāreja, bet `faze` mainās sinhroni (pirms jebkura await), tāpēc otrs izsaukums neko nedara.
  async function paraditPareizo(st, zime) {
    if (aktivas.get(st.speleId) !== st) return;
    if (st.zime !== zime || st.faze !== 'jautajums') return;
    st.faze = 'pareiza'; // no šī brīža jaunas atbildes netiek pieņemtas
    clearTimeout(st.taimeris);
    clearTimeout(st.atrsTaimeris);
    st.atrsTaimeris = null;
    // Visām jau pieņemtajām atbildēm jābūt saglabātām datubāzē pirms pareizās atbildes izsūtīšanas
    await Promise.allSettled([...st.saglabajas]);
    if (aktivas.get(st.speleId) !== st) return; // pa to laiku vadītājs beidza spēli
    const j = st.jautajumi[st.idx];
    const sadalijums = [0, 0, 0, 0];
    const rezultati = {};
    for (const [id, a] of st.atbildes) {
      sadalijums[a.izvele]++;
      st.kopa.set(id, (st.kopa.get(id) ?? 0) + a.punkti);
    }
    for (const [id, punkti] of st.kopa) {
      const a = st.atbildes.get(id);
      rezultati[id] = { izvele: a?.izvele ?? null, pareiza: a?.pareiza ?? false, punkti: a?.punkti ?? 0, kopa: punkti };
    }
    st.pedejaPareiza = {
      nr: st.idx + 1,
      kopa: st.jautajumi.length,
      pareiza: j.pareizaIdx,
      pareizaTeksts: j.atbildes[j.pareizaIdx].teksts,
      sadalijums,
      rezultati, // dalibnieksId → šī jautājuma un kārtas punkti
    };
    io.to(istaba(st.speleId)).emit('pareiza_atbilde', st.pedejaPareiza);
    st.taimeris = setTimeout(
      () => dzinejsSolis(st, (s) => s.zime === zime && s.faze === 'pareiza' && nakamaisJautajums(s)),
      PAREIZAS_RADISANA_MS,
    );
  }

  async function beigtKartu(st) {
    st.faze = 'beigas';
    const pedeja = st.nr >= TEMU_SKAITS; // maksimums 4 kārtas: pēc pēdējās spēle beidzas pati
    await pool.query("UPDATE kartas SET statuss = 'pabeigta', beigas = now() WHERE id = $1", [st.kartaId]);
    if (pedeja) await pool.query("UPDATE speles SET statuss = 'beigusies' WHERE id = $1", [st.speleId]);
    aktivas.delete(st.speleId);
    io.to(istaba(st.speleId)).emit('statistika', await statistikasZina(st.speleId));
    await izsutitTelpu(st.speleId);
  }

  // ---------- Starp kārtām: nākamā kārta vai spēles beigas ----------
  async function nakamaKarta(speleId) {
    if (aktivas.has(speleId)) throw new SpelesKluda('Kārta vēl notiek.');
    const telpa = await telpasStavoklis(speleId);
    if (!telpa) throw new SpelesKluda('Spēle nav atrasta.');
    if (telpa.spele.statuss === 'beigusies') throw new SpelesKluda('Spēle jau ir beigusies.');
    if (telpa.kartaNotiek) throw new SpelesKluda('Iepriekšējā kārta nav pabeigta. Nospied “Turpināt kārtu”.');
    if (telpa.kartaNr === 1) throw new SpelesKluda('Pirmajai kārtai balsošana jau ir atvērta.');
    if (telpa.kartaNr > TEMU_SKAITS) throw new SpelesKluda('Visas tēmas jau ir nospēlētas.');
    balsosana.add(speleId);
    io.to(istaba(speleId)).emit('nakama_karta', { kartaNr: telpa.kartaNr });
    await izsutitTelpu(speleId);
    return { ok: true, kartaNr: telpa.kartaNr };
  }

  // Vadītājs beidz spēli jebkurā brīdī. Ja kārta notiek, to aptur: jau iegūtie punkti paliek,
  // neparādītie jautājumi statistikā neskaitās.
  async function beigt(speleId) {
    const { rows: [spele] } = await pool.query('SELECT statuss FROM speles WHERE id = $1', [speleId]);
    if (!spele) throw new SpelesKluda('Spēle nav atrasta.');
    if (spele.statuss === 'beigusies') throw new SpelesKluda('Spēle jau ir beigusies.');
    const st = aktivas.get(speleId);
    if (st) {
      clearTimeout(st.taimeris);
      clearTimeout(st.atrsTaimeris);
      aktivas.delete(speleId);
    }
    balsosana.delete(speleId);
    await pool.query(
      "UPDATE kartas SET statuss = 'pabeigta', beigas = now() WHERE spele_id = $1 AND statuss = 'notiek'",
      [speleId],
    );
    await pool.query("UPDATE speles SET statuss = 'beigusies' WHERE id = $1", [speleId]);
    io.to(istaba(speleId)).emit('statistika', await statistikasZina(speleId));
    await izsutitTelpu(speleId);
    return { ok: true };
  }

  // Notikuma `statistika` saturs: pēdējās kārtas statistika; ja spēle beigusies, arī kopējais
  // reitings un nominācijas. Dalībnieku ID ir tikai, lai katrs atrastu sevi sarakstā.
  async function statistikasZina(speleId) {
    const s = await spelesStatistika(pool, speleId);
    const beigusies = s.spele.statuss === 'beigusies';
    return {
      speleId,
      beigusies,
      karta: s.kartas.at(-1) ?? null,
      kopejais: beigusies ? s.kopejais : null,
      kartuSkaits: s.kartas.length,
      vairTemu: TEMU_SKAITS - s.kartas.length,
    };
  }

  // ---------- Atbildes ----------
  async function atbildet(speleId, dalibnieksId, dati) {
    const sanemtsMs = Date.now(); // reakcijas laiks = servera saņemšanas laiks − izsūtīšanas laiks
    const st = aktivas.get(speleId);
    if (st?.faze === 'gatavojas') throw new SpelesKluda('Jautājums vēl nav sācies.');
    if (!st || st.faze !== 'jautajums') throw new SpelesKluda('Laiks atbildei ir beidzies.');
    if (Number(dati?.nr) !== st.idx + 1) throw new SpelesKluda('Šis jautājums vairs nav aktīvs.');
    const izvele = Number(dati?.izvele);
    if (!Number.isInteger(izvele) || izvele < 0 || izvele > 3) throw new SpelesKluda('Izvēlies vienu no 4 atbildēm.');
    if (st.atbildes.has(dalibnieksId)) throw new SpelesKluda('Tu jau atbildēji uz šo jautājumu.');

    const j = st.jautajumi[st.idx];
    const reakcijaMs = Math.min(sanemtsMs - st.izsutitsMs, st.taimerisMs);
    const pareiza = izvele === j.pareizaIdx;
    const punkti = aprekinatPunktus({ pareiza, reakcijaMs, taimerisMs: st.taimerisMs });
    const ieraksts = { izvele, reakcijaMs, pareiza, punkti };
    st.atbildes.set(dalibnieksId, ieraksts); // uzreiz, lai otrs ātrs klikšķis tiktu noraidīts

    // Saglabāšana ir atsevišķs Promise, ko gaida arī paraditPareizo: pareizā atbilde netiek izsūtīta,
    // kamēr kāda pieņemtā atbilde vēl nav datubāzē (vai nav izņemta pēc kļūdas).
    const saglabasana = (async () => {
      try {
        const { rowCount } = await pool.query(
          `INSERT INTO atbildes_speletaju (karta_id, dalibnieks_id, jautajums_id, atbilde_id, reakcija_ms, pareiza, punkti)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (karta_id, dalibnieks_id, jautajums_id) DO NOTHING`,
          [st.kartaId, dalibnieksId, j.id, j.atbildes[izvele].id, reakcijaMs, pareiza, punkti],
        );
        if (!rowCount) throw new SpelesKluda('Tu jau atbildēji uz šo jautājumu.');
        st.saglabatas.add(dalibnieksId);
      } catch (err) {
        if (!(err instanceof SpelesKluda) && st.atbildes.get(dalibnieksId) === ieraksts) st.atbildes.delete(dalibnieksId);
        throw err;
      }
    })();
    const saglabajas = st.saglabajas; // šī jautājuma kopa
    saglabajas.add(saglabasana);
    try {
      await saglabasana;
    } finally {
      saglabajas.delete(saglabasana);
    }
    if (st.faze === 'jautajums') {
      parbauditVisusAtbildejusus(speleId);
      io.to(istaba(speleId)).emit('atbilzu_skaits', await atbilzuSkaits(st));
    }
    // Apstiprinājumā NAV pareizības un punktu: tos dalībnieks uzzina tikai pēc taimera
    return { ok: true, izvele };
  }

  // ---------- Atgriešanās: ko nosūtīt tikko pievienotam savienojumam ----------
  async function pasreizejais(speleId, dalibnieksId = null) {
    const st = aktivas.get(speleId);
    if (st && st.faze === 'gatavojas') return [['gatavojies', gatavojiesZina(st)]];
    if (st && st.idx >= 0 && st.idx < st.jautajumi.length && st.faze !== 'gaida') {
      const notikumi = [['jautajums', publiskaisJautajums(st, dalibnieksId)]];
      if (st.faze === 'pareiza' && st.pedejaPareiza) notikumi.push(['pareiza_atbilde', st.pedejaPareiza]);
      notikumi.push(['atbilzu_skaits', await atbilzuSkaits(st)]);
      return notikumi;
    }
    if (st) return [];
    const { rows: [info] } = await pool.query(
      `SELECT s.statuss,
              (SELECT k.statuss FROM kartas k WHERE k.spele_id = s.id ORDER BY k.nr DESC LIMIT 1) AS pedejas_kartas_statuss
         FROM speles s WHERE s.id = $1`,
      [speleId],
    );
    if (!info) return [];
    // Spēle beigusies → gala rezultāti; pēc kārtas (kamēr nav atvērta nākamā balsošana) → kārtas rezultāti
    if (info.statuss === 'beigusies') return [['statistika', await statistikasZina(speleId)]];
    if (info.pedejas_kartas_statuss === 'pabeigta' && !balsosana.has(speleId)) {
      return [['statistika', await statistikasZina(speleId)]];
    }
    return [];
  }

  function apturetVisas() {
    for (const st of aktivas.values()) {
      clearTimeout(st.taimeris);
      clearTimeout(st.atrsTaimeris);
    }
    aktivas.clear();
  }

  return {
    sakt,
    atbildet,
    nakamaKarta,
    beigt,
    pasreizejais,
    irAktiva,
    balsosanaAtverta,
    apturetVisas,
    parbauditVisusAtbildejusus,
  };
}
