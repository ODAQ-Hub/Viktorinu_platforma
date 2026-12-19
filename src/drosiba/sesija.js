// Vadītāja sesija: parakstīta httpOnly sīkdatne bez servera puses glabātuves.
// Sīkdatnes vērtība: "<derīguma beigas ms>.<HMAC-SHA256 paraksts>".
// Paraksta atslēga ir SESIJAS_ATSLEGA. Ja to nomaina, visas esošās sesijas kļūst nederīgas.
import crypto from 'node:crypto';

export const SIKDATNES_NOSAUKUMS = 'vaditajs';
export const SESIJAS_ILGUMS_MS = 12 * 60 * 60 * 1000; // 12 h: pietiek vienam spēles vakaram

const MIN_ATSLEGAS_GARUMS = 32;

function atslega() {
  const a = process.env.SESIJAS_ATSLEGA ?? '';
  return a.length >= MIN_ATSLEGAS_GARUMS ? a : null;
}

// Pieteikšanās ir iespējama tikai tad, ja abi noslēpumi ir iestatīti
export function irKonfigureta() {
  return Boolean(atslega() && process.env.VADITAJA_PAROLE);
}

function parakstit(vertiba, a) {
  return crypto.createHmac('sha256', a).update(vertiba).digest('base64url');
}

function vienadi(a, b) {
  // Salīdzina vienāda garuma jaucējvērtības, lai laiks neatklātu, cik rakstzīmes sakrīt
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

export function parbauditParoli(ievaditaParole) {
  const pareiza = process.env.VADITAJA_PAROLE;
  if (!pareiza || typeof ievaditaParole !== 'string') return false;
  return vienadi(ievaditaParole, pareiza);
}

export function izveidotSesiju(tagad = Date.now()) {
  const a = atslega();
  if (!a) throw new Error('SESIJAS_ATSLEGA nav iestatīta vai ir īsāka par 32 rakstzīmēm.');
  const beigas = String(tagad + SESIJAS_ILGUMS_MS);
  return `${beigas}.${parakstit(beigas, a)}`;
}

export function irDerigaSesija(vertiba, tagad = Date.now()) {
  const a = atslega();
  if (!a || typeof vertiba !== 'string') return false;
  const [beigas, paraksts, ...lieki] = vertiba.split('.');
  if (!beigas || !paraksts || lieki.length) return false;
  if (!/^\d{1,16}$/.test(beigas)) return false;
  if (!vienadi(paraksts, parakstit(beigas, a))) return false;
  return Number(beigas) > tagad;
}

// Minimāls Cookie galvenes parsētājs (der arī Socket.IO handshake galvenēm)
export function nolasitSikdatni(cookieGalvene, nosaukums = SIKDATNES_NOSAUKUMS) {
  if (typeof cookieGalvene !== 'string') return null;
  for (const dala of cookieGalvene.split(';')) {
    const i = dala.indexOf('=');
    if (i === -1) continue;
    if (dala.slice(0, i).trim() === nosaukums) {
      try {
        return decodeURIComponent(dala.slice(i + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function irVaditajs(req) {
  return irDerigaSesija(nolasitSikdatni(req.headers.cookie));
}

// Pēc pieteikšanās drīkst novirzīt tikai uz šīs pašas vietnes lapu
export function drosaAtpakalAdrese(adrese) {
  if (typeof adrese !== 'string') return '/temas';
  if (!adrese.startsWith('/') || adrese.startsWith('//') || adrese.startsWith('/\\')) return '/temas';
  if (/[\r\n]/.test(adrese) || adrese.length > 300) return '/temas';
  return adrese;
}

// ---------- Dalībnieka atgriešanās žetons ----------
// Glabājas dalībnieka pārlūka localStorage. Ar to (nevis tikai ar vārdu) dalībnieks atgriežas
// spēlē pēc savienojuma pārrāvuma, tāpēc cits nevar uzdoties par viņu, zinot vārdu.
export function dalibniekaZetons(dalibnieksId) {
  const a = atslega();
  if (!a) throw new Error('SESIJAS_ATSLEGA nav iestatīta vai ir īsāka par 32 rakstzīmēm.');
  return parakstit(`dalibnieks:${dalibnieksId}`, a);
}

export function irDersZetons(dalibnieksId, zetons) {
  const a = atslega();
  if (!a || typeof zetons !== 'string' || !Number.isSafeInteger(dalibnieksId)) return false;
  return vienadi(zetons, parakstit(`dalibnieks:${dalibnieksId}`, a));
}

// ---------- Mēģinājumu limits nepareizām parolēm ----------
const MAX_MEGINAJUMI = 5;
const LOGS_MS = 15 * 60 * 1000;
const neveiksmes = new Map(); // ip -> [laiki]

function svaigas(ip, tagad) {
  const saraksts = (neveiksmes.get(ip) ?? []).filter((t) => tagad - t < LOGS_MS);
  if (saraksts.length) neveiksmes.set(ip, saraksts);
  else neveiksmes.delete(ip);
  return saraksts;
}

export function irBloketa(ip, tagad = Date.now()) {
  const s = svaigas(ip, tagad);
  if (s.length < MAX_MEGINAJUMI) return 0;
  return Math.ceil((LOGS_MS - (tagad - s[0])) / 60000); // minūtes līdz atbloķēšanai
}

export function piefiksetNeveiksmi(ip, tagad = Date.now()) {
  neveiksmes.set(ip, [...svaigas(ip, tagad), tagad]);
}

export function notiritNeveiksmes(ip) {
  neveiksmes.delete(ip);
}
