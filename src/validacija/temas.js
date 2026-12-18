// Tēmu un jautājumu datu pārbaude ar zod. Visi paziņojumi latviski.
import { z } from 'zod';

export const JAUTAJUMA_VEIDI = ['teksts', 'teksts_attels', 'foto'];

export const temaShema = z.object({
  nosaukums: z
    .string({ message: 'Ievadi tēmas nosaukumu.' })
    .trim()
    .min(2, { message: 'Tēmas nosaukumam jābūt vismaz 2 rakstzīmes garam.' })
    .max(100, { message: 'Tēmas nosaukums nedrīkst būt garāks par 100 rakstzīmēm.' }),
  apraksts: z
    .string()
    .trim()
    .max(500, { message: 'Apraksts nedrīkst būt garāks par 500 rakstzīmēm.' })
    .default(''),
});

const atbildeShema = z
  .string({ message: 'Aizpildi visas 4 atbildes.' })
  .trim()
  .min(1, { message: 'Atbilde nedrīkst būt tukša.' })
  .max(200, { message: 'Atbilde nedrīkst būt garāka par 200 rakstzīmēm.' });

export const jautajumsShema = z
  .object({
    teksts: z
      .string({ message: 'Ievadi jautājuma tekstu.' })
      .trim()
      .min(5, { message: 'Jautājumam jābūt vismaz 5 rakstzīmes garam.' })
      .max(500, { message: 'Jautājums nedrīkst būt garāks par 500 rakstzīmēm.' }),
    veids: z.enum(JAUTAJUMA_VEIDI, { message: 'Izvēlies jautājuma veidu.' }).default('teksts'),
    attela_url: z
      .string()
      .trim()
      .max(500, { message: 'Attēla adrese nedrīkst būt garāka par 500 rakstzīmēm.' })
      .optional()
      .transform((v) => v || null),
    gruti: z.coerce
      .number({ message: 'Izvēlies grūtību.' })
      .int({ message: 'Grūtībai jābūt 1, 2 vai 3.' })
      .min(1, { message: 'Grūtībai jābūt 1, 2 vai 3.' })
      .max(3, { message: 'Grūtībai jābūt 1, 2 vai 3.' }),
    atbildes: z
      .array(atbildeShema, { message: 'Jautājumam jābūt tieši 4 atbildēm.' })
      .length(4, { message: 'Jautājumam jābūt tieši 4 atbildēm.' }),
    pareizas_indekss: z
      .number({ message: 'Atzīmē tieši vienu pareizo atbildi.' })
      .int({ message: 'Atzīmē tieši vienu pareizo atbildi.' })
      .min(0, { message: 'Atzīmē tieši vienu pareizo atbildi.' })
      .max(3, { message: 'Atzīmē tieši vienu pareizo atbildi.' }),
  })
  // `when: () => true`: zod 4 citādi izlaiž šīs pārbaudes, ja kāds cits lauks ir nederīgs,
  // un lietotājs kļūdas ieraudzītu tikai otrajā mēģinājumā. Tāpēc dati šeit var būt
  // arī nepārbaudīti, un kods pārbauda tipus pats.
  .superRefine((j, ctx) => {
    const url = typeof j.attela_url === 'string' ? j.attela_url.trim() : '';
    if (JAUTAJUMA_VEIDI.includes(j.veids) && j.veids !== 'teksts') {
      if (!url) {
        ctx.addIssue({ code: 'custom', path: ['attela_url'], message: 'Šim jautājuma veidam vajag attēla adresi.' });
      } else if (!irDrosaAttelaAdrese(url)) {
        ctx.addIssue({ code: 'custom', path: ['attela_url'], message: 'Attēla adresei jāsākas ar https://.' });
      }
    }
    if (!Array.isArray(j.atbildes)) return;
    const redzetas = new Set();
    j.atbildes.forEach((a, i) => {
      if (typeof a !== 'string') return;
      const atslega = a.trim().toLocaleLowerCase('lv');
      if (!atslega) return;
      if (redzetas.has(atslega)) {
        ctx.addIssue({ code: 'custom', path: ['atbildes', i], message: 'Atbildes nedrīkst atkārtoties.' });
      }
      redzetas.add(atslega);
    });
  }, { when: () => true })
  // Teksta jautājumam attēla adresi nesaglabājam
  .transform((j) => (j.veids === 'teksts' ? { ...j, attela_url: null } : j));

function irDrosaAttelaAdrese(adrese) {
  try {
    return new URL(adrese).protocol === 'https:';
  } catch {
    return false;
  }
}

// Formas laukus (atbilde1..atbilde4, pareiza=0..3) pārveido shēmas formā.
// Ja pareizā atbilde nav atzīmēta vai ir vairākas, rezultāts būs nederīgs.
// `prefikss` ļauj vienā formā sūtīt vairākus jautājumus (piem., j0_teksts, j1_teksts).
export function jautajumsNoFormas(body, prefikss = '') {
  const l = (nosaukums) => body[prefikss + nosaukums];
  const pareiza = l('pareiza');
  return {
    teksts: l('teksts'),
    veids: l('veids'),
    attela_url: l('attela_url'),
    gruti: l('gruti'),
    atbildes: [l('atbilde1'), l('atbilde2'), l('atbilde3'), l('atbilde4')],
    pareizas_indekss: typeof pareiza === 'string' && /^[0-3]$/.test(pareiza) ? Number(pareiza) : undefined,
  };
}

export const miPieprasijumsShema = z.object({
  skaits: z.coerce
    .number({ message: 'Izvēlies jautājumu skaitu.' })
    .int({ message: 'Jautājumu skaitam jābūt no 1 līdz 10.' })
    .min(1, { message: 'Jautājumu skaitam jābūt no 1 līdz 10.' })
    .max(10, { message: 'Jautājumu skaitam jābūt no 1 līdz 10.' }),
  gruti: z.coerce
    .number({ message: 'Izvēlies grūtību.' })
    .int({ message: 'Grūtībai jābūt 1, 2 vai 3.' })
    .min(1, { message: 'Grūtībai jābūt 1, 2 vai 3.' })
    .max(3, { message: 'Grūtībai jābūt 1, 2 vai 3.' }),
  noradijumi: z
    .string()
    .trim()
    .max(300, { message: 'Norādes nedrīkst būt garākas par 300 rakstzīmēm.' })
    .default(''),
});

// zod kļūdas → { lauks: 'pirmais paziņojums' }, piem. { teksts: '...', 'atbildes.2': '...' }
export function kludasPecLauka(zodKluda) {
  const kludas = {};
  for (const issue of zodKluda.issues) {
    const lauks = issue.path.join('.') || '_';
    if (!kludas[lauks]) kludas[lauks] = issue.message;
  }
  return kludas;
}
