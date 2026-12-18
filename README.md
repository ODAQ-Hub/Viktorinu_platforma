# Viktorīnu platforma

Tīmekļa lietotne, kurā vadītājs ar MI palīdzību sagatavo viktorīnas tēmas un vada reāllaika spēli līdz 15 dalībniekiem. Tos pašus datus Claude var nolasīt caur MCP serveri.

## Tehnoloģijas

Node.js 20+, Express, EJS, Socket.IO, Neon Postgres (`pg`), zod, Claude API (`@anthropic-ai/sdk`), MCP (`@modelcontextprotocol/sdk`). Publicēts Render.

## Palaišana lokāli

```
npm install
cp .env.example .env     # aizpildi vērtības
npm run dev              # http://localhost:3000
npm test                 # automātiskie testi
```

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
