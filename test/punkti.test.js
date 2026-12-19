import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aprekinatPunktus, izveletiesTemu, sakartotReitingu, sajaukt } from '../src/spele/punkti.js';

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
