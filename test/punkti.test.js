import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aprekinatNominacijas, aprekinatPunktus, kopejaisLaiks, izveletiesTemu, sakartotReitingu, sajaukt } from '../src/spele/punkti.js';

test('punkti: P = round(500 + 500 * (1 - t/T)) pareizai atbildei', () => {
  const T = 15000;
  assert.equal(aprekinatPunktus({ pareiza: true, reakcijaMs: 0, taimerisMs: T }), 1000);
  assert.equal(aprekinatPunktus({ pareiza: true, reakcijaMs: 7500, taimerisMs: T }), 750);
  assert.equal(aprekinatPunktus({ pareiza: true, reakcijaMs: 15000, taimerisMs: T }), 500);
  assert.equal(aprekinatPunktus({ pareiza: true, reakcijaMs: 1234, taimerisMs: 10000 }), 938); // 938,3
});

test('punkti: nepareiza atbilde 0, laiks ārpus robežām tiek ierobežots', () => {
  assert.equal(aprekinatPunktus({ pareiza: false, reakcijaMs: 100, taimerisMs: 15000 }), 0);
  assert.equal(aprekinatPunktus({ pareiza: true, reakcijaMs: 99999, taimerisMs: 15000 }), 500);
  assert.equal(aprekinatPunktus({ pareiza: true, reakcijaMs: -5, taimerisMs: 15000 }), 1000);
});

test('tēmas izvēle: viena ar visvairāk balsīm', () => {
  const temas = [
    { id: 1, balsis: 2, speleta: false },
    { id: 2, balsis: 5, speleta: false },
    { id: 3, balsis: 9, speleta: true }, // jau nospēlēta, neskaitās
  ];
  assert.deepEqual(izveletiesTemu(temas), { temaId: 2 });
});

test('tēmas izvēle: neizšķirtu izšķir vadītājs (tikai starp vadošajām)', () => {
  const temas = [
    { id: 1, balsis: 3, speleta: false },
    { id: 2, balsis: 3, speleta: false },
    { id: 4, balsis: 1, speleta: false },
  ];
  assert.deepEqual(izveletiesTemu(temas), { neizskirts: [1, 2] });
  assert.deepEqual(izveletiesTemu(temas, 2), { temaId: 2 });
  assert.deepEqual(izveletiesTemu(temas, 4), { neizskirts: [1, 2] }); // 4 nav starp vadošajām
  assert.deepEqual(izveletiesTemu(temas.map((t) => ({ ...t, balsis: 0 }))), { neizskirts: [1, 2, 4] });
  assert.ok(izveletiesTemu([{ id: 1, balsis: 0, speleta: true }]).kluda);
});

test('reitings: punkti, tad mazāks kopējais laiks', () => {
  const r = sakartotReitingu([
    { id: 1, vards: 'Pūce', punkti: 1500, kopejaisLaiksMs: 9000 },
    { id: 2, vards: 'Lācis', punkti: 1800, kopejaisLaiksMs: 20000 },
    { id: 3, vards: 'Ezītis', punkti: 1500, kopejaisLaiksMs: 4000 },
  ]);
  assert.deepEqual(r.map((x) => [x.vards, x.vieta]), [['Lācis', 1], ['Ezītis', 2], ['Pūce', 3]]);
});

test('sajaukšana saglabā visus elementus un nemaina oriģinālu', () => {
  const sakotnejs = [1, 2, 3, 4];
  const rezultats = sajaukt(sakotnejs, (n) => n - 1);
  assert.deepEqual([...rezultats].sort(), [1, 2, 3, 4]);
  assert.deepEqual(sakotnejs, [1, 2, 3, 4]);
});

const rinda = (id, vards, punkti, pareizas, atbildetas, laiks) => ({ id, vards, punkti, pareizas, atbildetas, atbilzuLaiksMs: laiks, kopejaisLaiksMs: laiks });

test('nominācijas: SUPERMENS, Ātrākais (≥ puse atbildēta), Gudrākais', () => {
  const reitings = sakartotReitingu([
    rinda(1, 'Lācis', 4200, 5, 10, 60000), // vid. 6000 ms
    rinda(2, 'Zibens', 3000, 4, 5, 5000), // vid. 1000 ms, atbildējis tieši pusi → kvalificējas
    rinda(3, 'Pūce', 3900, 6, 10, 80000), // visvairāk pareizo
    rinda(4, 'Ezītis', 900, 1, 4, 800), // vid. 200 ms, bet atbildējis < pusei → nekvalificējas
  ]);
  const n = aprekinatNominacijas(reitings, 10);
  assert.deepEqual(n.supermens.map((x) => x.vards), ['Lācis']);
  assert.deepEqual(n.atrakais.map((x) => [x.vards, x.videjaisLaiksMs]), [['Zibens', 1000]]);
  assert.deepEqual(n.gudrakais.map((x) => [x.vards, x.pareizas]), [['Pūce', 6]]);
});

test('nominācijas: Gudrākais dalīts, tukšas, ja neviens neatbilst', () => {
  const reitings = sakartotReitingu([rinda(1, 'Pūce', 1500, 3, 10, 50000), rinda(2, 'Lācis', 1200, 3, 10, 70000)]);
  assert.deepEqual(aprekinatNominacijas(reitings, 10).gudrakais.map((x) => x.vards).sort(), ['Lācis', 'Pūce']);

  const tuksi = sakartotReitingu([rinda(1, 'Pūce', 0, 0, 0, 0), rinda(2, 'Lācis', 0, 0, 2, 3000)]);
  assert.deepEqual(aprekinatNominacijas(tuksi, 10), { supermens: [], atrakais: [], gudrakais: [] });
});

test('reitinga laiks: neatbildēts jautājums = viss taimeris, tāpēc neatbildēšana nedod priekšroku', () => {
  const T = 10000;
  const neatbildeja = { atbilzuLaiksMs: 0, atbildetas: 0 };
  const kludijas = { atbilzuLaiksMs: 30000, atbildetas: 10 }; // 10 nepareizas atbildes pa 3 s
  assert.equal(kopejaisLaiks(neatbildeja, 10, T), 100000);
  assert.equal(kopejaisLaiks(kludijas, 10, T), 30000);
  const r = sakartotReitingu([
    { id: 1, vards: 'Klusā', punkti: 0, kopejaisLaiksMs: kopejaisLaiks(neatbildeja, 10, T) },
    { id: 2, vards: 'Mēģinātāja', punkti: 0, kopejaisLaiksMs: kopejaisLaiks(kludijas, 10, T) },
  ]);
  assert.deepEqual(r.map((x) => x.vards), ['Mēģinātāja', 'Klusā']);
});
