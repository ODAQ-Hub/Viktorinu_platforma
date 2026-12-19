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
// rindas: [{ id, vards, punkti, pareizas, kopejaisLaiksMs }]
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
