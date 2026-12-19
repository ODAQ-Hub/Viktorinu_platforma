# Viktorīnu platforma

Tīmekļa lietotne, kurā vadītājs ar MI palīdzību sagatavo viktorīnas tēmas un vada reāllaika spēli līdz 15 dalībniekiem. Tos pašus datus Claude var nolasīt caur MCP serveri.

Publicētā lapa: https://viktorinu-platforma.onrender.com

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
```

`scripts/ekrans-*.mjs` uzņem ekrānuzņēmumus ar headless Edge/Chrome (`EDGE=<ceļš uz pārlūku> MAPE=<mape>`).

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

## Publicēšana (Render)

Repozitorijā ir `render.yaml`. Render panelī: **New + → Blueprint** → šis repozitorijs, tad ievadi `DATABASE_URL`, `ANTHROPIC_API_KEY` un `VADITAJA_PAROLE`. Vērtības ievadi **bez pēdiņām** (`.env` failā tās var būt pēdiņās). Bezmaksas serviss pēc 15 min bez apmeklētājiem iemieg, pirmā atvēršana pēc tam ilgst ~30–50 s.
