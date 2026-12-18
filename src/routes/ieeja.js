// Vadītāja pieteikšanās un iziešana, kā arī starpprogrammatūra, kas aizsargā /vaditajs lapas.
import { Router } from 'express';
import {
  SESIJAS_ILGUMS_MS,
  SIKDATNES_NOSAUKUMS,
  drosaAtpakalAdrese,
  irBloketa,
  irKonfigureta,
  irVaditajs,
  izveidotSesiju,
  notiritNeveiksmes,
  parbauditParoli,
  piefiksetNeveiksmi,
} from '../drosiba/sesija.js';

export const ieejaRouter = Router();

const IEEJAS_ADRESE = '/vaditajs/ieiet';

function sikdatnesIestatijumi(req) {
  return {
    httpOnly: true,
    sameSite: 'strict',
    secure: req.secure, // Render: https (trust proxy), lokāli: http
    path: '/',
  };
}

// Visām lapām: vai pieprasījumu sūta vadītājs (skatos rāda labošanas pogas)
export function noteiktVaditaju(req, res, next) {
  req.irVaditajs = irVaditajs(req);
  res.locals.irVaditajs = req.irVaditajs;
  res.locals.pasreizejaAdrese = req.originalUrl;
  next();
}

// /vaditajs/* bez sesijas: GET → uz pieteikšanos, citi → 401
export function pieprasitVaditaju(req, res, next) {
  if (req.irVaditajs) return next();
  if (req.method === 'GET') {
    return res.redirect(303, `${IEEJAS_ADRESE}?atpakal=${encodeURIComponent(req.originalUrl)}`);
  }
  res.status(401).render('kluda', {
    virsraksts: 'Vajag pieteikties',
    zinojums: 'Šī darbība ir pieejama tikai vadītājam. Piesakies un mēģini vēlreiz.',
  });
}

function ieejasForma(res, { atpakal, kluda = null }, statuss = 200) {
  res.status(statuss).render('ieeja', {
    virsraksts: 'Vadītāja pieteikšanās',
    atpakal,
    kluda,
    konfigureta: irKonfigureta(),
  });
}

ieejaRouter.get(IEEJAS_ADRESE, (req, res) => {
  const atpakal = drosaAtpakalAdrese(req.query.atpakal);
  if (req.irVaditajs) return res.redirect(303, atpakal);
  ieejasForma(res, { atpakal });
});

ieejaRouter.post(IEEJAS_ADRESE, (req, res) => {
  const atpakal = drosaAtpakalAdrese(req.body.atpakal);
  if (!irKonfigureta()) {
    return ieejasForma(res, { atpakal, kluda: 'Vadītāja pieteikšanās nav ieslēgta: serverim nav iestatīta parole vai sesijas atslēga.' }, 503);
  }
  const minutes = irBloketa(req.ip);
  if (minutes > 0) {
    return ieejasForma(res, { atpakal, kluda: `Pārāk daudz nepareizu mēģinājumu. Mēģini vēlreiz pēc ${minutes} min.` }, 429);
  }
  if (!parbauditParoli(req.body.parole)) {
    piefiksetNeveiksmi(req.ip);
    return ieejasForma(res, { atpakal, kluda: 'Nepareiza parole.' }, 401);
  }
  notiritNeveiksmes(req.ip);
  res.cookie(SIKDATNES_NOSAUKUMS, izveidotSesiju(), { ...sikdatnesIestatijumi(req), maxAge: SESIJAS_ILGUMS_MS });
  res.redirect(303, atpakal);
});

ieejaRouter.post('/iziet', (req, res) => {
  res.clearCookie(SIKDATNES_NOSAUKUMS, sikdatnesIestatijumi(req));
  res.redirect(303, '/');
});
