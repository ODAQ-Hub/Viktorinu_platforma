# Viktorīnu platforma

Tīmekļa lietotne, kurā vadītājs ar MI palīdzību sagatavo viktorīnas tēmas un vada reāllaika spēli līdz 15 dalībniekiem. Tos pašus datus Claude var nolasīt caur MCP serveri.

## Tehnoloģijas

Node.js 20+, Express, EJS, Socket.IO, Neon Postgres (`pg`), zod, Claude API (`@anthropic-ai/sdk`), MCP (`@modelcontextprotocol/sdk`). Publicēts Render.

## Palaišana lokāli

```
npm install
cp .env.example .env     # aizpildi vērtības
npm run dev              # http://localhost:3000
```

## Vides mainīgie

Skat. `.env.example`. Noslēpumi glabājas tikai vides mainīgajos, nevis kodā.
