# Viktorīnu platforma: noslēguma darbs

Tīmekļa lietotne, kurā vadītājs ar MI palīdzību sagatavo viktorīnas tēmas un vada reāllaika spēli līdz 15 dalībniekiem. Tos pašus datus Claude nolasa caur MCP serveri. Iesniegšana un aizstāvēšana: **22.12.2026**.

Pilns plāns: https://claude.ai/artifact/2cTRx266dUphnHfkjWZuRi

## Valoda

- Lietotāja saskarne, kļūdu paziņojumi, MCP rīku apraksti un dokumentācija ir **latviski**.
- Koda identifikatori ir latviski bez garumzīmēm (`temas`, `jautajumi`, `dalibnieki`) vai angliski, bet vienā failā vienādi.
- Commit ziņojumi ir latviski un saprotami, piemēram, "Tēmu saraksts un vienas tēmas skats".

## Steks

- Node.js 20+, Express, servera veidotas EJS lapas + neliels pārlūka JavaScript.
- Reāllaiks: Socket.IO, katrai spēlei sava istaba (`spele:<id>`).
- Datubāze: Neon Postgres, bibliotēka `pg`. SQLite nelietot (Render diskā faili pazūd).
- Datu pārbaude: `zod` serverī.
- MI: oficiālais `@anthropic-ai/sdk`, modelis `claude-opus-5-5`, `output_config.effort: "low"`, strukturēta izvade ar `output_config.format` (JSON shēma).
- MCP: oficiālais `@modelcontextprotocol/sdk`, Streamable HTTP uz `/mcp`, tajā pašā Express serverī.
- Publicēšana: viens Render Web Service.

## Mapju struktūra

```
src/
  server.js          Express + Socket.IO + /mcp palaišana
  db/                pool.js, schema.sql, seed.sql, migrate.js
  routes/            temas.js, speles.js, vaditajs.js, mi.js
  validacija/        zod shēmas un latviskie paziņojumi
  spele/             spēles stāvokļa mašīna, taimeris, punkti, statistika
  mcp/               MCP serveris un 5 rīki
  views/             EJS skati
public/              CSS, pārlūka JS
docs/                TEHNISKAIS_APRAKSTS.md, LIETOTAJA_PAMACIBA.md, ekranuznemumi/
uzvednes.md          uzvedņu žurnāls
```

## Komandas

```
npm install
npm run db:migrate   # izveido tabulas (schema.sql)
npm run db:migracija # esošai datubāzei: src/db/migracija-2026-12.sql (taimeris 5–20, temas.dzesta_laiks)
npm run db:seed      # 4 tēmas × 12 jautājumi + demo spēle (IZDZĒŠ visus datus, produkcijā nelietot!)
npm run dev          # lokāli ar automātisku pārstartēšanu
npm start            # produkcijā (Render)
npm test             # ja ir testi
```

## Drošība (obligātā prasība O7)

- Noslēpumi tikai vides mainīgajos: `DATABASE_URL`, `DATABASE_URL_READONLY`, `ANTHROPIC_API_KEY`, `VADITAJA_PAROLE`, `SESIJAS_ATSLEGA`.
- `.env` ir `.gitignore`. Repozitorijā ir tikai `.env.example` ar tukšām vērtībām.
- **Nekad** neraksti atslēgas, paroles vai savienojuma adreses kodā, testos, README vai commit ziņojumos. Pirms commit pārbaudi `git diff --staged`.
- Claude API izsauc tikai serveris. Atslēga nekad nenonāk pārlūkā.
- Pareizā atbilde netiek sūtīta uz pārlūku, kamēr jautājuma taimeris nav beidzies.
- Vadītāja lapas un Socket.IO vadītāja notikumi pieprasa vadītāja sesiju (httpOnly sīkdatne pēc paroles).
- MI ģenerēšanai ir limits: 20 izsaukumi stundā.
- Dati ir izdomāti. Dalībniekiem iesaka lietot segvārdu.

## Datu modelis (Postgres)

| Tabula | Lauki | Saites un ierobežojumi |
|---|---|---|
| `temas` | id, nosaukums, apraksts, izveidota, dzesta_laiks | nosaukums unikāls tikai aktīvajām (`dzesta_laiks IS NULL`) |
| `jautajumi` | id, tema_id, teksts, veids (`teksts`/`teksts_attels`/`foto`), attela_url, gruti 1–3, avots (`MI`/`manuali`) | → temas ON DELETE CASCADE |
| `atbildes` | id, jautajums_id, teksts, ir_pareiza, seciba 1–4 | → jautajumi CASCADE; katram jautājumam tieši 4, no tām 1 pareiza |
| `speles` | id, kods (6 cipari), statuss, taimeris_s 5–20, jautajumu_skaits 10–12, koda_deriguma_beigas, izveidota | |
| `speles_temas` | spele_id, tema_id | 4 tēmas spēlē, vadītājs izvēlas |
| `kartas` | id, spele_id, tema_id, nr, statuss, sakums, beigas | → speles CASCADE, → temas RESTRICT |
| `kartas_jautajumi` | karta_id, jautajums_id, seciba, paradits_laiks | |
| `dalibnieki` | id, spele_id, vards, pievienojies | UNIQUE(spele_id, lower(vards)) |
| `balsis` | dalibnieks_id, karta_nr, tema_id | viena balss uz kārtu |
| `atbildes_speletaju` | id, karta_id, dalibnieks_id, jautajums_id, atbilde_id, reakcija_ms, pareiza, punkti | UNIQUE(karta_id, dalibnieks_id, jautajums_id) |

Sākumdati: 4 tēmas × 12 jautājumi (48) ar 4 atbildēm katrs + viena nospēlēta demo spēle ar 6 izdomātiem dalībniekiem.

## Skati (obligātā prasība O1)

1. Tēmu bibliotēka ar meklēšanu un atlasi (publiska lasīšana).
2. Vienas tēmas skats ar jautājumiem; vienas spēles rezultātu skats.
3. Forma tēmas un jautājumu pievienošanai un labošanai ar pogu "Ģenerēt ar MI" (tikai vadītājam); tēmas dzēšana ar apstiprinājumu.
4. Spēles skati: pievienošanās (`/join?kods=…`), uzgaidāmā telpa, jautājums, statistika; vadītāja panelis.

Visām lapām jāstrādā telefonā (mobile-first, lielas pogas).

## Datu pārbaude (obligātā prasība O3)

Serveris noraida un parāda latvisku paziņojumu:
- vārds īsāks par 3 vai garāks par 20 rakstzīmēm;
- nepareizs vai beidzies kods;
- vārds jau aizņemts šajā spēlē;
- spēlē jau 15 dalībnieki;
- jautājumam nav tieši 4 atbilžu un 1 pareizās;
- taimeris ārpus 5–20 s, jautājumu skaits ārpus 10–12;
- tēmā mazāk jautājumu nekā spēles jautājumu skaits.

## Spēles noteikumi (apstiprināti)

- Kods ir derīgs no spēles izveides; noklusējumā 3 h, vadītājs var mainīt.
- Uzgaidāmajā telpā dalībnieks redz sveicienu, īsu instrukciju un balso par vienu no 4 tēmām (balsi var mainīt līdz sākumam).
- Vadītājs nospiež "Sākt", tiek spēlēta tēma ar visvairāk balsīm. Neizšķirtu izšķir vadītājs.
- Pēc "Sākt X. kārtu" visi 2 s redz "Gatavojies!" (notikums `gatavojies`), tad serveris visiem vienlaikus izsūta 1. jautājumu. Taimeris, `paradits_laiks` un reakcijas laiks sākas pēc pauzes; starp jautājumiem pauzes nav.
- Spēles pulkstenis ir tikai serverī. Serveris izsūta jautājumu visiem, pēc taimera rāda pareizo atbildi 3 s un tad automātiski sūta nākamo.
- Ja visi tiešsaistē esošie dalībnieki (unikāli, bez vadītāja) jau atbildējuši, pareizo atbildi rāda ~0,5 s pēc pēdējās saglabātās atbildes vai atvienošanās, negaidot taimeri. Ja tiešsaistē nav neviena, gaida taimeri. Pareizā atbilde katram jautājumam tiek izsūtīta tieši vienu reizi un tikai pēc tam, kad visas pieņemtās atbildes ir datubāzē.
- Atbildi var iesniegt vienu reizi; dalībnieks redz "TAVA IZVĒLE PIEŅEMTA".
- Reakcijas laiks = servera saņemšanas laiks − jautājuma izsūtīšanas laiks (ms).
- Pēc kārtas: statistika. Vadītājs var sākt nākamo kārtu, tad balso par atlikušajām tēmām. Maksimums 4 kārtas.
- Ja savienojums pazūd, dalībnieks ar to pašu vārdu atgriežas spēlē (localStorage + Socket.IO atjaunošanās).
- Pēc spēles beigām dalībnieka gala statistikā ir pogas "Pievienoties jaunai spēlei" (vārds saglabāts, kods tukšs) un "Iziet" ("Paldies par spēli!", lauki tukši). Abas dzēš spēli tikai pārlūkā (localStorage) un pārslēdz Socket.IO savienojumu; datubāzē nekas netiek dzēsts.
- Ja saglabātā spēle serverī jau ir beigusies (piem., pēc lapas pārlādēšanas), serveris dalībnieku atpakaļ nelaiž; pārlūks spēli aizmirst un rāda koda ievadi ar saiti uz iepriekšējās spēles rezultātiem (`/speles/:id`).

## Tēmas dzēšana

- Poga "Dzēst" tēmas skatā (tikai vadītājam) → "Vai tiešām vēlies dzēst?" → POST.
- Tēma nav nevienā spēlē → izdzēš ar jautājumiem un atbildēm. Tēma ir spēlē, kas nav beigusies → noraida. Tēma tikai beigušās spēlēs → paslēpj (`dzesta_laiks`): nav bibliotēkā, spēles izveidē un MCP tēmu/jautājumu rīkos, bet veco spēļu rezultāti paliek; nosaukumu var izmantot no jauna.

## Punkti un statistika

- Pareiza atbilde: `P = round(500 + 500 * (1 - t/T))`, kur t ir reakcijas laiks un T izvēlētais taimeris ms (arī tad, ja pareizā atbilde parādīta agrāk). Nepareiza vai neiesniegta: 0.
- Reitings: punktu summa; neizšķirts → mazāks kopējais reakcijas laiks.
- Ātrākais: mazākais vidējais reakcijas laiks neatkarīgi no pareizuma; jābūt atbildētai vismaz pusei jautājumu.
- Gudrākais: visvairāk pareizu atbilžu, ātrums neskaitās; neizšķirts → dalīts tituls.
- SUPERMENS: visvairāk punktu.
- Katrai kārtai sava statistika, pēc pēdējās arī kopējais reitings.

## Socket.IO notikumi

`pievienoties`, `telpa:atjaunota`, `balsot`, `sakt`, `nakama_karta`, `beigt`, `gatavojies`, `jautajums`, `pareiza_atbilde`, `atbildet`, `atbilzu_skaits`, `statistika`. Notikums `jautajums` nekad nesatur pareizo atbildi.

## MI ģenerēšana

- Serveris izsauc Claude API, atgriež melnrakstu; vadītājs pārskata un tikai tad saglabā (`avots = 'MI'`).
- JSON shēma: masīvs ar `{ teksts, atbildes: [4 virknes], pareizas_indekss: 0–3, paskaidrojums }`.
- Pēc atbildes serveris JSON pārbauda vēlreiz ar zod.
- Uzvednē: latviski, pārbaudāmi fakti, viena nepārprotami pareiza atbilde, ticamas nepareizās, neatkārtot esošos tēmas jautājumus.
- Pārbaudi `stop_reason` pirms satura lasīšanas. Kļūdas gadījumā vadītājs redz saprotamu paziņojumu.

## MCP serveris (obligātā prasība O4)

`/mcp`, visi rīki **tikai lasa** un izmanto `DATABASE_URL_READONLY` (datubāzes lietotājs tikai ar SELECT). Katra rīka aprakstā latviski pateikts, kad to lietot. Ja nekas nav atrasts, rīks to skaidri pasaka. Paslēptās (dzēstās) tēmas `temu_saraksts`, `temas_jautajumi` un `grutakie_jautajumi` nerāda.

| Rīks | Atgriež |
|---|---|
| `temu_saraksts` | tēmas (ar meklēšanu), jautājumu skaits, cik reizes spēlēta |
| `temas_jautajumi` | tēmas jautājumi ar 4 atbildēm un pareizo |
| `viktorinas_rezultati` | spēles/kārtas reitings un nominācijas pēc koda vai datuma |
| `dalibnieka_statistika` | dalībnieka spēles, punkti, pareizo īpatsvars, vidējais laiks |
| `grutakie_jautajumi` | jautājumi ar zemāko pareizo atbilžu īpatsvaru |

## Darba gaita

Strādā pa posmiem plāna secībā, katrs posms ar savu commit (kopā vismaz 8):
1. Sākuma struktūra → 2. Datubāze un sākumdati → 3. Saraksts un skats → 4. Forma un pārbaude → 5. MI ģenerēšana → 6. Render → 7. Vadītāja pieteikšanās → 8. Uzgaidāmā telpa → 9. Jautājumi, taimeris, punkti → 10. Statistika un kārtas → 11. MCP → 12. Dokumentācija → 13. Noslēgums.

Pēc katra posma: palaid lokāli, pārbaudi pārlūkā (arī telefona izmērā) un tikai tad commit. Neveido vairāk, nekā prasa posms.

Uzvedņu žurnāls (`uzvednes.md`): pēc katra posma pieraksti galveno uzvedni. Ja MI kļūdījās, pieraksti, kas bija nepareizi, kā to pamanīji un kā izlaboji (vajag vismaz 3).

## Iesniedzamie vienumi

V1 lapas adrese · V2 GitHub ar README.md · V3 MCP adrese un rīku saraksts · V4 5 ekrānuzņēmumi `docs/ekranuznemumi/1.png…5.png` · V5 `docs/TEHNISKAIS_APRAKSTS.md` · V6 `docs/LIETOTAJA_PAMACIBA.md` · V7 `uzvednes.md` · V8 prezentācija 6–12 slaidi · V9 ZIP `Uzvards_Vards_noslegums.zip` · V10 darba lapa ar T1–T3.
