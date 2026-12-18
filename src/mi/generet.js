// Jautājumu melnrakstu ģenerēšana ar Claude API.
// Atslēga tiek nolasīta tikai serverī no ANTHROPIC_API_KEY un nekad nenonāk pārlūkā.
import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';

const MODELIS = 'claude-opus-5-5';
export const LIMITS_STUNDA = 20;
export const MAX_JAUTAJUMU = 10;

// Lietotājam saprotama kļūda (ziņojums ir latviski un drošs rādīšanai)
export class MiKluda extends Error {}

// ---------- Limits: 20 izsaukumi stundā (slīdošs logs, servera atmiņā) ----------
const izsaukumuLaiki = [];
const STUNDA_MS = 60 * 60 * 1000;

function parbauditLimitu(tagad = Date.now()) {
  while (izsaukumuLaiki.length && tagad - izsaukumuLaiki[0] >= STUNDA_MS) izsaukumuLaiki.shift();
  if (izsaukumuLaiki.length >= LIMITS_STUNDA) {
    const minutes = Math.ceil((STUNDA_MS - (tagad - izsaukumuLaiki[0])) / 60000);
    throw new MiKluda(
      `Sasniegts MI ģenerēšanas limits: ${LIMITS_STUNDA} reizes stundā. Mēģini vēlreiz pēc ${minutes} min.`,
    );
  }
  izsaukumuLaiki.push(tagad);
}

export function atlikusieIzsaukumi(tagad = Date.now()) {
  const pedejaStunda = izsaukumuLaiki.filter((t) => tagad - t < STUNDA_MS).length;
  return Math.max(0, LIMITS_STUNDA - pedejaStunda);
}

// ---------- Izvades shēma ----------
// API strukturētā izvade garantē JSON formu; zod pārbauda saturu vēlreiz (4 atbildes, garumi).
const JSON_SHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['jautajumi'],
  properties: {
    jautajumi: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['teksts', 'atbildes', 'pareizas_indekss', 'paskaidrojums'],
        properties: {
          teksts: { type: 'string' },
          atbildes: { type: 'array', items: { type: 'string' } },
          pareizas_indekss: { type: 'integer', enum: [0, 1, 2, 3] },
          paskaidrojums: { type: 'string' },
        },
      },
    },
  },
};

const miJautajumsShema = z.object({
  teksts: z.string().trim().min(5).max(500),
  atbildes: z.array(z.string().trim().min(1).max(200)).length(4),
  pareizas_indekss: z.number().int().min(0).max(3),
  paskaidrojums: z.string().trim().max(1000).default(''),
});

// ---------- Uzvedne ----------
const SISTEMAS_UZVEDNE = `Tu sagatavo jautājumus viktorīnai, ko spēlē līdz 15 cilvēkiem telefonos, katram jautājumam ir 10–20 sekundes.

Prasības katram jautājumam:
- Valoda: pareiza latviešu valoda ar visām garumzīmēm un mīkstinājuma zīmēm.
- Fakti: tikai vispārzināmi un pārbaudāmi fakti, par kuriem enciklopēdijas ir vienisprātis. Izvairies no viedokļiem, strīdīgiem rekordiem un datiem, kas bieži mainās (iedzīvotāju skaits, cenas, "pašreizējais" amatpersonu sastāvs).
- Atbildes: tieši 4 varianti, no kuriem tieši viens ir nepārprotami pareizs. Nepareizajām atbildēm jābūt ticamām, tā paša veida un līdzīga garuma kā pareizajai (ja pareizā ir gadskaitlis, arī pārējās ir gadskaitļi). Atbildes nedrīkst atkārtoties. Nelieto "visi minētie", "neviens no minētajiem" vai jokus.
- Garums: jautājums līdz 200 rakstzīmēm, katra atbilde līdz 80 rakstzīmēm, lai to var izlasīt telefonā dažās sekundēs.
- Pirms iekļauj jautājumu, pārbaudi katru nepareizo atbildi: ja kādu no tām arī var uzskatīt par pareizu (piemēram, Latvijai ir divi nacionālie koki), vai ja par faktu neesi pilnīgi pārliecināts, šo jautājumu neiekļauj un sagatavo citu.
- Jautā par to, kas ir tagad vai kas notika, nevis par lietām, kas vairs neeksistē, ja vien to jautājumā skaidri nepasaki (piemēram, "atradās", "applūdināts").
- Neatkārto esošos tēmas jautājumus un neuzdod to pašu jautājumu citiem vārdiem.
- paskaidrojums: viens īss teikums, kāpēc pareizā atbilde ir pareiza (to redzēs tikai vadītājs, pārbaudot melnrakstu).
- pareizas_indekss: pareizās atbildes numurs masīvā atbildes, skaitot no 0.`;

const GRUTIBAS_APRAKSTS = {
  1: 'viegli: to zina lielākā daļa pieaugušo',
  2: 'vidēji: vajag labas vispārējās zināšanas',
  3: 'grūti: to zina tēmas interesenti',
};

function lietotajaUzvedne({ tema, esosie, skaits, gruti, noradijumi }) {
  const esosieTeksts = esosie.length
    ? esosie.map((t) => `- ${t}`).join('\n')
    : '(tēmā vēl nav neviena jautājuma)';
  return `Tēma: ${tema.nosaukums}
Tēmas apraksts: ${tema.apraksts || '(nav)'}
Grūtība: ${GRUTIBAS_APRAKSTS[gruti]}
Cik jautājumus sagatavot: ${skaits}
${noradijumi ? `Vadītāja papildu norādes: ${noradijumi}\n` : ''}
Esošie tēmas jautājumi (tos neatkārtot):
${esosieTeksts}`;
}

// ---------- Klients ----------
let klients = null;
function iegutKlientu() {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new MiKluda('MI ģenerēšana nav ieslēgta: serverim nav iestatīts vides mainīgais ANTHROPIC_API_KEY.');
  }
  klients ??= new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY,
    timeout: 120_000,
    maxRetries: 1,
  });
  return klients;
}

function sajauktAtbildes(j) {
  // Modelis mēdz likt pareizo atbildi vienā un tajā pašā vietā, tāpēc secību sajaucam serverī
  const seciba = [0, 1, 2, 3];
  for (let i = seciba.length - 1; i > 0; i--) {
    const k = Math.floor(Math.random() * (i + 1));
    [seciba[i], seciba[k]] = [seciba[k], seciba[i]];
  }
  return {
    ...j,
    atbildes: seciba.map((s) => j.atbildes[s]),
    pareizas_indekss: seciba.indexOf(j.pareizas_indekss),
  };
}

/**
 * Ģenerē jautājumu melnrakstus. Neko nesaglabā datubāzē.
 * Atgriež { jautajumi: [...], izmesti: skaits }.
 */
export async function generetJautajumus({ tema, esosie, skaits, gruti, noradijumi }, testaKlients = null) {
  const client = testaKlients ?? iegutKlientu();
  parbauditLimitu();

  let atbilde;
  try {
    atbilde = await client.beta.messages.create({
      model: MODELIS,
      max_tokens: 16000,
      // Ja drošības filtrs kļūdaini noraida pieprasījumu, API to automātiski atkārto ar rezerves modeli
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: {
        effort: 'low',
        format: { type: 'json_schema', schema: JSON_SHEMA },
      },
      system: SISTEMAS_UZVEDNE,
      messages: [{ role: 'user', content: lietotajaUzvedne({ tema, esosie, skaits, gruti, noradijumi }) }],
    });
  } catch (err) {
    console.error('Claude API kļūda:', err?.status ?? '', err?.message);
    if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
      throw new MiKluda('MI pakalpojums noraidīja servera atslēgu. Pārbaudi ANTHROPIC_API_KEY.');
    }
    if (err instanceof Anthropic.RateLimitError) {
      throw new MiKluda('MI pakalpojums pašlaik saņem pārāk daudz pieprasījumu. Mēģini vēlreiz pēc minūtes.');
    }
    if (err instanceof Anthropic.APIConnectionError) {
      throw new MiKluda('Neizdevās sazināties ar MI pakalpojumu (savienojums vai noildze). Mēģini vēlreiz.');
    }
    if (err instanceof Anthropic.BadRequestError) {
      throw new MiKluda('MI pakalpojums noraidīja pieprasījumu. Mēģini mainīt norādes vai jautājumu skaitu.');
    }
    if (err instanceof Anthropic.APIError) {
      throw new MiKluda('MI pakalpojumā radās kļūda. Mēģini vēlreiz pēc brīža.');
    }
    throw err;
  }

  // Pirms satura lasīšanas pārbaudām, kāpēc modelis apstājās
  if (atbilde.stop_reason === 'refusal') {
    throw new MiKluda('MI atteicās sagatavot jautājumus šai tēmai. Pamēģini pārformulēt tēmu vai norādes.');
  }
  if (atbilde.stop_reason === 'max_tokens') {
    throw new MiKluda('MI atbilde bija par garu un tika nogriezta. Pamēģini prasīt mazāk jautājumu.');
  }
  if (atbilde.stop_reason !== 'end_turn') {
    throw new MiKluda('MI atbilde nebija pabeigta. Mēģini vēlreiz.');
  }

  const teksts = atbilde.content.find((b) => b.type === 'text')?.text;
  let dati;
  try {
    dati = JSON.parse(teksts ?? '');
  } catch {
    throw new MiKluda('MI atbildi neizdevās nolasīt. Mēģini vēlreiz.');
  }

  const saraksts = Array.isArray(dati?.jautajumi) ? dati.jautajumi : [];
  const derigie = [];
  for (const j of saraksts.slice(0, MAX_JAUTAJUMU)) {
    const r = miJautajumsShema.safeParse(j);
    if (r.success) derigie.push(sajauktAtbildes({ ...r.data, gruti }));
  }
  if (derigie.length === 0) {
    throw new MiKluda('MI nesagatavoja nevienu derīgu jautājumu. Mēģini vēlreiz.');
  }
  return { jautajumi: derigie, izmesti: saraksts.length - derigie.length };
}
