import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  jautajumsNoFormas,
  jautajumsShema,
  kludasPecLauka,
  temaShema,
} from '../src/validacija/temas.js';

const derigaForma = {
  teksts: 'Kura planēta atrodas vistuvāk Saulei?',
  atbilde1: 'Merkurs',
  atbilde2: 'Venēra',
  atbilde3: 'Marss',
  atbilde4: 'Zeme',
  pareiza: '0',
  gruti: '1',
  veids: 'teksts',
};

function kludas(forma) {
  const r = jautajumsShema.safeParse(jautajumsNoFormas(forma));
  return r.success ? {} : kludasPecLauka(r.error);
}

test('derīgs jautājums tiek pieņemts', () => {
  const r = jautajumsShema.safeParse(jautajumsNoFormas(derigaForma));
  assert.equal(r.success, true);
  assert.equal(r.data.pareizas_indekss, 0);
  assert.equal(r.data.gruti, 1);
  assert.equal(r.data.attela_url, null);
});

test('bez pareizās atbildes vai ar vairākām pareizajām: noraida', () => {
  assert.match(kludas({ ...derigaForma, pareiza: undefined }).pareizas_indekss, /vienu pareizo/);
  assert.match(kludas({ ...derigaForma, pareiza: ['0', '1'] }).pareizas_indekss, /vienu pareizo/);
  assert.match(kludas({ ...derigaForma, pareiza: '4' }).pareizas_indekss, /vienu pareizo/);
});

test('nav tieši 4 atbilžu: noraida', () => {
  assert.ok(kludas({ ...derigaForma, atbilde4: undefined })['atbildes.3']);
  assert.match(kludas({ ...derigaForma, atbilde2: '   ' })['atbildes.1'], /tukša/);
  const r = jautajumsShema.safeParse({ ...jautajumsNoFormas(derigaForma), atbildes: ['a', 'b', 'c'] });
  assert.match(kludasPecLauka(r.error).atbildes, /tieši 4/);
});

test('atkārtotas atbildes (arī ar citiem burtu lielumiem): noraida', () => {
  assert.match(kludas({ ...derigaForma, atbilde4: 'MERKURS' })['atbildes.3'], /atkārtoties/);
});

test('visas kļūdas parādās uzreiz, ne tikai pirmā grupa', () => {
  const k = kludas({ ...derigaForma, teksts: 'Kas', atbilde2: '', atbilde4: 'merkurs', veids: 'foto' });
  assert.ok(k.teksts);
  assert.ok(k['atbildes.1']);
  assert.ok(k['atbildes.3']);
  assert.ok(k.attela_url);
});

test('attēla jautājumam vajag https adresi', () => {
  assert.match(kludas({ ...derigaForma, veids: 'foto' }).attela_url, /vajag attēla adresi/);
  assert.match(kludas({ ...derigaForma, veids: 'foto', attela_url: 'javascript:alert(1)' }).attela_url, /https/);
  assert.match(kludas({ ...derigaForma, veids: 'foto', attela_url: 'http://x.lv/a.png' }).attela_url, /https/);
  assert.deepEqual(kludas({ ...derigaForma, veids: 'foto', attela_url: 'https://x.lv/a.png' }), {});
});

test('teksta jautājumam attēla adresi nesaglabā', () => {
  const r = jautajumsShema.safeParse(jautajumsNoFormas({ ...derigaForma, attela_url: 'https://x.lv/a.png' }));
  assert.equal(r.data.attela_url, null);
});

test('grūtība ārpus 1–3: noraida', () => {
  assert.match(kludas({ ...derigaForma, gruti: '7' }).gruti, /1, 2 vai 3/);
  assert.match(kludas({ ...derigaForma, gruti: '0' }).gruti, /1, 2 vai 3/);
});

test('tēmas nosaukums 2–100 rakstzīmes, apraksts līdz 500', () => {
  assert.equal(temaShema.safeParse({ nosaukums: '  Zinātne  ' }).data.nosaukums, 'Zinātne');
  assert.equal(temaShema.safeParse({ nosaukums: 'X' }).success, false);
  assert.equal(temaShema.safeParse({ nosaukums: 'x'.repeat(101) }).success, false);
  assert.equal(temaShema.safeParse({ nosaukums: 'Tēma', apraksts: 'a'.repeat(501) }).success, false);
  assert.equal(temaShema.safeParse({}).success, false);
});

test('spēles taimeris: 5 un 20 s pieņem, 4 un 21 s noraida', async () => {
  const { speleShema } = await import('../src/validacija/speles.js');
  const spele = (taimeris_s) =>
    speleShema.safeParse({ temas: [1, 2, 3, 4], taimeris_s, jautajumu_skaits: '10', deriguma_stundas: '3' });
  assert.equal(spele('5').success, true);
  assert.equal(spele('20').success, true);
  for (const t of ['4', '21']) {
    const r = spele(t);
    assert.equal(r.success, false);
    assert.equal(kludasPecLauka(r.error).taimeris_s, 'Taimerim jābūt no 5 līdz 20 sekundēm.');
  }
});
