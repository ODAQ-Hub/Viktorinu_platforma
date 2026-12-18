# Uzvedņu žurnāls

Katram posmam: galvenā uzvedne, ko MI izdarīja, un MI kļūdas (kas bija nepareizi, kā pamanīju, kā izlaboju).

## Sagatavošana: Neon savienojums

**Uzvedne:** "Set up Neon for this app by following https://neon.com/get-started/prompt.md. Link it to my Neon project … in organization …"

**Rezultāts:** Uzstādīts Neon CLI, `neon init` sasaistīja mapi ar Neon projektu, `.env` ierakstīja `DATABASE_URL`, Claude Code pievienots Neon spraudnis (prasmes un MCP serveris).

**MI kļūdas:** `neon init` pievienoja `.gitignore` lieku rindu `.node_modules/` (pareizi ir `node_modules/`, kas arī tika pievienota). MCP serveris pēc uzstādīšanas nebija redzams `/mcp` sarakstā, jo Claude Code bija jāpārstartē.

## 1. posms: Sākuma struktūra

**Uzvedne:** "izpildi 1. un 2. posmu" (pēc CLAUDE.md plāna)

**Rezultāts:** `package.json` ar `npm start` un `npm run dev`, Express serveris ar EJS sākumlapu, kļūdu lapu un `/veseliba` pārbaudi, mobile-first CSS, `.env.example` ar tukšām vērtībām, README.

**Piezīme:** Repozitorijā jau bija iesniegts LibreOffice bloķēšanas fails `.~lock.Tabulas.docx#`. Pamanīju ar `git ls-files`, izņēmu no repozitorija un pievienoju `.gitignore`.
