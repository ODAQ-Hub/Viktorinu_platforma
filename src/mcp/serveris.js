// MCP serveris (Streamable HTTP, bezstāvokļa režīms) uz /mcp tajā pašā Express lietotnē.
// 5 rīki, visi TIKAI LASA un izmanto DATABASE_URL_READONLY (datubāzes lietotājs tikai ar SELECT).
import { Router } from 'express';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import { irLasitajsKonfigurets, lasitajsPool } from '../db/lasitajsPool.js';
import { dalibniekaStatistika, grutakieJautajumi, temasJautajumi, temuSaraksts, viktorinasRezultati } from './riki.js';

const LASA = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

const temaShema = z
  .union([z.number().int().positive(), z.string().trim().min(1).max(100)])
  .describe('Tēmas id (skaitlis) vai nosaukums (piem., "Zinātne").');

function teksts(t) {
  return { content: [{ type: 'text', text: t }] };
}

// Kļūdas gadījumā rīks atgriež saprotamu latvisku paziņojumu (nevis iekšējo kļūdu)
function drosi(fn) {
  return async (args) => {
    try {
      return teksts(await fn(lasitajsPool(), args));
    } catch (err) {
      console.error('MCP rīks:', err.message);
      return { ...teksts('Neizdevās nolasīt datus no datubāzes. Mēģini vēlreiz pēc brīža.'), isError: true };
    }
  };
}

export function izveidotMcpServeri() {
  const serveris = new McpServer(
    { name: 'viktorinu-platforma', version: '1.0.0' },
    {
      instructions:
        'Latviešu viktorīnu platformas dati: tēmas ar jautājumiem un nospēlēto spēļu rezultāti. ' +
        'Visi rīki tikai lasa datus. Dati ir izdomāti; dalībnieku vārdi ir segvārdi.',
    },
  );

  serveris.registerTool(
    'temu_saraksts',
    {
      title: 'Tēmu saraksts',
      description:
        'Atgriež viktorīnas tēmas ar jautājumu skaitu un to, cik reizes tēma spēlēta. ' +
        'Lieto, kad jautā, kādas tēmas ir pieejamas, vai jāatrod tēma pēc vārda (meklē nosaukumā, aprakstā un jautājumu tekstos). ' +
        'Lieto arī, lai uzzinātu tēmas id citiem rīkiem.',
      inputSchema: {
        meklet: z.string().trim().max(100).optional().describe('Meklējamais teksts, piem., "upes". Ja nav, atgriež visas tēmas.'),
      },
      annotations: { title: 'Tēmu saraksts', ...LASA },
    },
    drosi(temuSaraksts),
  );

  serveris.registerTool(
    'temas_jautajumi',
    {
      title: 'Tēmas jautājumi',
      description:
        'Atgriež vienas tēmas visus jautājumus ar 4 atbilžu variantiem un atzīmētu pareizo atbildi, grūtību (1–3) un avotu (MI vai manuāli). ' +
        'Lieto, kad jāapskata, jāpārbauda vai jāuzlabo konkrētas tēmas jautājumi. ' +
        'Ja tēma ir iekļauta spēlē, kas vēl nav beigusies, pareizās atbildes netiek rādītas (lai tās nevarētu noskaidrot spēles laikā).',
      inputSchema: {
        tema: temaShema,
        gruti: z.number().int().min(1).max(3).optional().describe('Tikai jautājumi ar šo grūtību (1 viegls – 3 grūts).'),
      },
      annotations: { title: 'Tēmas jautājumi', ...LASA },
    },
    drosi(temasJautajumi),
  );

  serveris.registerTool(
    'viktorinas_rezultati',
    {
      title: 'Viktorīnas rezultāti',
      description:
        'Atgriež spēles rezultātus: katras kārtas tēmu, reitingu (punkti, pareizās atbildes, vidējais laiks) un nominācijas ' +
        '(SUPERMENS – visvairāk punktu, Ātrākais – mazākais vidējais laiks, Gudrākais – visvairāk pareizo), kā arī kopējo reitingu. ' +
        'Lieto, kad jautā, kurš uzvarēja vai kā gāja konkrētā spēlē. Spēli atrod pēc 6 ciparu koda vai datuma; ja nav neviena, rāda pēdējo spēli.',
      inputSchema: {
        kods: z.string().regex(/^\d{6}$/, 'Kodam jābūt 6 cipariem.').optional().describe('Spēles 6 ciparu kods, piem., "482913".'),
        datums: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Datums formātā GGGG-MM-DD.').optional().describe('Spēles datums formātā GGGG-MM-DD (Latvijas laiks).'),
      },
      annotations: { title: 'Viktorīnas rezultāti', ...LASA },
    },
    drosi(viktorinasRezultati),
  );

  serveris.registerTool(
    'dalibnieka_statistika',
    {
      title: 'Dalībnieka statistika',
      description:
        'Atgriež dalībnieka (pēc spēlē lietotā vārda) spēles, punktus, vietu, pareizo atbilžu īpatsvaru un vidējo reakcijas laiku. ' +
        'Lieto, kad jautā par konkrēta spēlētāja sniegumu. Vārds nav reģistrjutīgs; ja nav atrasts, rīks piedāvā līdzīgus vārdus.',
      inputSchema: {
        vards: z.string().trim().min(1).max(20).describe('Dalībnieka vārds spēlē, piem., "Zibens".'),
        kods: z.string().regex(/^\d{6}$/, 'Kodam jābūt 6 cipariem.').optional().describe('Ja norādīts, tikai šī spēle.'),
      },
      annotations: { title: 'Dalībnieka statistika', ...LASA },
    },
    drosi(dalibniekaStatistika),
  );

  serveris.registerTool(
    'grutakie_jautajumi',
    {
      title: 'Grūtākie jautājumi',
      description:
        'Atgriež jautājumus ar zemāko pareizo atbilžu īpatsvaru nospēlētajās spēlēs (skaitās tikai iesniegtās atbildes). ' +
        'Lieto, kad jāatrod pārāk grūti vai neskaidri jautājumi, kurus vajadzētu pārskatīt, vai jāsalīdzina tēmu grūtība.',
      inputSchema: {
        tema: temaShema.optional(),
        limits: z.number().int().min(1).max(30).default(10).describe('Cik jautājumus atgriezt (1–30).'),
        minAtbildes: z.number().int().min(1).max(100).default(3).describe('Minimālais iesniegto atbilžu skaits, lai jautājums tiktu ņemts vērā.'),
      },
      annotations: { title: 'Grūtākie jautājumi', ...LASA },
    },
    drosi(grutakieJautajumi),
  );

  return serveris;
}

// ---------- Express maršruts /mcp ----------
const LIMITS_MINUTE = 120;
const pieprasijumi = new Map(); // ip → [laiki]

function parakLimits(ip, tagad = Date.now()) {
  const laiki = (pieprasijumi.get(ip) ?? []).filter((t) => tagad - t < 60_000);
  laiki.push(tagad);
  pieprasijumi.set(ip, laiki);
  if (pieprasijumi.size > 10_000) pieprasijumi.clear(); // atmiņas aizsardzība
  return laiki.length > LIMITS_MINUTE;
}

function jsonRpcKluda(res, statuss, zinojums) {
  res.status(statuss).json({ jsonrpc: '2.0', error: { code: -32000, message: zinojums }, id: null });
}

export const mcpRouter = Router();

mcpRouter.post('/mcp', async (req, res) => {
  if (!irLasitajsKonfigurets()) {
    return jsonRpcKluda(res, 503, 'MCP serveris nav konfigurēts: nav iestatīts DATABASE_URL_READONLY.');
  }
  if (parakLimits(req.ip)) return jsonRpcKluda(res, 429, 'Pārāk daudz pieprasījumu. Mēģini vēlreiz pēc minūtes.');

  // Bezstāvokļa režīms: katram pieprasījumam savs serveris un transports
  const serveris = izveidotMcpServeri();
  const transports = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on('close', () => {
    transports.close();
    serveris.close();
  });
  try {
    await serveris.connect(transports);
    await transports.handleRequest(req, res, req.body);
  } catch (err) {
    console.error('MCP:', err);
    if (!res.headersSent) jsonRpcKluda(res, 500, 'Servera kļūda.');
  }
});

// Bezstāvokļa serverim nav SSE plūsmas un sesiju
mcpRouter.all('/mcp', (req, res) => {
  res.set('Allow', 'POST');
  jsonRpcKluda(res, 405, 'Šis MCP serveris pieņem tikai POST pieprasījumus.');
});
