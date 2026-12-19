// Tīras funkcijas punktu skaitīšanai, tēmas izvēlei un reitingam (bez datubāzes, viegli testēt).

// Pareiza atbilde: P = round(500 + 500 * (1 - t/T)). Nepareiza vai neiesniegta: 0.
export function aprekinatPunktus({ pareiza, reakcijaMs, taimerisMs }) {
  if (!pareiza) return 0;
  const t = Math.min(Math.max(reakcijaMs, 0), taimerisMs);
  return Math.round(500 + 500 * (1 - t / taimerisMs));
}

// Tēmas ar visvairāk balsīm. Ja tāda ir viena, to spēlē; ja vairākas, izšķir vadītājs.
// temas: [{ id, balsis, speleta }]
export function izveletiesTemu(temas, vaditajaIzvele = null) {
  const pieejamas = temas.filter((t) => !t.speleta);
  if (!pieejamas.length) return { kluda: 'Visas tēmas jau ir nospēlētas.' };
  const maks = Math.max(...pieejamas.map((t) => t.balsis));
  const vadosas = pieejamas.filter((t) => t.balsis === maks).map((t) => t.id);
  if (vadosas.length === 1) return { temaId: vadosas[0] };
  if (vaditajaIzvele !== null && vadosas.includes(vaditajaIzvele)) return { temaId: vaditajaIzvele };
  return { neizskirts: vadosas };
}

// Reitings: punktu summa; neizšķirts → mazāks kopējais reakcijas laiks.
// rindas: [{ id, vards, punkti, pareizas, kopejaisLaiksMs }]. Kopējā laikā neatbildēts jautājums
// skaitās kā viss taimeris (sk. kopejaisLaiks), citādi neatbildēšana dotu priekšroku.
export function sakartotReitingu(rindas) {
  return [...rindas]
    .sort((a, b) => b.punkti - a.punkti || a.kopejaisLaiksMs - b.kopejaisLaiksMs || a.vards.localeCompare(b.vards, 'lv'))
    .map((r, i) => ({ ...r, vieta: i + 1 }));
}

// Fišera–Jeitsa sajaukšana ar kriptogrāfiski drošiem gadījumskaitļiem
export function sajaukt(masivs, randomInt) {
  const a = [...masivs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Nominācijas no sakārtota reitinga (rindas: { id, vards, punkti, pareizas, atbildetas, atbilzuLaiksMs }).
// - SUPERMENS: visvairāk punktu (reitinga 1. vieta; vienādiem punktiem izšķir mazāks kopējais laiks).
// - Ātrākais: mazākais vidējais reakcijas laiks neatkarīgi no pareizuma; jābūt atbildētai
//   vismaz pusei jautājumu. Vienāds vidējais laiks (ms) → dalīts tituls.
// - Gudrākais: visvairāk pareizu atbilžu, ātrums neskaitās; neizšķirts → dalīts tituls.
// Ja neviens neatbilst (piem., visiem 0 punktu), nominācija paliek tukša.
// Ātrākajam: vidējais laiks tikai no iesniegtajām atbildēm (atbilzuLaiksMs = to summa)
export function videjaisLaiks(r) {
  return r.atbildetas > 0 ? Math.round(r.atbilzuLaiksMs / r.atbildetas) : null;
}

// Reitinga neizšķirtam: iesniegto atbilžu laiks + katrs neatbildētais jautājums = T
export function kopejaisLaiks({ atbilzuLaiksMs, atbildetas }, jautajumi, taimerisMs) {
  return atbilzuLaiksMs + Math.max(0, jautajumi - atbildetas) * taimerisMs;
}

export function aprekinatNominacijas(reitings, jautajumuSkaits) {
  const isi = (r) => ({ id: r.id, vards: r.vards });

  const supermens = reitings[0] && reitings[0].punkti > 0 ? [{ ...isi(reitings[0]), punkti: reitings[0].punkti }] : [];

  const kvalificeti = reitings.filter((r) => r.atbildetas > 0 && r.atbildetas * 2 >= jautajumuSkaits);
  const minLaiks = Math.min(...kvalificeti.map(videjaisLaiks));
  const atrakais = kvalificeti
    .filter((r) => videjaisLaiks(r) === minLaiks)
    .map((r) => ({ ...isi(r), videjaisLaiksMs: minLaiks }));

  const maxPareizas = Math.max(0, ...reitings.map((r) => r.pareizas));
  const gudrakais = maxPareizas > 0
    ? reitings.filter((r) => r.pareizas === maxPareizas).map((r) => ({ ...isi(r), pareizas: maxPareizas }))
    : [];

  return { supermens, atrakais, gudrakais };
}
