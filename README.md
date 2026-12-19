# Viktorīnu platforma

Tīmekļa lietotne, kurā vadītājs ar MI palīdzību sagatavo viktorīnas tēmas un vada reāllaika spēli līdz 15 dalībniekiem. Tos pašus datus Claude var nolasīt caur MCP serveri.

Publicētā lapa: https://viktorinu-platforma.onrender.com

Dokumentācija: [tehniskais apraksts](docs/TEHNISKAIS_APRAKSTS.md) · [lietotāja pamācība](docs/LIETOTAJA_PAMACIBA.md) · [uzvedņu žurnāls](uzvednes.md) · [MCP pārbaude](docs/MCP_PARBAUDE.md) · [prezentācija](docs/prezentacija.html) (atver pārlūkā, slaidus pārslēdz ar bultiņām)

## Tehnoloģijas

Node.js 20+, Express, EJS, Socket.IO, Neon Postgres (`pg`), zod, Claude API (`@anthropic-ai/sdk`), MCP (`@modelcontextprotocol/sdk`). Publicēts Render.

## Palaišana lokāli

```
npm install
cp .env.example .env     # aizpildi vērtības
npm run dev              # http://localhost:3000
npm test                 # automātiskie testi
```

## Integrācijas pārbaudes

Mapē `scripts/` ir pārbaudes ar īstiem Socket.IO klientiem. Tās **raksta datus**, tāpēc palaid tikai pret testa datubāzes zaru (piem., Neon zaru `testi`), ar pagaidu vadītāja paroli:

```
BAZE=http://localhost:3124 PAROLE=<testa parole> node scripts/parbaude-telpa.mjs    # uzgaidāmā telpa
BAZE=http://localhost:3124 PAROLE=<testa parole> node scripts/parbaude-spele.mjs    # viena kārta (~2,5 min)
BAZE=http://localhost:3124 PAROLE=<testa parole> node scripts/parbaude-kartas.mjs   # kārtas, statistika (~3 min)
BAZE=http://localhost:3124 PAROLE=<testa parole> node scripts/parbaude-mcp.mjs      # MCP rīki (vajag DATABASE_URL_READONLY)
```

`scripts/ekrans-*.mjs` uzņem ekrānuzņēmumus ar headless Edge/Chrome (`EDGE=<ceļš uz pārlūku> MAPE=<mape>`). Lietotnes attēlus pamācībai (`docs/ekranuznemumi/lietotne/`) veido `scripts/ekrans-dokumentacija.mjs`. MCP pārbaudes attēli `docs/ekranuznemumi/1.png…5.png` ir uzņemti Claude (sk. `docs/MCP_PARBAUDE.md`).

## Vides mainīgie

Skat. `.env.example`. Noslēpumi glabājas tikai vides mainīgajos, nevis kodā.

| Mainīgais | Nozīme |
|---|---|
| `DATABASE_URL` | Neon Postgres savienojums |
| `DATABASE_URL_READONLY` | Savienojums tikai lasīšanai (MCP serverim) |
| `ANTHROPIC_API_KEY` | Claude API atslēga MI ģenerēšanai |
| `VADITAJA_PAROLE` | Vadītāja parole |
| `SESIJAS_ATSLEGA` | Vismaz 32 nejaušas rakstzīmes sesijas parakstam: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` |

## Datubāze

```
npm run db:migrate   # izveido tabulas (src/db/schema.sql), drīkst palaist atkārtoti
npm run db:seed      # IZDZĒŠ visus datus un ieraksta sākumdatus (src/db/seed.sql)
```

Sākumdati: 4 tēmas × 12 jautājumi ar 4 atbildēm un viena nospēlēta demo spēle (kods 482913, 6 izdomāti dalībnieki).

## MCP serveris (Claude)

Adrese: **https://viktorinu-platforma.onrender.com/mcp** (Streamable HTTP, bez pieteikšanās). Visi rīki **tikai lasa** un izmanto `DATABASE_URL_READONLY`: datubāzes lietotājam `viktorina_lasitajs` ir tikai `SELECT` tiesības un noklusējumā tikai lasīšanas transakcijas.

| Rīks | Ko atgriež |
|---|---|
| `temu_saraksts` | tēmas (ar meklēšanu), jautājumu skaits, cik reizes spēlēta |
| `temas_jautajumi` | tēmas jautājumi ar 4 atbildēm un pareizo (pēc id vai nosaukuma, var atlasīt pēc grūtības) |
| `viktorinas_rezultati` | spēles kārtu un kopējais reitings ar nominācijām pēc koda vai datuma |
| `dalibnieka_statistika` | dalībnieka spēles, punkti, vieta, pareizo īpatsvars, vidējais laiks |
| `grutakie_jautajumi` | jautājumi ar zemāko pareizo atbilžu īpatsvaru |

Pareizās atbildes netiek rādītas tēmām, kas iekļautas vēl nebeigtā spēlē, un nebeigušās spēles kods netiek izpausts.

Pieslēgšana: **Claude.ai** → Settings → Connectors → Add custom connector → ievadi adresi. **Claude Code**: `claude mcp add --transport http viktorina https://viktorinu-platforma.onrender.com/mcp`.

Tikai lasīšanas lietotāja izveide (vienreiz katrā datubāzes zarā; jauno paroli ieraksta norādītajā env failā, uz ekrāna to nedrukā):

```
npm run db:lasitajs -- --env .env
```

Pēc tam `DATABASE_URL_READONLY` vērtību (bez pēdiņām) ievadi arī Render panelī.

## Publicēšana (Render)

Repozitorijā ir `render.yaml`. Render panelī: **New + → Blueprint** → šis repozitorijs, tad ievadi `DATABASE_URL`, `ANTHROPIC_API_KEY` un `VADITAJA_PAROLE`. Vērtības ievadi **bez pēdiņām** (`.env` failā tās var būt pēdiņās). Bezmaksas serviss pēc 15 min bez apmeklētājiem iemieg, pirmā atvēršana pēc tam ilgst ~30–50 s.
