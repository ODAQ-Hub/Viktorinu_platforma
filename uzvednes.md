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

## 2. posms: Datubāze un sākumdati

**Uzvedne:** "izpildi 1. un 2. posmu" (pēc CLAUDE.md datu modeļa tabulas)

**Rezultāts:** `schema.sql` ar 10 tabulām un ierobežojumiem (CHECK, UNIQUE, CASCADE/RESTRICT, daļējs unikālais indekss "tikai 1 pareiza atbilde"), `migrate.js`, `pool.js`, `seed.sql` ar 4 tēmām × 12 jautājumiem un nospēlētu demo spēli (6 dalībnieki, 54 atbildes ar punktiem pēc formulas). Pārbaudīts ar SQL: 48 jautājumi, 192 atbildes, nevienam jautājumam nav ≠4 atbilžu vai ≠1 pareizās; datubāze noraida 5. atbildi, 2. pareizo atbildi un aizņemtu vārdu (arī ar citiem burtu lielumiem).

**MI kļūdas:**
- `pg` brīdināja, ka Neon adreses `sslmode=require` nākamajā versijā kļūs vājāks. Pamanīju migrācijas izvadē, `pool.js` tagad skaidri lieto `verify-full`.
- Pārbaudot serveri, MI mēģināja apturēt **visus** `node.exe` procesus datorā. Claude Code drošības pārbaude to aizliedza; izlabots: aptur tikai to procesu, kas klausās testa portā.

## 3. posms: Tēmu saraksts un vienas tēmas skats

**Uzvedne:** "turpinam" (3. posms pēc CLAUDE.md plāna: tēmu bibliotēka ar meklēšanu un atlasi, vienas tēmas skats)

**Rezultāts:** `/temas` ar meklēšanu tēmas nosaukumā, aprakstā un jautājumu tekstos, kārtošanu (4 veidi) un atlasi "tikai spēlei gatavās"; `/temas/:id` ar jautājumiem un atlasi pēc grūtības. Publiskajā skatā atbildes netiek rādītas, lai dalībnieki tās neuzzinātu pirms spēles. Nederīgi parametri (`kartot=DROP`, `/temas/abc`, `?gruti=9`) neizraisa kļūdu, meklēšanā `%` un `_` tiek uztverti burtiski, `<script>` tiek attēlots kā teksts.

**Piezīme:** Testējot ar curl, meklēšana vārdam "planēta" atgrieza 0 tēmu, lai gan jautājumā "Kura planēta atrodas vistuvāk Saulei?" tas ir. Pārbaudot atklājās, ka vainīgs bija tests, nevis lietotne: curl adresē sūtīja garumzīmes nekodētas. Ar `plan%C4%93ta` un pārlūkā meklēšana strādā.

## 4. posms: Forma un datu pārbaude

**Uzvedne:** "jā" (4. posms pēc CLAUDE.md: forma tēmas un jautājumu pievienošanai un labošanai, zod pārbaude ar latviskiem paziņojumiem)

**Rezultāts:** Formas jaunai tēmai, tēmas labošanai, jaunam jautājumam un jautājuma labošanai (`/vaditajs/...`). zod shēmas `src/validacija/temas.js`: tieši 4 netukšas atbildes, tieši 1 pareizā, atbildes neatkārtojas, grūtība 1–3, attēla jautājumam obligāta `https://` adrese. Kļūdas redzamas gan kopsavilkumā, gan pie lauka, ievadītās vērtības saglabājas. Labojot jautājumu, atbilžu id nemainās (uz tiem atsaucas spēlētāju atbildes). 9 automātiskie testi (`npm test`). Formas testētas pagaidu Neon zarā `testi`, lai nepiesārņotu īstos datus.

**MI kļūdas:**
- Pirmajā versijā, ja forma saturēja vairākas kļūdas, lietotājs neredzēja atkārtotas atbildes un trūkstošu attēla adresi: zod 4 izlaiž `superRefine` pārbaudes, ja kāds lauks jau ir nederīgs. Pamanīju ekrānuzņēmumā (atbildes "Zelts" un "zelts" netika atzīmētas). Izlabots ar `{ when: () => true }` un tipu pārbaudēm pašā funkcijā; pievienots tests.
- Tēmas nosaukuma unikalitāte bija reģistrjutīga: "Zinātne" un "zinātne" varēja būt divas tēmas. Pamanīju, kad tests ar "Zinātne" negaidīti izveidoja jaunu tēmu (curl garumzīmi pārvērta par "a"). Pievienots unikāls indekss uz `lower(nosaukums)`.

## 5. posms: MI ģenerēšana

**Uzvedne:** "jā, turpinām" (5. posms pēc CLAUDE.md sadaļas "MI ģenerēšana")

**Rezultāts:** Poga "Ģenerēt ar MI" tēmas skatā un jauna jautājuma formā. Serveris izsauc Claude API (`claude-opus-5-5`, `effort: "low"`, strukturēta izvade ar JSON shēmu), pārbauda `stop_reason`, nolasa JSON un vēlreiz pārbauda ar zod. Vadītājs redz melnrakstu ar MI paskaidrojumiem, var labot katru jautājumu un saglabā tikai atzīmētos (`avots = 'MI'`). Limits 20 izsaukumi stundā. Pareizās atbildes vietu sajauc serveris. 6 testi ar viltotu klientu (bez maksas). Īsts izsaukums: 3 jautājumi 8 sekundēs.

**MI kļūdas:**
- Pirmajā īstajā ģenerēšanā MI uzdeva jautājumu "Kurš koks ir Latvijas nacionālais koks?" ar atbildēm Liepa (atzīmēta kā pareizā), Bērzs, **Ozols**, Priede, bet Latvijai ir divi nacionālie koki (ozols un liepa), tātad pareizas ir divas atbildes. MI pats paskaidrojumā rakstīja, ka jautājums "ir jāpārskata", bet to tomēr iekļāva. Pamanīju, pārskatot melnrakstu. Izlabots: uzvednē pievienots noteikums pārbaudīt katru nepareizo atbildi un neiekļaut jautājumu, ja kāda no tām arī var būt pareiza. Tas arī parāda, kāpēc vadītājam melnraksts jāpārskata pirms saglabāšanas.
- Otrs ģenerētais jautājums "Kurā upē atrodas Pērses ūdenskritums…" jautāja tagadnē par ūdenskritumu, kas applūdināts 1965. gadā. Uzvednē pievienots noteikums par vairs neesošām lietām.
- Pirmais testa variants pats iztērēja visu stundas limitu (20 izsaukumi vienā testā), un pārējie testi krita ar "Sasniegts MI ģenerēšanas limits". Tas pierādīja, ka limits strādā; tests samazināts un pievienots atsevišķs limita tests.

## 7. posms: Vadītāja pieteikšanās

**Uzvedne:** "vispirms 7. posms, tad Render" (secība mainīta, lai publicētā lietotne jau no sākuma būtu aizsargāta un neviens svešs nevarētu tērēt Claude API limitu)

**Rezultāts:** Pieteikšanās ar paroli no `VADITAJA_PAROLE`. Sesija ir parakstīta sīkdatne (HMAC ar `SESIJAS_ATSLEGA`, derīga 12 h), `httpOnly`, `SameSite=Strict`, Render vidē `Secure`. Visas `/vaditajs/...` lapas bez sesijas novirza uz pieteikšanos (GET) vai atgriež 401 (POST). Labošanas pogas un pareizās atbildes tēmas skatā redz tikai vadītājs. 5 nepareizas paroles → 15 min bloķēšana. Pēc pieteikšanās novirza tikai uz šīs vietnes lapām. Drošības galvenes (`X-Frame-Options: DENY` u.c.). 7 jauni testi (kopā 22).

**Piezīme:** Pārbaudot ar curl, ārēja adrese `//laun.lv` novirzīja uz `/laun.lv`, nevis `/temas`. Pārbaude ar Node `fetch` parādīja, ka lietotne strādā pareizi: Windows Git Bash pirms curl palaišanas argumentu ar `//` pārveidoja par ceļu `/laun.lv`.

## 6. posms: Publicēšana Render

**Uzvedne:** "vispirms 7. posms, tad Render" un "jā, nosūti" (kods nosūtīts uz GitHub pēc noslēpumu pārbaudes visos commit)

**Rezultāts:** `render.yaml` (Blueprint): viens Web Service Frankfurtē (tuvu Neon `aws-eu-central-1`), `npm ci`, `npm start`, veselības pārbaude `/veseliba`, Node 22. Noslēpumus ievada Render panelī (`sync: false`), `SESIJAS_ATSLEGA` ģenerē Render. Lapa: https://viktorinu-platforma.onrender.com. Pārbaudīts publicētajā lapā: veselība (serveris + datubāze), tēmu saraksts un meklēšana, atbildes publiski neredzamas, vadītāja lapas aizsargātas, drošības galvenes, telefona izkārtojums.

**MI kļūdas:**
- Pirmais Render deploy neizdevās: lietotne avarēja startā ar `Invalid URL`. MI norādījumos lika "nokopēt `DATABASE_URL` no `.env`", bet nepārbaudīja un nepateica, ka `neon init` vērtību ierakstīja pēdiņās (`DATABASE_URL="postgresql://…"`). Node `dotenv` pēdiņas noņem, Render nē. Pamanīju pēc Render žurnāla; MI pievienoja skaidru latvisku kļūdas paziņojumu (bez adreses izdrukāšanas, jo tajā ir parole), un vadītājs Render panelī noņēma pēdiņas.
