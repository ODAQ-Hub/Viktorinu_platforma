# Viktorīnu platforma: tehniskais apraksts

Publicētā lapa: https://viktorinu-platforma.onrender.com · MCP: https://viktorinu-platforma.onrender.com/mcp

## 1. Mērķis un funkcijas

Tīmekļa lietotne viktorīnu vakariem. Vadītājs sagatavo tēmas ar jautājumiem (pats vai ar MI palīdzību) un vada reāllaika spēli līdz 15 dalībniekiem, kuri piedalās no saviem telefoniem. Tos pašus datus Claude var nolasīt caur MCP serveri.

| Loma | Ko var darīt |
|---|---|
| Ikviens | skatīt tēmu bibliotēku (meklēšana, kārtošana, atlase), tēmas jautājumus bez pareizajām atbildēm, beigušos spēļu rezultātus |
| Dalībnieks | pievienoties spēlei ar 6 ciparu kodu, balsot par tēmu, atbildēt uz jautājumiem, redzēt statistiku |
| Vadītājs (parole) | pievienot, labot un dzēst tēmas un jautājumus, ģenerēt jautājumus ar MI, izveidot spēli, sākt kārtas, beigt spēli |
| Claude (MCP) | tikai lasīt tēmas, jautājumus un rezultātus |

## 2. Arhitektūra

```
 Telefoni / dators (pārlūks)                   Claude (claude.ai, Claude Code)
   │  HTTP (EJS lapas)   │ Socket.IO                    │ MCP, Streamable HTTP
   ▼                     ▼                              ▼
┌──────────────────────────── Node.js (viens Render Web Service) ─────────────────────────┐
│ Express maršruti      Socket.IO istabas "spele:<id>"      /mcp (5 tikai lasīšanas rīki)  │
│ zod pārbaude          spēles dzinējs: servera taimeris,    │                             │
│ vadītāja sesija       punkti, statistika                   │                             │
│ MI ģenerēšana ──► Claude API (tikai no servera)            │                             │
└───────────┬─────────────────────────────────────────────────┼─────────────────────────────┘
            │ DATABASE_URL (īpašnieks)                        │ DATABASE_URL_READONLY (tikai SELECT)
            ▼                                                 ▼
                         Neon Postgres (viena datubāze)
```

Lapas veido serveris (EJS); pārlūka JavaScript ir neliels un tikai spēles skatiem (`public/js/`). Spēles stāvoklis (pašreizējais jautājums, taimeris) ir servera atmiņā, bet visi rezultāti uzreiz tiek ierakstīti datubāzē, tāpēc pēc servera pārstartēšanas kārtu var turpināt.

## 3. Tehnoloģijas

| Joma | Izvēle | Kāpēc |
|---|---|---|
| Serveris | Node.js 20+, Express 5, ESM | viena valoda serverī un pārlūkā |
| Lapas | EJS, servera veidotas | vienkārši, strādā bez ietvara, ātri telefonā |
| Reāllaiks | Socket.IO 4 | istabas, automātiska atjaunošanās pēc savienojuma pārrāvuma |
| Datubāze | Neon Postgres, `pg` | Render diskā faili pazūd, tāpēc SQLite nederētu |
| Pārbaude | zod 4 | viena shēma, latviski paziņojumi |
| MI | `@anthropic-ai/sdk`, modelis `claude-opus-5-5`, `effort: low`, strukturēta izvade | JSON shēmai atbilstoša atbilde |
| MCP | `@modelcontextprotocol/sdk`, Streamable HTTP | oficiālais SDK, tajā pašā serverī |
| Publicēšana | Render (Blueprint `render.yaml`) | viens Web Service, automātiska publicēšana pēc `git push` |

## 4. Mapju struktūra

```
src/
  server.js           Express + Socket.IO + /mcp palaišana, drošības galvenes, /veseliba
  db/                 pool.js (SSL), schema.sql, seed.sql, migrate.js, migracija-2026-12.sql,
                      lasitajs.js (tikai lasīšanas lietotāja izveide), lasitajsPool.js
  drosiba/sesija.js   parakstīta vadītāja sesija, paroles mēģinājumu limits
  routes/             temas.js, vaditajs.js, mi.js, speles.js, ieeja.js
  validacija/         zod shēmas (temas.js, speles.js) ar latviskiem paziņojumiem
  mi/generet.js       Claude API izsaukums, uzvedne, JSON shēma, limits 20/h
  spele/              socket.js (notikumi), telpa.js (pievienošanās, balsis), dzinejs.js (kārtas gaita),
                      punkti.js (tīras funkcijas), statistika.js (reitingi, nominācijas)
  mcp/                serveris.js (rīku reģistrācija, /mcp), riki.js (vaicājumi un teksti)
  views/              EJS skati
public/               css/stils.css, js/dalibnieks.js, js/panelis.js, js/statistika.js
test/                 vienībtesti (node --test)
scripts/              integrācijas pārbaudes un ekrānuzņēmumu skripti
```

## 5. Datu modelis

| Tabula | Galvenie lauki | Ierobežojumi |
|---|---|---|
| `temas` | nosaukums, apraksts, izveidota, dzesta_laiks | nosaukums 2–100 rakstzīmes, unikāls neatkarīgi no reģistra starp aktīvajām tēmām (daļējs indekss `WHERE dzesta_laiks IS NULL`); `dzesta_laiks` = paslēpta tēma |
| `jautajumi` | tema_id, teksts, veids, attela_url, gruti, avots | → temas CASCADE; veids `teksts`/`teksts_attels`/`foto`; grūtība 1–3; avots `MI`/`manuali` |
| `atbildes` | jautajums_id, teksts, ir_pareiza, seciba | → jautajumi CASCADE; seciba 1–4; unikāls indekss: viena pareizā atbilde |
| `speles` | kods, statuss, taimeris_s, jautajumu_skaits, koda_deriguma_beigas | kods 6 cipari, unikāls; statuss `gaida`/`notiek`/`beigusies`; taimeris 5–20; jautājumi 10–12 |
| `speles_temas` | spele_id, tema_id | 4 tēmas spēlē |
| `kartas` | spele_id, tema_id, nr, statuss, sakums, beigas | nr 1–4; → temas RESTRICT (nospēlētu tēmu neizdzēš, bet paslēpj) |
| `kartas_jautajumi` | karta_id, jautajums_id, seciba, paradits_laiks | jautājumu secība un izsūtīšanas laiks |
| `dalibnieki` | spele_id, vards, pievienojies | vārds 3–20 rakstzīmes, unikāls spēlē neatkarīgi no reģistra |
| `balsis` | dalibnieks_id, karta_nr, tema_id | viena balss uz kārtu |
| `atbildes_speletaju` | karta_id, dalibnieks_id, jautajums_id, atbilde_id, reakcija_ms, pareiza, punkti | UNIQUE(karta_id, dalibnieks_id, jautajums_id): atbildēt var vienreiz |

Svarīgākie noteikumi ir arī datubāzē (CHECK, UNIQUE, ārējās atslēgas), ne tikai kodā. `schema.sql` veido tabulas tikai tad, ja to nav, tāpēc esošai datubāzei izmaiņas ir `src/db/migracija-2026-12.sql` (`npm run db:migracija`, drīkst palaist atkārtoti): taimera ierobežojums 5–20 un `temas.dzesta_laiks` ar jauno unikālo indeksu. Sākumdati (`npm run db:seed`): 4 tēmas × 12 jautājumi ar 4 atbildēm un viena nospēlēta demo spēle (kods 482913, 6 izdomāti dalībnieki).

## 6. Maršruti un notikumi

**HTTP**

| Adrese | Kas | Piekļuve |
|---|---|---|
| `GET /` | sākumlapa: pievienošanās ar kodu, saite uz tēmām | publiska |
| `GET /temas`, `GET /temas/:id` | tēmu bibliotēka (`q`, `kartot`, `gatavas`), viena tēma | publiska (pareizās atbildes redz tikai vadītājs) |
| `GET /join?kods=…` | dalībnieka spēles lapa | publiska |
| `GET /speles/:id` | spēles rezultāti (kods redzams tikai beigušai spēlei) | publiska |
| `GET/POST /vaditajs/ieiet`, `POST /iziet` | pieteikšanās ar paroli, iziešana | publiska |
| `/vaditajs/temas/…`, `/vaditajs/jautajumi/…` | tēmu un jautājumu formas | vadītājs |
| `GET/POST /vaditajs/temas/:id/dzest` | tēmas dzēšanas apstiprinājums / dzēšana vai paslēpšana | vadītājs |
| `/vaditajs/temas/:id/mi`, `…/mi/saglabat` | MI pieprasījums, melnraksts, saglabāšana | vadītājs |
| `/vaditajs/speles`, `/vaditajs/speles/:id`, `…/derigums` | spēļu saraksts un izveide, vadītāja panelis, koda derīgums | vadītājs |
| `POST /mcp` | MCP serveris | publiska, tikai lasīšana |
| `GET /veseliba` | Render veselības pārbaude (serveris + datubāze) | publiska |

**Socket.IO** (katrai spēlei istaba `spele:<id>`)

| Notikums | Virziens | Saturs |
|---|---|---|
| `pievienoties` | dalībnieks → serveris | kods, vārds (atkārtoti ar to pašu vārdu: atgriešanās spēlē) |
| `telpa:atjaunota` | serveris → istaba | dalībnieki, tēmas ar balsīm, statuss |
| `balsot` | dalībnieks → serveris | tēmas id (var mainīt līdz kārtas sākumam) |
| `sakt`, `nakama_karta`, `beigt` | vadītājs → serveris | pārbauda vadītāja sesijas sīkdatni |
| `gatavojies` | serveris → istaba | kārtas sākumā: kārtas nr, tēma, atlikušās pauzes ms (2 s pirms 1. jautājuma) |
| `jautajums` | serveris → istaba | nr, teksts, 4 atbilžu teksti sajauktā secībā, taimeris. **Bez pareizās atbildes** |
| `atbildet` | dalībnieks → serveris | jautājuma nr un izvēles indekss 0–3; atbilde: tikai "pieņemts" |
| `atbilzu_skaits` | serveris → istaba | cik jau atbildējuši |
| `pareiza_atbilde` | serveris → istaba | pēc taimera vai ~0,5 s pēc tam, kad atbildējuši visi tiešsaistē esošie: pareizā, atbilžu sadalījums, katra dalībnieka rezultāts |
| `statistika` | serveris → istaba | kārtas reitings un nominācijas; spēles beigās arī kopējais |

## 7. Spēles gaita

```
gaida ──"Sākt"──► kārta notiek ──(10–12 jautājumi)──► kārtas statistika ──"Nākamā kārta"──► balsošana ──"Sākt"──► …
   │                    │                                     │
   └────────────────────┴──────────── "Beigt spēli" ──────────┴──► beigusies (arī automātiski pēc 4. kārtas)
```

1. Vadītājs izveido spēli: 4 tēmas, taimeris 5–20 s (noklusējumā 15 s), 10–12 jautājumi, koda derīgums 1–24 h (noklusējumā 3 h).
2. Dalībnieki pievienojas ar kodu un balso. "Sākt" izvēlas tēmu ar visvairāk balsīm; neizšķirtu izšķir vadītājs.
3. Serveris izvēlas nejaušus tēmas jautājumus un sajauc atbilžu secību. Visi 2 s redz **"Gatavojies!"** (notikums `gatavojies`, fāze `gatavojas`); tikai tad 1. jautājums tiek izsūtīts visiem vienlaikus. Pauze ir katras kārtas sākumā (arī pēc "Turpināt kārtu"), bet ne starp jautājumiem. Otrs "Sākt" klikšķis tiek noraidīts, jo kārta jau ir aktīva; "Beigt spēli" pauzē notīra taimeri, tāpēc jautājums netiek izsūtīts; kas pauzē atjauno savienojumu, saņem `gatavojies`.
4. **Pulkstenis ir tikai serverī**: jautājums tiek izsūtīts visiem, izsūtīšanas laiks (`paradits_laiks`) tiek ierakstīts datubāzē, pēc T + 300 ms (tīkla aizture) serveris izsūta pareizo atbildi, 3 s to rāda un sūta nākamo jautājumu.
5. **Ātrā pāreja**: ja visi tiešsaistē esošie dalībnieki (unikāli dalībnieki no `tiessaiste` kartes, nevis savienojumi; vadītājs neskaitās) jau atbildējuši, pareizā atbilde tiek izsūtīta ~0,5 s pēc pēdējās saglabātās atbildes. Pārbaude notiek pēc katras saglabātas atbildes un pēc atvienošanās; pēc 0,5 s nosacījumu pārbauda vēlreiz (kāds varēja pievienoties). Ja tiešsaistē nav neviena, gaida taimeri. Lai pareizā atbilde tiktu izsūtīta **tieši vienu reizi**, katram jautājumam ir sava zīme (`st.zime`), un fāze uz `pareiza` mainās sinhroni pirms jebkura `await`, tāpēc otrs izsaukums (taimeris vai ātrā pāreja) neko nedara, un vecs taimeris nevar ietekmēt nākamo jautājumu. Pirms izsūtīšanas serveris nogaida visas vēl nepabeigtās atbilžu saglabāšanas (`Promise.allSettled`), tāpēc rezultātos ir tikai datubāzē saglabātās atbildes.
6. Reakcijas laiks = servera saņemšanas laiks − izsūtīšanas laiks. Pārlūka pulkstenim nav nozīmes, tāpēc to nevar "pievilt".
7. Ja savienojums pazūd, pārlūks atceras vārdu (`localStorage`) un Socket.IO pievienojas no jauna; serveris nosūta pašreizējo jautājumu vai statistiku.
   Ja saglabātā spēle jau beigusies, serveris atbild `beigusies` un dalībnieku istabā nepievieno: pārlūks spēli aizmirst un rāda koda ievadi ar saiti uz rezultātiem. Gala statistikā ir pogas "Pievienoties jaunai spēlei" un "Iziet", kas dzēš spēli tikai pārlūkā (datubāzē rezultāti paliek statistikai un MCP).
8. Ja serveris pārstartējas kārtas vidū, vadītājs nospiež "Sākt" un kārta turpinās no nākamā neparādītā jautājuma.

## 8. Punkti un statistika

- Pareiza atbilde: `P = round(500 + 500 × (1 − t/T))` (500–1000 punkti), kur t ir reakcijas laiks, T izvēlētais taimeris ms (arī tad, ja pareizā atbilde parādīta agrāk, jo visi atbildējuši). Nepareiza vai neiesniegta: 0.
- **Reitings**: punktu summa; neizšķirta gadījumā mazāks kopējais laiks. Neatbildēts jautājums skaitās kā viss T, citādi neatbildēšana būtu izdevīga.
- **SUPERMENS**: reitinga 1. vieta (ja punkti > 0).
- **Ātrākais**: mazākais vidējais reakcijas laiks neatkarīgi no pareizuma; jābūt atbildētiem vismaz pusei jautājumu.
- **Gudrākais**: visvairāk pareizo atbilžu; neizšķirts → dalīts tituls.
- Katrai kārtai sava statistika, spēles beigās arī kopējais reitings. Aprēķins ir tīrās funkcijās `src/spele/punkti.js` (vienībtesti) un `src/spele/statistika.js`, ko izmanto gan lietotne, gan MCP.

## 9. MI ģenerēšana

1. Vadītājs tēmas lapā nospiež "Ģenerēt ar MI", izvēlas skaitu (līdz 10) un grūtību.
2. Serveris izsauc Claude API (`claude-opus-5-5`, `output_config.effort: "low"`, `output_config.format` ar JSON shēmu: `{ teksts, atbildes[4], pareizas_indekss 0–3, paskaidrojums }`). Uzvednē: latviski, pārbaudāmi fakti, viena nepārprotami pareiza atbilde, ticamas nepareizās; tiek iedoti tēmas esošie jautājumi, lai tos neatkārtotu.
3. Pirms satura lasīšanas pārbauda `stop_reason` (`refusal`, `max_tokens`, cits): katram gadījumam saprotams latvisks paziņojums.
4. JSON vēlreiz pārbauda ar zod; nederīgi jautājumi tiek atmesti, un atbilžu secība tiek sajaukta (lai pareizā nebūtu vienmēr vienā vietā).
5. Vadītājs redz **melnrakstu**, var labot un atzīmēt, kurus saglabāt. Tikai tad jautājumi tiek saglabāti ar `avots = 'MI'`.
6. Limits: 20 izsaukumi stundā (lapā redzams atlikums). API atslēga ir tikai serverī.

## 10. MCP serveris

`POST /mcp`, Streamable HTTP bezstāvokļa režīmā (katram pieprasījumam savs serveris un transports). Visiem rīkiem latvisks apraksts ar "Lieto, kad…", anotācijas `readOnlyHint: true`, `destructiveHint: false`; ja nekas nav atrasts, rīks to pasaka un, ja iespējams, piedāvā līdzīgus variantus.

| Rīks | Ievade | Atgriež |
|---|---|---|
| `temu_saraksts` | `meklet?` | tēmas, jautājumu skaits, cik reizes spēlēta |
| `temas_jautajumi` | `tema` (id vai nosaukums), `gruti?` | jautājumi ar 4 atbildēm un pareizo |
| `viktorinas_rezultati` | `kods?`, `datums?` | kārtu un kopējais reitings, nominācijas |
| `dalibnieka_statistika` | `vards`, `kods?` | spēles, punkti, vieta, pareizo īpatsvars, vidējais laiks |
| `grutakie_jautajumi` | `tema?`, `limits`, `minAtbildes` | jautājumi ar zemāko pareizo īpatsvaru |

Aizsardzība:
- Rīki izmanto `DATABASE_URL_READONLY`: datubāzes lietotājs `viktorina_lasitajs` ar **tikai SELECT** tiesībām un `default_transaction_read_only = on`, vaicājuma limits 5 s. Skripts `npm run db:lasitajs` to izveido un pārbauda, ka INSERT/DELETE/CREATE tiek noraidīti pat skaidri atvērtā READ WRITE transakcijā.
- Pareizās atbildes netiek rādītas tēmām, kas iekļautas vēl nebeigtā spēlē, un nebeigušās spēles kods netiek izpausts: caur Claude nevar noskaidrot atbildes spēles laikā.
- Paslēptās (dzēstās) tēmas `temu_saraksts`, `temas_jautajumi` un `grutakie_jautajumi` nerāda; rezultātu rīki vecās spēles rāda kā līdz šim.
- Limits 120 pieprasījumi minūtē no vienas IP adreses.

## 11. Drošība

| Prasība | Risinājums |
|---|---|
| Noslēpumi | tikai vides mainīgajos (`DATABASE_URL`, `DATABASE_URL_READONLY`, `ANTHROPIC_API_KEY`, `VADITAJA_PAROLE`, `SESIJAS_ATSLEGA`); `.env` ir `.gitignore`, repozitorijā tikai `.env.example`. Startā žurnālā redzams tikai "jā/nē", vai mainīgais iestatīts |
| Vadītāja sesija | parole salīdzināta ar `timingSafeEqual`; HMAC parakstīta `httpOnly`, `SameSite=Strict`, `Secure` (https) sīkdatne, 12 h; 5 nepareizi mēģinājumi 15 min → bloķēšana. Visas `/vaditajs` lapas un Socket.IO vadītāja notikumi pārbauda sesiju |
| Pareizā atbilde | `jautajums` notikums satur tikai atbilžu tekstus sajauktā secībā; pareizā tiek izsūtīta tikai pēc taimera vai kad atbildējuši visi tiešsaistē esošie dalībnieki (tad jaunas atbildes vairs netiek pieņemtas). Atbildes apstiprinājums nesatur ne pareizību, ne punktus |
| Tēmas dzēšana | tikai vadītāja sesija, tikai POST (sīkdatne `SameSite=Strict`), transakcija ar `FOR UPDATE`; spēles izveide tēmas bloķē ar `FOR SHARE`, tāpēc nevar vienlaikus izveidot spēli ar dzēšamu tēmu |
| Krāpšanās | taimeris un reakcijas laiks tikai serverī; viena atbilde (UNIQUE datubāzē); nepareizu kodu limits (40 / 10 min no IP: klasē visi var būt aiz vienas IP) |
| XSS | EJS `<%= %>` aizstāj HTML rakstzīmes; pārlūka JS lieto tikai `textContent` |
| Citas | `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`; SSL `verify-full` uz Neon; parametrizēti SQL vaicājumi; MI limits 20/h |
| Privātums | dati ir izdomāti; dalībniekiem iesaka segvārdu (redzams katras lapas kājenē) |

## 12. Datu pārbaude

Serveris (zod un datubāzes ierobežojumi) noraida un parāda latvisku paziņojumu, ja:
- vārds īsāks par 3 vai garāks par 20 rakstzīmēm, vai jau aizņemts šajā spēlē;
- kods nepareizs vai beidzies; spēlē jau 15 dalībnieki;
- jautājumam nav tieši 4 atbilžu un 1 pareizās (sk. `docs/ekranuznemumi/lietotne/forma-kludas.png`);
- taimeris ārpus 5–20 s, jautājumu skaits ārpus 10–12, nav izvēlētas tieši 4 tēmas;
- tēmā ir mazāk jautājumu nekā spēles jautājumu skaits;
- dzēšamā tēma ir iekļauta spēlē, kas vēl nav beigusies.

## 13. Testēšana

- `npm test`: 32 vienībtesti (punkti, reitings, nominācijas, sesija, zod shēmas ar taimera robežām 5/20 un 4/21, MI atbildes pārbaude).
- `scripts/parbaude-*.mjs`: integrācijas pārbaudes ar īstiem Socket.IO un MCP klientiem pret Neon testa zaru `testi` (uzgaidāmā telpa, viena kārta, 4 kārtas, MCP ar 28 pārbaudēm, arī tas, ka spēles laikā atbildes ir paslēptas). Decembra labojumiem: `parbaude-dzesana.mjs` (atcelšana, nespēlēta, nospēlēta, nebeigtā spēlē, bez sesijas, paslēptā tēma visur), `parbaude-pauze.mjs` (2 s pauze, dubults "Sākt", atgriešanās un "Beigt" pauzē), `parbaude-atra-pareja.mjs` (visi atbild, viens neatbild, atvienojas, divi vienlaikus, pēdējā atbilde reizē ar taimeri, neviena tiešsaistē). Testu skripti, kas lieto datubāzi, palaižami ar `node --env-file=<testa .env>`.
- `scripts/ekrans-*.mjs`: ekrānuzņēmumi ar headless Edge telefona (390×844) un datora izmērā; katrs posms pārbaudīts arī vizuāli.

## 14. Publicēšana

Render Blueprint (`render.yaml`): `npm install`, `npm start`, veselības pārbaude `/veseliba`. Vides mainīgos ievada Render panelī. Pēc `git push` uz `main` Render publicē automātiski. Bezmaksas serviss pēc 15 min bez apmeklētājiem iemieg; pirmā atvēršana ilgst ~30–50 s, tāpēc pirms spēles lapu vajag atvērt laikus.

## 15. Ierobežojumi un iespējamie uzlabojumi

- Spēles gaita ir viena servera atmiņā: vairākiem serveriem vajadzētu Socket.IO Redis adapteri.
- MI limits un paroles mēģinājumu skaitītājs ir atmiņā un pēc pārstartēšanas sākas no jauna.
- Ir viens vadītājs ar kopīgu paroli; vairākiem vadītājiem vajadzētu lietotāju kontus.
- Jautājumu attēli tiek norādīti kā saite, nevis augšupielādēti.
