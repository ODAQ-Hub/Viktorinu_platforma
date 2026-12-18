import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  SESIJAS_ILGUMS_MS,
  drosaAtpakalAdrese,
  irBloketa,
  irDerigaSesija,
  irKonfigureta,
  izveidotSesiju,
  nolasitSikdatni,
  notiritNeveiksmes,
  parbauditParoli,
  piefiksetNeveiksmi,
} from '../src/drosiba/sesija.js';

// Tikai testiem: izdomātas vērtības, nevis īstie noslēpumi
beforeEach(() => {
  process.env.SESIJAS_ATSLEGA = 'testa-atslega-'.padEnd(40, 'x');
  process.env.VADITAJA_PAROLE = 'testa-parole';
});

test('derīga sesija tiek pieņemta, beigusies vai viltota: nē', () => {
  const tagad = 1_000_000;
  const s = izveidotSesiju(tagad);
  assert.equal(irDerigaSesija(s, tagad + 1000), true);
  assert.equal(irDerigaSesija(s, tagad + SESIJAS_ILGUMS_MS + 1), false);

  const [beigas, paraksts] = s.split('.');
  assert.equal(irDerigaSesija(`${Number(beigas) + 999999}.${paraksts}`, tagad), false); // pagarināts termiņš
  assert.equal(irDerigaSesija(`${beigas}.${paraksts.slice(0, -1)}A`, tagad), false); // mainīts paraksts
  assert.equal(irDerigaSesija(`${beigas}.${paraksts}.x`, tagad), false);
  assert.equal(irDerigaSesija('', tagad), false);
  assert.equal(irDerigaSesija(undefined, tagad), false);
});

test('cita SESIJAS_ATSLEGA padara esošās sesijas nederīgas', () => {
  const s = izveidotSesiju();
  process.env.SESIJAS_ATSLEGA = 'cita-atslega-'.padEnd(40, 'y');
  assert.equal(irDerigaSesija(s), false);
});

test('bez noslēpumiem vai ar par īsu atslēgu pieteikšanās nav iespējama', () => {
  process.env.SESIJAS_ATSLEGA = 'iss';
  assert.equal(irKonfigureta(), false);
  assert.throws(() => izveidotSesiju());
  process.env.SESIJAS_ATSLEGA = 'testa-atslega-'.padEnd(40, 'x');
  delete process.env.VADITAJA_PAROLE;
  assert.equal(irKonfigureta(), false);
  assert.equal(parbauditParoli(''), false);
  assert.equal(parbauditParoli(undefined), false);
});

test('paroles pārbaude', () => {
  assert.equal(parbauditParoli('testa-parole'), true);
  assert.equal(parbauditParoli('testa-parolE'), false);
  assert.equal(parbauditParoli('testa-parole '), false);
  assert.equal(parbauditParoli(['testa-parole']), false);
});

test('sīkdatnes nolasīšana no Cookie galvenes', () => {
  assert.equal(nolasitSikdatni('a=1; vaditajs=123.abc; b=2'), '123.abc');
  assert.equal(nolasitSikdatni('a=1'), null);
  assert.equal(nolasitSikdatni(undefined), null);
  assert.equal(nolasitSikdatni('vaditajs=%E0%A4%A'), null);
});

test('pēc pieteikšanās novirza tikai uz savas vietnes lapu', () => {
  assert.equal(drosaAtpakalAdrese('/temas/3'), '/temas/3');
  assert.equal(drosaAtpakalAdrese('https://ļauna.lv'), '/temas');
  assert.equal(drosaAtpakalAdrese('//ļauna.lv'), '/temas');
  assert.equal(drosaAtpakalAdrese('/\\ļauna.lv'), '/temas');
  assert.equal(drosaAtpakalAdrese('/a\r\nSet-Cookie: x'), '/temas');
  assert.equal(drosaAtpakalAdrese(undefined), '/temas');
});

test('pēc 5 nepareizām parolēm IP tiek bloķēta uz 15 min', () => {
  const ip = '203.0.113.7';
  const t = 5_000_000;
  notiritNeveiksmes(ip);
  for (let i = 0; i < 4; i++) piefiksetNeveiksmi(ip, t + i);
  assert.equal(irBloketa(ip, t + 10), 0);
  piefiksetNeveiksmi(ip, t + 5);
  assert.equal(irBloketa(ip, t + 10), 15);
  assert.equal(irBloketa(ip, t + 15 * 60 * 1000 + 10), 0);
  assert.equal(irBloketa('198.51.100.1', t), 0);
});
