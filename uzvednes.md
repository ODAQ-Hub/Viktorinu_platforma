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

## 8. posms: Uzgaidāmā telpa

**Uzvedne:** "strādā, sākam 8. posmu"

**Rezultāts:** Vadītājs lapā "Spēles" izveido spēli: izvēlas tieši 4 tēmas, taimeri 10–20 s, 10–12 jautājumus un koda derīgumu (noklusējumā 3 h, var mainīt arī vēlāk). Serveris izveido unikālu 6 ciparu kodu. Dalībnieks atver `/join?kods=…`, ievada segvārdu un nonāk uzgaidāmajā telpā: sveiciens, īsa instrukcija, balsošana par vienu no 4 tēmām (balsi var mainīt) un spēlētāju saraksts. Vadītāja panelis reāllaikā (Socket.IO istaba `spele:<id>`) rāda dalībniekus (tiešsaistē/bezsaistē, nobalsojis) un balsojumu ar vadošo tēmu. Pēc lapas atjaunošanas vai savienojuma pārrāvuma dalībnieks atgriežas ar to pašu vārdu un balsi (localStorage + parakstīts žetons). Serveris pārbauda: kods (6 cipari, eksistē, nav beidzies), vārds 3–20 rakstzīmes, aizņemts vārds (neatkarīgi no burtu lieluma), maksimums 15 dalībnieki. Svešas vietnes Socket.IO savienojumi un vadītāja notikumi bez sesijas tiek noraidīti. Integrācijas pārbaude `scripts/parbaude-telpa.mjs` (29 pārbaudes ar īstiem Socket.IO klientiem testa datubāzes zarā) un ekrānuzņēmumi telefonā un datorā (`scripts/ekrans-telpa.mjs`).

**MI kļūdas:**
- MI ieviesa aizsardzību pret koda minēšanu: 10 nepareizi kodi 10 minūtēs no vienas IP adreses → bloķēšana. Ekrānuzņēmumos pēc testiem dalībnieks ar **pareizu** kodu saņēma "Pārāk daudz nepareizu kodu". Klasē visi 15 dalībnieki parasti ir aiz vienas skolas Wi-Fi publiskās IP, tāpēc dažas pārrakstīšanās bloķētu visu klasi. Limits palielināts līdz 40 (koda uzminēšanas iespēja joprojām < 0,1 %), pārbaude atjaunota.
- Pirmajā integrācijas pārbaudē balss maiņa "neizdevās": vadītājs redzēja abas balsis pie vecās tēmas. Datubāzē balss bija pareiza (atgriežoties dalībnieks redzēja jauno balsi). Kļūda bija pašā testā: tas gaidīja "nākamo" telpas atjauninājumu, bet saņēma iepriekšējās balss izsūtījumu, kas pienāca vēlāk par apstiprinājumu. Tests izlabots, lai gaidītu stāvokli ar konkrētu nosacījumu.

## 9. posms: Jautājumi, taimeris, punkti

**Uzvedne:** "jā, nosūti un sākam 9. posmu"

**Rezultāts:** Vadītājs nospiež "Sākt kārtu": spēlē tēmu ar visvairāk balsīm, neizšķirtu izšķir vadītājs (panelī parādās pogas tikai ar vadošajām tēmām). Serveris izvēlas nejaušus jautājumus no tēmas un izsūta `jautajums` visiem istabas dalībniekiem. Spēles pulkstenis ir tikai serverī: pēc taimera (+300 ms tīkla aizkavei) serveris izsūta `pareiza_atbilde`, rāda to 3 s un automātiski sūta nākamo jautājumu. Notikumā `jautajums` ir tikai 4 atbilžu teksti sajauktā secībā; dalībnieks sūta indeksu 0–3, tāpēc ne atbilžu id, ne secība neatklāj pareizo. Atbildi var iesniegt vienu reizi ("TAVA IZVĒLE PIEŅEMTA"), apstiprinājumā nav pareizības un punktu. Reakcijas laiks = servera saņemšanas laiks − izsūtīšanas laiks; punkti `round(500 + 500 × (1 − t/T))`. Pēc kārtas: punktu tabula (`statistika`). Dalībnieks, kas atgriežas, saņem pašreizējo jautājumu ar atlikušo laiku un savu izvēli; ja serveris pārstartējas kārtas laikā, vadītājs var kārtu turpināt. 6 jauni vienībtesti (kopā 28), pilnas kārtas integrācijas pārbaude `scripts/parbaude-spele.mjs` (32 pārbaudes, ~2,5 min ar īstu taimeri) un ekrānuzņēmumi (`scripts/ekrans-spele.mjs`).

**MI kļūdas:**
- MI divreiz ierakstīja mainīgā nosaukumā kirilisko burtu "а" (`kartaApturetа`) latīņu "a" vietā. Izskatās identiski, bet JavaScript tas ir cits identifikators: pārlūka kods lasītu `kartaApturta` un vienmēr saņemtu `undefined`, tāpēc poga "Turpināt kārtu" nekad neparādītos. Pamanīju ar skenēšanu pēc kirilicas rakstzīmēm (`grep -P '[\x{0400}-\x{04FF}]'`), ko tagad palaižu pēc katra faila. Līdzīgi MI palīgskriptos lietoja identifikatorus ar garumzīmēm (`mērķis`, `novērotājs`), lai gan CLAUDE.md prasa identifikatorus bez garumzīmēm; izlabots.
- Pilnas kārtas pārbaudē "pareizā atbilde pēc taimera" rādīja `NaN ms`. Kļūda bija testā: saņemšanas laiku pievienoja tikai masīvā saglabātajām kopijām, nevis gaidītajam notikumam. Kopējais kārtas ilgums (134,6 s pret gaidītajiem 133 s) apliecināja, ka taimeris strādā; tests izlabots, un otrajā palaišanā rādīja 10 271 ms.

## 10. posms: Statistika un kārtas

**Uzvedne:** "sākam 10. posmu"

**Rezultāts:** Pēc katras kārtas dalībnieki un vadītājs redz kārtas reitingu un nominācijas: SUPERMENS (visvairāk punktu), Ātrākais (mazākais vidējais reakcijas laiks neatkarīgi no pareizuma, jābūt atbildētai vismaz pusei jautājumu) un Gudrākais (visvairāk pareizo, neizšķirts → dalīts tituls). Vadītājs nospiež "Nākamā kārta" (`nakama_karta`): dalībnieki atgriežas uzgaidāmajā telpā un balso par atlikušajām tēmām, tad "Sākt". Pēc 4. kārtas spēle beidzas pati; vadītājs var to beigt arī agrāk ar "Beigt spēli" (`beigt`, arī kārtas vidū: neparādītie jautājumi statistikā neskaitās). Spēles beigās visi redz kopējo reitingu un nominācijas. Publisks rezultātu skats `/speles/:id` ar katras kārtas un kopējo reitingu (kods redzams tikai beigušai spēlei). Statistikas modulis `src/spele/statistika.js` saņem datubāzes savienojumu kā parametru, lai 11. posmā to varētu izmantot MCP ar tikai lasīšanas lietotāju. 3 jauni vienībtesti (kopā 31), integrācijas pārbaude `scripts/parbaude-kartas.mjs` (26 pārbaudes; ar `CETRAS=1` visas 4 kārtas).

**MI kļūdas:**
- Reitinga noteikums "neizšķirts → mazāks kopējais reakcijas laiks" burtiski īstenots dotu priekšroku tam, kurš **neatbild**: neatbildējušam kopējais laiks ir 0 ms, tāpēc ar vienādiem (piem., 0) punktiem viņš būtu augstāk par to, kurš atbildēja nepareizi. Pamanīju, rakstot integrācijas pārbaudi "Klusā (neatbildēja) ir pēdējā". Izlabots: reitingā katrs neatbildētais jautājums skaitās kā viss taimeris T; Ātrākajam vidējais laiks joprojām tiek rēķināts tikai no iesniegtajām atbildēm. Pievienots vienībtests.
- Vadītāja panelī pēc kārtas vienlaikus bija redzamas pogas "Sākt 2. kārtu" un "Nākamā kārta", lai gan kods vienu no tām paslēpa ar `hidden`. Iemesls: CSS `.poga { display: block }` pārraksta HTML atribūtu `hidden`. Pamanīju ekrānuzņēmumā; pievienots globāls noteikums `[hidden] { display: none !important }`.
- 4 kārtu pārbaude "uzkārās" pēc 2. kārtas: tests sāka gaidīt telpas atjauninājumu tikai pēc apstiprinājuma, bet serveris to izsūta pirms tā (tā pati sacensību kļūda kā 8. posmā). Tests izlabots, gaidīšanu reģistrējot pirms notikuma.

## 11. posms: MCP serveris

**Uzvedne:** "sākam 11. posmu"

**Rezultāts:** MCP serveris uz `/mcp` tajā pašā Express lietotnē (oficiālais `@modelcontextprotocol/sdk`, Streamable HTTP, bezstāvokļa režīms). 5 rīki ar latviskiem aprakstiem, kad tos lietot: `temu_saraksts`, `temas_jautajumi`, `viktorinas_rezultati`, `dalibnieka_statistika`, `grutakie_jautajumi`. Visi atzīmēti kā tikai lasoši un izmanto `DATABASE_URL_READONLY`. Skripts `npm run db:lasitajs` izveido datubāzes lietotāju `viktorina_lasitajs` ar diviem aizsardzības slāņiem (tikai `SELECT` tiesības + noklusējumā tikai lasīšanas transakcijas, vaicājuma limits 5 s), ieraksta adresi env failā (uz ekrāna nedrukā) un pārbauda, ka rakstīt nevar. Ja nekas nav atrasts, rīki to skaidri pasaka (un piedāvā līdzīgus vārdus/tēmas). Statistikai izmantots tas pats `spelesStatistika` modulis, kas lietotnē. Pārbaude `scripts/parbaude-mcp.mjs` ar oficiālo SDK klientu (28 pārbaudes) un ar produkcijas datiem.

**MI kļūdas:**
- Pirmā lietotāja izveides versija avarēja testa zarā: `ALTER ROLE ... NOSUPERUSER` Neon nav atļauts (to drīkst tikai superlietotājs). Transakcija tika atcelta, nekas netika izveidots. Atribūts noņemts (jauns lietotājs superlietotājs nav jebkurā gadījumā).
- MI rakstītā pārbaude "INSERT bez read-only" ziņoja par veiksmi, bet patiesībā pārbaudīja nepareizo: `SET default_transaction_read_only = off; INSERT …` vienā vaicājumā izpildās vienā transakcijā, kas jau sākusies kā tikai lasīšanas, tāpēc kļūda bija 25006 (read-only), nevis 42501 (nav tiesību). Pamanīju pēc kļūdas koda. Izlabots: pārbaude atver `BEGIN TRANSACTION READ WRITE` un pārliecinās, ka arī tad INSERT/DELETE/CREATE tiek noraidīti ar 42501; katra pārbaude beidzas ar ROLLBACK.
- Pirmā versija slēpa pareizās atbildes tikai tēmai, kas tiek spēlēta **pašlaik**. Bet uzgaidāmajā telpā dalībnieki redz visas 4 spēles tēmas, tāpēc caur MCP varētu iepriekš noskaidrot nākamo kārtu atbildes. Pamanīju, pārdomājot draudus pēc testiem. Izlabots: atbildes slēptas visām tēmām, kas iekļautas vēl nebeigtā spēlē ar derīgu kodu; nebeigušās spēles kods MCP atbildēs netiek izpausts.
- 4 kārtu pārbaude (10. posms) gaidīja vēl vienu `statistika` notikumu, kas nekad nepienāca, jo cikls to jau bija saņēmis; tests izlabots un otrreiz izdevās pilnībā.

## 12. posms: Dokumentācija

**Uzvedne:** "sākam 12. posmu"

**Rezultāts:** `docs/TEHNISKAIS_APRAKSTS.md` (arhitektūra, datu modelis, maršruti un Socket.IO notikumi, spēles gaita, punkti, MI, MCP, drošība, datu pārbaude, testēšana, ierobežojumi) un `docs/LIETOTAJA_PAMACIBA.md` (dalībniekam, vadītājam, Claude/MCP pieslēgšana, biežākās problēmas). 5 lietotnes ekrānuzņēmumi (13. posmā pārvietoti uz `docs/ekranuznemumi/lietotne/`) ar skriptu `scripts/ekrans-dokumentacija.mjs` pret testa zaru: tēmu bibliotēka ar meklēšanu, jautājuma forma ar latviskiem kļūdu paziņojumiem, uzgaidāmā telpa ar balsošanu, jautājums ar taimeri (telefona izmērā) un vadītāja panelis ar kārtas statistiku (datora izmērā). Pirms tam pārbaudīts publicētais MCP serveris: visi 5 rīki atbild ar produkcijas datiem.

**MI kļūdas:**
- Publicētais `/mcp` vairākkārt atbildēja "nav iestatīts DATABASE_URL_READONLY", lai gan Render panelī mainīgais šķita ievadīts. MI vairākas reizes atkārtoja minējumus, nevis uzreiz piedāvāja veidu, kā to pārbaudīt. Izlabots: serveris startā žurnālā raksta katram vides mainīgajam tikai "jā/nē" (bez vērtības) un līdzīgi uzrakstītu mainīgo nosaukumus. Žurnāls parādīja `DATABASE_URL_READONLY=nē`, t.i., mainīgais nebija pievienots pašam servisam; pēc pareizas pievienošanas MCP strādāja.
- Lietotājs palūdza parādīt tikai lasīšanas savienojuma virkni. MI to neizdrukāja sarunā (tā satur paroli un nonāktu sarunas žurnālā), bet nokopēja starpliktuvē, lai to varētu ielīmēt Render.
- Ekrānuzņēmuma skripts jautājuma formas vietā iesniedza galvenes formu "Iziet" (selektors `form[method="post"]` atrada pirmo POST formu lapā), tāpēc 2. attēlā forma bija tukša un bez kļūdām. Pamanīju, apskatot attēlu; selektors nomainīts uz `form.kartite`.
- Tehniskā apraksta pirmajā versijā MI rakstīja lietas, kuru kodā nav: "MI atkārtojumi tiek atmesti" (kods atmet tikai nederīgus jautājumus; atkārtošanu novērš uzvedne) un "vārdu limits" (ir tikai nepareizu kodu limits). Pamācībā pogu nosaukumi neatbilda lapām ("Saglabāt" pret "Saglabāt atzīmētos", "Sākt" pret "Sākt kārtu"). Pamanīju, salīdzinot apgalvojumus ar kodu un skatiem; izlabots.

## 13. posms: Noslēgums

**Uzvedne:** "jā, nosūti un sākam 13. posmu"

**Rezultāts:** Prezentācija `docs/prezentacija.html` (10 slaidi: problēma, izskats, uzbūve, dati, MI, MCP rīki, drošība, darba gaita, secinājumi; pārslēgšana ar bultiņām, drukājama PDF). MCP pārbaudes plāns `docs/MCP_PARBAUDE.md` ar T2 jautājumiem un gaidāmajām atbildēm, kas nolasītas no publicētās lapas. Darba lapa ar aizpildītām T1–T3 tabulām (oriģinālā dokumenta kopija, formatējums saglabāts). Projekta arhīvs ar `git archive` no tā paša commit, kas ir GitHub. MCP pārbaude Claude (T2): visas 5 atbildes sakrita ar lapu, arī pēc jaunas tēmas "Latvijas mūzika" pievienošanas (9 tēmas); attēli `docs/ekranuznemumi/1.png…5.png`.

**MI kļūdas:**
- `CLAUDE.md` bija rakstīts "V4 5 ekrānuzņēmumi", un 12. posmā MI uzņēma 5 **lietotnes** ekrānuzņēmumus kā `docs/ekranuznemumi/1.png…5.png`. Prasību dokumentā V4 ir **MCP pārbaudes** ekrānuzņēmumi Claude (pa vienam katrai T2 rindai: jautājums, izsauktais rīks, atbilde). Pamanīju, 13. posmā izlasot oriģinālās prasības (`Nosleguma_darba_prasibas.docx`), nevis tikai kopsavilkumu. Izlabots: lietotnes attēli pārvietoti uz `docs/ekranuznemumi/lietotne/` (izmantoti pamācībā un prezentācijā), bet `1.png…5.png` uzņemti Claude pēc `docs/MCP_PARBAUDE.md`.
- Prezentācijas pirmajā versijā ekrānuzņēmumi slaidā bija dažādos izmēros (garākās lapas tika samazinātas vairāk), un arhitektūras shēmas rāmis izstiepās pa visu slaida augstumu. Pamanīju, apskatot katra slaida attēlu; izlabots ar vienādu platumu un `object-fit`.
- Darba lapas aizpildīšanas skriptu MI pirmajā reizē palaida ar `/tmp/...` ceļu Python koda iekšienē; Windows Python šo ceļu nesaprata, un dokuments tika saglabāts bez jaunajām vērtībām, lai gan skripts ziņoja "saglabāts". Pamanīju, pārbaudot dokumenta tekstu pēc saglabāšanas; izlabots ar Windows ceļu (`cygpath -w`).

## Labojums pēc pārbaudes: iziešana no beigušās spēles

**Uzvedne:** "Pārbaudīju aplikāciju darbībā un konstatēju problēmu: beidzoties spēlei dalībnieki redz statistiku, bet nevar iziet no pabeigtās sesijas un pieslēgties jaunai spēlei. … Jautā man precizējumus pirms veic izmaiņas. Piedāvā vismaz divus risinājumu variantus." MI parādīja cēloni kodā un piedāvāja 3 variantus (A: divas pogas, B: koda lauks gala ekrānā, C: automātiska aizmiršana); izvēlēts A + pārlādējot rādīt koda ievadi ar saiti uz rezultātiem.

**Rezultāts:** Gala statistikā pogas "Pievienoties jaunai spēlei" (vārds saglabāts, kods tukšs) un "Iziet" ("Paldies par spēli!"). Abas dzēš spēli tikai pārlūkā (localStorage) un pārslēdz Socket.IO savienojumu; datubāzē nekas netiek dzēsts. Ja saglabātā spēle jau beigusies, serveris dalībnieku atpakaļ nelaiž, un pārlūks rāda koda ievadi ar saiti uz rezultātiem.

**MI kļūda:** 10. posmā MI apzināti ļāva atgriezties beigušā spēlē ("atgriezies redz gala rezultātus") un to pat pārbaudīja testā, bet nepadomāja, kā dalībnieks pēc tam pievienosies **nākamajai** spēlei: pārlūks viņu vienmēr atgrieza vecajā, un ekrānā nebija ne koda lauka, ne pogas. Testi to nepamanīja, jo pārbaudīja tikai vienu spēli. Pamanīja lietotājs, spēlējot vairākas spēles pēc kārtas. Izlabots kā aprakstīts; tests `parbaude-kartas.mjs` tagad pārbauda, ka pēc beigām var ievadīt citu kodu.

## Labojumi pēc pārbaudes: taimeris 5–20 s, tēmas dzēšana, 2 s pauze, ātrā pāreja

**Uzvedne:** "Veic 4 labojumus viktorīnu platformā. Vispirms izlasi CLAUDE.md, docs/TEHNISKAIS_APRAKSTS.md un skarto kodu, tad parādi īsu plānu ar maināmajiem failiem un pagaidi manu apstiprinājumu. … 1. Atbildes laiks 5–20 s … 2. Tēmas dzēšana … 3. 2 sekunžu pauze kārtas sākumā … 4. Ātrā pāreja, kad visi atbildējuši … Izveido vienu atkārtoti palaižamu SQL migrācijas failu … Nekad nepalaid db:seed produkcijā … Katram labojumam atsevišķs commit … Nepalaid git push." MI parādīja plānu un uzdeva 3 jautājumus (vai drīkst izveidot Neon zaru `testi`; vai "nebeigta spēle" ir jebkura ar statusu ≠ `beigusies`; vai poga "Dzēst" tikai tēmas skatā). Lietotājs apstiprināja visus.

**Rezultāts:**
- Taimeris 5–20 s (formā, zod, `schema.sql`, MI uzvednē); 4 un 21 tiek noraidīti, 5 un 20 pieņemti (vienībtests un HTTP pārbaude).
- Tēmas dzēšana ar apstiprinājumu "Vai tiešām vēlies dzēst?". Nespēlētu tēmu izdzēš, tēmu nebeigtā spēlē nedzēš, tēmu, kas bija tikai beigušās spēlēs, paslēpj (`temas.dzesta_laiks`). Paslēptā tēma nav bibliotēkā, spēles izveidē un MCP tēmu/jautājumu rīkos, vecie rezultāti paliek, nosaukumu var izmantot no jauna (daļējs unikālais indekss).
- Kārtas sākumā 2 s "Gatavojies!" (jauns notikums `gatavojies`), taimeris un `paradits_laiks` sākas pēc pauzes.
- Ja visi tiešsaistē esošie dalībnieki atbildējuši, pareizā atbilde nāk ~0,5 s pēc pēdējās atbildes; tieši vienu reizi, tikai pēc tam, kad visas atbildes ir datubāzē.
- Migrācija `src/db/migracija-2026-12.sql` (`npm run db:migracija`), pārbaudīta testa zarā divreiz pēc kārtas. Jaunas integrācijas pārbaudes: `parbaude-dzesana.mjs` (30), `parbaude-pauze.mjs` (17), `parbaude-atra-pareja.mjs` (18); esošās pārbaudes un 32 vienībtesti izdodas.

**MI kļūdas:**
- Lokālais `.env` norādīja uz Neon zaru `production`, un testa zara `testi` vairs nebija. Ja testus palaistu ar parasto `npm run dev`, tie rakstītu produkcijas datubāzē. MI to pamanīja pirms testiem (pārbaudot zaru sarakstu), ar lietotāja atļauju izveidoja zaru `testi`, un serveri testiem palaida ar `node --env-file=<fails ārpus repozitorija>`, lai savienojuma adrese nenonāktu repozitorijā.
- Lai apturētu testa serveri, MI vispirms mēģināja `taskkill /IM node.exe`, kas apturētu **visus** datora node procesus (arī lietotāja). Atļauju pārbaude to bloķēja; MI pārgāja uz procesa apturēšanu pēc porta (3124).
- 2. labojuma pārbaude ziņoja, ka paslēptā tēma joprojām ir spēles izveides sarakstā. Cēlonis bija testā: tas meklēja `value="18"`, bet tēmu id (18–21) sakrita ar taimera izvēlnes `<option value="18">`. Pamanīju, apskatot lapas HTML; tests tagad meklē `name="temas" value="…"`.
- Plānā MI nebija pamanījis, ka vadītāja panelī poga "Beigt spēli" kārtas laikā (tātad arī pauzē) ir paslēpta, tāpēc prasību "Beigt spēli pauzes laikā atceļ pirmo jautājumu" no saskarnes nevarētu izpildīt. Pamanīju, rakstot pauzes ekrānu `panelis.js`; poga tagad redzama arī kārtas laikā (serveris beigšanu jebkurā brīdī jau atbalstīja).
- Atkārtoti palaižot vecās pārbaudes, `parbaude-spele` un `parbaude-kartas` krita ar "Pārāk daudz nepareizu kodu", bet `parbaude-mcp` ar "testa zarā ir nebeigtas spēles". Koda kļūda tā nebija: iepriekšējās pārbaudes no vienas IP iztērēja nepareizo kodu limitu (40 / 10 min, atmiņā), un jaunie testi atstāja nebeigtas spēles. MI cēloni noskaidroja pēc kļūdas paziņojuma, nevis mainīja kodu; testa zarā spēles tika pabeigtas, serveris pārstartēts, un pārbaudes izdevās.
