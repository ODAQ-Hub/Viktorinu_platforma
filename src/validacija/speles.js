// Spēles izveides un pievienošanās datu pārbaude. Visi paziņojumi latviski.
import { z } from 'zod';

export const MAX_DALIBNIEKU = 15;
export const TEMU_SKAITS = 4;

const vesels = (min, max, zinojums) =>
  z.coerce
    .number({ message: zinojums })
    .int({ message: zinojums })
    .min(min, { message: zinojums })
    .max(max, { message: zinojums });

export const speleShema = z.object({
  temas: z
    .array(vesels(1, 2_147_483_647, 'Izvēlies tēmas no saraksta.'), { message: `Izvēlies tieši ${TEMU_SKAITS} tēmas.` })
    .length(TEMU_SKAITS, { message: `Izvēlies tieši ${TEMU_SKAITS} tēmas.` })
    .refine((t) => new Set(t).size === t.length, { message: 'Tēmām jābūt dažādām.' }),
  taimeris_s: vesels(10, 20, 'Taimerim jābūt no 10 līdz 20 sekundēm.'),
  jautajumu_skaits: vesels(10, 12, 'Jautājumu skaitam kārtā jābūt no 10 līdz 12.'),
  deriguma_stundas: vesels(1, 24, 'Koda derīgumam jābūt no 1 līdz 24 stundām.'),
});

// Formā tēmas ir izvēles rūtiņas ar vienu nosaukumu: viena → virkne, vairākas → masīvs
export function speleNoFormas(body) {
  const temas = body.temas === undefined ? [] : [].concat(body.temas);
  return { ...body, temas };
}

export const derigumsShema = z.object({
  deriguma_stundas: vesels(1, 24, 'Koda derīgumam jābūt no 1 līdz 24 stundām.'),
});

export const kodsShema = z
  .string({ message: 'Ievadi 6 ciparu spēles kodu.' })
  .trim()
  .regex(/^\d{6}$/, { message: 'Spēles kodam jābūt tieši 6 cipariem.' });

export const vardsShema = z
  .string({ message: 'Ievadi savu vārdu vai segvārdu.' })
  .trim()
  .min(3, { message: 'Vārdam jābūt vismaz 3 rakstzīmes garam.' })
  .max(20, { message: 'Vārds nedrīkst būt garāks par 20 rakstzīmēm.' })
  // Bez neredzamām vadības rakstzīmēm, kas sabojātu sarakstu citiem
  .regex(/^[^\p{C}]+$/u, { message: 'Vārdā ir neatļautas rakstzīmes.' });

export const pievienosanasShema = z.object({ kods: kodsShema, vards: vardsShema });
