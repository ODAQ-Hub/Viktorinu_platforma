-- Sākumdati: 4 tēmas × 12 jautājumi ar 4 atbildēm + viena nospēlēta demo spēle.
-- UZMANĪBU: fails vispirms IZDZĒŠ visus esošos datus (TRUNCATE) un ieraksta tos no jauna.
-- Dalībnieku vārdi un spēles rezultāti ir izdomāti.

TRUNCATE temas, speles RESTART IDENTITY CASCADE;

-- ---------- Tēmas ----------
INSERT INTO temas (id, nosaukums, apraksts) VALUES
  (1, 'Latvijas daba un ģeogrāfija', 'Upes, ezeri, kalni, pilsētas un nacionālie simboli.'),
  (2, 'Pasaules ģeogrāfija', 'Valstis, galvaspilsētas, okeāni un dabas rekordi.'),
  (3, 'Zinātne', 'Fizika, ķīmija, bioloģija un astronomija.'),
  (4, 'Vēsture', 'Latvijas un pasaules vēstures notikumi un personības.');

-- ---------- Jautājumi ----------
INSERT INTO jautajumi (id, tema_id, teksts, gruti) VALUES
  -- 1. Latvijas daba un ģeogrāfija
  (1,  1, 'Kura ir garākā upe, kas visā garumā tek tikai pa Latvijas teritoriju?', 2),
  (2,  1, 'Kurš ir Latvijas augstākais kalns?', 1),
  (3,  1, 'Kurš ir Latvijas lielākais ezers pēc platības?', 2),
  (4,  1, 'Kurš ir Latvijas dziļākais ezers?', 2),
  (5,  1, 'Cik Latvijas vēsturiskās zemes nosaka Latvijas vēsturisko zemju likums?', 2),
  (6,  1, 'Kurš putns ir Latvijas nacionālais putns?', 1),
  (7,  1, 'Kurš zieds ir Latvijas nacionālais zieds?', 1),
  (8,  1, 'Kurā pilsētā atrodas Ventas rumba?', 1),
  (9,  1, 'Ar cik valstīm Latvijai ir sauszemes robeža?', 2),
  (10, 1, 'Kura ir Latvijas otrā lielākā pilsēta pēc iedzīvotāju skaita?', 1),
  (11, 1, 'Kurā novadā atrodas Rundāles pils?', 2),
  (12, 1, 'Kurš ir Latvijas pirmais nacionālais parks, dibināts 1973. gadā?', 2),
  -- 2. Pasaules ģeogrāfija
  (13, 2, 'Kura pilsēta ir Austrālijas galvaspilsēta?', 1),
  (14, 2, 'Kurš ir lielākais okeāns pasaulē?', 1),
  (15, 2, 'Kura ir augstākā virsotne pasaulē virs jūras līmeņa?', 1),
  (16, 2, 'Kurš ir lielākais karstais tuksnesis pasaulē?', 1),
  (17, 2, 'Kura pilsēta ir Kanādas galvaspilsēta?', 1),
  (18, 2, 'Kurā valstī atrodas inku pilsēta Maču Pikču?', 1),
  (19, 2, 'Kura ir lielākā valsts pasaulē pēc platības?', 1),
  (20, 2, 'Kurš ir dziļākais ezers pasaulē?', 2),
  (21, 2, 'Kurš jūras šaurums atdala Eiropu no Āfrikas?', 2),
  (22, 2, 'Kura pilsēta ir Turcijas galvaspilsēta?', 2),
  (23, 2, 'Kurā valstī pēc ANO datiem kopš 2023. gada ir visvairāk iedzīvotāju?', 2),
  (24, 2, 'Kurš ir augstākais ūdenskritums pasaulē?', 3),
  -- 3. Zinātne
  (25, 3, 'Kāds ir zelta ķīmiskais simbols?', 1),
  (26, 3, 'Kura planēta atrodas vistuvāk Saulei?', 1),
  (27, 3, 'Cik hromosomu pāru ir cilvēka šūnā?', 2),
  (28, 3, 'Cik grādos pēc Celsija vārās ūdens normālā atmosfēras spiedienā?', 1),
  (29, 3, 'Kurš zinātnieks izveidoja vispārīgo relativitātes teoriju?', 1),
  (30, 3, 'Kura gāze veido lielāko daļu Zemes atmosfēras?', 2),
  (31, 3, 'Kura ir lielākā planēta Saules sistēmā?', 1),
  (32, 3, 'Cik liels aptuveni ir gaismas ātrums vakuumā?', 2),
  (33, 3, 'Kuru šūnas daļu bieži sauc par šūnas spēkstaciju?', 2),
  (34, 3, 'Kuram ķīmiskajam elementam ir atomnumurs 1?', 1),
  (35, 3, 'Kurš 1928. gadā atklāja penicilīnu?', 2),
  (36, 3, 'Kāda ir elektriskās pretestības mērvienība SI sistēmā?', 2),
  -- 4. Vēsture
  (37, 4, 'Kurā gadā tika proklamēta Latvijas Republika?', 1),
  (38, 4, 'Kurā gadā tika pieņemta deklarācija par Latvijas neatkarības atjaunošanu (4. maijs)?', 2),
  (39, 4, 'Kurā gadā Latvija iestājās Eiropas Savienībā?', 1),
  (40, 4, 'Kurā gadā notika Baltijas ceļš?', 2),
  (41, 4, 'Kurš bija pirmais cilvēks kosmosā?', 1),
  (42, 4, 'Kurā gadā krita Berlīnes mūris?', 1),
  (43, 4, 'Kurš pirmais izkāpa uz Mēness virsmas?', 1),
  (44, 4, 'Kurš bija pirmais Latvijas Valsts prezidents?', 2),
  (45, 4, 'Kurā gadā sākās Pirmais pasaules karš?', 1),
  (46, 4, 'Kurā gadā Kristofora Kolumba ekspedīcija sasniedza Ameriku?', 1),
  (47, 4, 'Kurš gads tradicionāli tiek uzskatīts par Rīgas dibināšanas gadu?', 2),
  (48, 4, 'Kurā gadā tika pieņemta Latvijas Republikas Satversme?', 2);

-- ---------- Atbildes (jautajums_id, seciba, teksts, ir_pareiza) ----------
INSERT INTO atbildes (jautajums_id, seciba, teksts, ir_pareiza) VALUES
  (1, 1, 'Daugava', false), (1, 2, 'Gauja', true), (1, 3, 'Venta', false), (1, 4, 'Lielupe', false),
  (2, 1, 'Gaiziņkalns', true), (2, 2, 'Lielais Liepukalns', false), (2, 3, 'Dzierkaļu kalns', false), (2, 4, 'Zilaiskalns', false),
  (3, 1, 'Rāzna', false), (3, 2, 'Burtnieks', false), (3, 3, 'Lubāns', true), (3, 4, 'Engures ezers', false),
  (4, 1, 'Rāzna', false), (4, 2, 'Lubāns', false), (4, 3, 'Usmas ezers', false), (4, 4, 'Drīdzis', true),
  (5, 1, '4', false), (5, 2, '5', true), (5, 3, '3', false), (5, 4, '6', false),
  (6, 1, 'Baltais stārķis', false), (6, 2, 'Lakstīgala', false), (6, 3, 'Baltā cielava', true), (6, 4, 'Lielā zīlīte', false),
  (7, 1, 'Pīpene', true), (7, 2, 'Rudzupuķe', false), (7, 3, 'Magone', false), (7, 4, 'Margrietiņa', false),
  (8, 1, 'Ventspilī', false), (8, 2, 'Talsos', false), (8, 3, 'Saldū', false), (8, 4, 'Kuldīgā', true),
  (9, 1, '3', false), (9, 2, '4', true), (9, 3, '5', false), (9, 4, '2', false),
  (10, 1, 'Liepāja', false), (10, 2, 'Jelgava', false), (10, 3, 'Daugavpils', true), (10, 4, 'Jūrmala', false),
  (11, 1, 'Bauskas novadā', true), (11, 2, 'Jelgavas novadā', false), (11, 3, 'Tukuma novadā', false), (11, 4, 'Siguldas novadā', false),
  (12, 1, 'Ķemeru nacionālais parks', false), (12, 2, 'Slīteres nacionālais parks', false), (12, 3, 'Rāznas nacionālais parks', false), (12, 4, 'Gaujas nacionālais parks', true),

  (13, 1, 'Sidneja', false), (13, 2, 'Kanbera', true), (13, 3, 'Melburna', false), (13, 4, 'Pērta', false),
  (14, 1, 'Klusais okeāns', true), (14, 2, 'Atlantijas okeāns', false), (14, 3, 'Indijas okeāns', false), (14, 4, 'Ziemeļu Ledus okeāns', false),
  (15, 1, 'K2', false), (15, 2, 'Kančendzanga', false), (15, 3, 'Everests', true), (15, 4, 'Makalu', false),
  (16, 1, 'Gobi', false), (16, 2, 'Kalahari', false), (16, 3, 'Atakama', false), (16, 4, 'Sahāra', true),
  (17, 1, 'Toronto', false), (17, 2, 'Otava', true), (17, 3, 'Monreāla', false), (17, 4, 'Vankūvera', false),
  (18, 1, 'Peru', true), (18, 2, 'Čīlē', false), (18, 3, 'Bolīvijā', false), (18, 4, 'Ekvadorā', false),
  (19, 1, 'Kanāda', false), (19, 2, 'Ķīna', false), (19, 3, 'Krievija', true), (19, 4, 'ASV', false),
  (20, 1, 'Tanganjikas ezers', false), (20, 2, 'Viktorijas ezers', false), (20, 3, 'Kaspijas jūra', false), (20, 4, 'Baikāls', true),
  (21, 1, 'Bosfors', false), (21, 2, 'Gibraltāra šaurums', true), (21, 3, 'Dardaneļi', false), (21, 4, 'Lamanšs', false),
  (22, 1, 'Ankara', true), (22, 2, 'Stambula', false), (22, 3, 'Izmira', false), (22, 4, 'Antalja', false),
  (23, 1, 'Ķīnā', false), (23, 2, 'ASV', false), (23, 3, 'Indijā', true), (23, 4, 'Indonēzijā', false),
  (24, 1, 'Niagāras ūdenskritums', false), (24, 2, 'Viktorijas ūdenskritums', false), (24, 3, 'Iguasu ūdenskritums', false), (24, 4, 'Andela ūdenskritums (Salto Ángel)', true),

  (25, 1, 'Ag', false), (25, 2, 'Au', true), (25, 3, 'Zn', false), (25, 4, 'Go', false),
  (26, 1, 'Merkurs', true), (26, 2, 'Venēra', false), (26, 3, 'Marss', false), (26, 4, 'Zeme', false),
  (27, 1, '22', false), (27, 2, '24', false), (27, 3, '23', true), (27, 4, '46', false),
  (28, 1, '90 °C', false), (28, 2, '110 °C', false), (28, 3, '120 °C', false), (28, 4, '100 °C', true),
  (29, 1, 'Īzaks Ņūtons', false), (29, 2, 'Alberts Einšteins', true), (29, 3, 'Nīlss Bors', false), (29, 4, 'Makss Planks', false),
  (30, 1, 'Slāpeklis', true), (30, 2, 'Skābeklis', false), (30, 3, 'Argons', false), (30, 4, 'Oglekļa dioksīds', false),
  (31, 1, 'Saturns', false), (31, 2, 'Neptūns', false), (31, 3, 'Jupiters', true), (31, 4, 'Urāns', false),
  (32, 1, '30 000 km/s', false), (32, 2, '150 000 km/s', false), (32, 3, '3 000 000 km/s', false), (32, 4, '300 000 km/s', true),
  (33, 1, 'Ribosoma', false), (33, 2, 'Mitohondrijs', true), (33, 3, 'Šūnas kodols', false), (33, 4, 'Goldži komplekss', false),
  (34, 1, 'Ūdeņradis', true), (34, 2, 'Hēlijs', false), (34, 3, 'Ogleklis', false), (34, 4, 'Skābeklis', false),
  (35, 1, 'Luī Pastērs', false), (35, 2, 'Roberts Kohs', false), (35, 3, 'Aleksandrs Flemings', true), (35, 4, 'Marija Kirī', false),
  (36, 1, 'Volts', false), (36, 2, 'Ampērs', false), (36, 3, 'Vats', false), (36, 4, 'Oms', true),

  (37, 1, '1917', false), (37, 2, '1918', true), (37, 3, '1920', false), (37, 4, '1991', false),
  (38, 1, '1990', true), (38, 2, '1991', false), (38, 3, '1989', false), (38, 4, '1988', false),
  (39, 1, '2001', false), (39, 2, '2007', false), (39, 3, '2004', true), (39, 4, '1999', false),
  (40, 1, '1987', false), (40, 2, '1990', false), (40, 3, '1991', false), (40, 4, '1989', true),
  (41, 1, 'Nīls Ārmstrongs', false), (41, 2, 'Jurijs Gagarins', true), (41, 3, 'Aleksejs Leonovs', false), (41, 4, 'Džons Glens', false),
  (42, 1, '1989', true), (42, 2, '1991', false), (42, 3, '1985', false), (42, 4, '1990', false),
  (43, 1, 'Bazs Oldrins', false), (43, 2, 'Maikls Kolinss', false), (43, 3, 'Nīls Ārmstrongs', true), (43, 4, 'Jurijs Gagarins', false),
  (44, 1, 'Kārlis Ulmanis', false), (44, 2, 'Gustavs Zemgals', false), (44, 3, 'Alberts Kviesis', false), (44, 4, 'Jānis Čakste', true),
  (45, 1, '1912', false), (45, 2, '1914', true), (45, 3, '1916', false), (45, 4, '1918', false),
  (46, 1, '1492', true), (46, 2, '1488', false), (46, 3, '1498', false), (46, 4, '1519', false),
  (47, 1, '1158', false), (47, 2, '1282', false), (47, 3, '1201', true), (47, 4, '1221', false),
  (48, 1, '1918', false), (48, 2, '1920', false), (48, 3, '1934', false), (48, 4, '1922', true);

-- ---------- Demo spēle (jau nospēlēta, kods vairs nav derīgs) ----------
INSERT INTO speles (id, kods, statuss, taimeris_s, jautajumu_skaits, koda_deriguma_beigas, izveidota) VALUES
  (1, '482913', 'beigusies', 15, 10, '2026-12-10 21:00:00+02', '2026-12-10 18:00:00+02');

INSERT INTO speles_temas (spele_id, tema_id) VALUES (1, 1), (1, 2), (1, 3), (1, 4);

INSERT INTO dalibnieki (id, spele_id, vards, pievienojies) VALUES
  (1, 1, 'Zibens',  '2026-12-10 18:05:00+02'),
  (2, 1, 'Pūce',    '2026-12-10 18:05:20+02'),
  (3, 1, 'Komēta',  '2026-12-10 18:05:41+02'),
  (4, 1, 'Lācis',   '2026-12-10 18:06:02+02'),
  (5, 1, 'Vāvere',  '2026-12-10 18:06:30+02'),
  (6, 1, 'Ezītis',  '2026-12-10 18:07:12+02');

-- 1. kārtas balsojums: Zinātne 3, Vēsture 2, Pasaules ģeogrāfija 1
INSERT INTO balsis (dalibnieks_id, karta_nr, tema_id) VALUES
  (1, 1, 3), (2, 1, 3), (3, 1, 4), (4, 1, 3), (5, 1, 2), (6, 1, 4);

INSERT INTO kartas (id, spele_id, tema_id, nr, statuss, sakums, beigas) VALUES
  (1, 1, 3, 1, 'pabeigta', '2026-12-10 18:10:00+02', '2026-12-10 18:13:00+02');

-- 10 Zinātnes jautājumi, katrs parādīts ik pēc 18 s (15 s taimeris + 3 s pareizā atbilde)
INSERT INTO kartas_jautajumi (karta_id, jautajums_id, seciba, paradits_laiks)
SELECT 1, 24 + n, n, timestamptz '2026-12-10 18:10:00+02' + (n - 1) * interval '18 seconds'
FROM generate_series(1, 10) AS n;

-- Dalībnieku atbildes ģenerētas deterministiski: dažiem bieži pareizi, citiem retāk,
-- daži jautājumi palikuši neatbildēti. Punkti: round(500 + 500 * (1 - t / T)), T = 15000 ms.
INSERT INTO atbildes_speletaju (karta_id, dalibnieks_id, jautajums_id, atbilde_id, reakcija_ms, pareiza, punkti)
SELECT 1, v.dalibnieks_id, v.jautajums_id,
       CASE WHEN v.pareiza THEN pa.id ELSE na.id END,
       v.reakcija_ms,
       v.pareiza,
       CASE WHEN v.pareiza THEN round(500 + 500 * (1 - v.reakcija_ms / 15000.0))::int ELSE 0 END
FROM (
  SELECT d.id AS dalibnieks_id,
         kj.jautajums_id,
         1500 + ((d.id * 977 + kj.seciba * 613) % 12000) AS reakcija_ms,
         ((d.id * 7 + kj.seciba * 5) % 10) < (9 - d.id) AS pareiza
  FROM dalibnieki d
  CROSS JOIN kartas_jautajumi kj
  WHERE d.spele_id = 1 AND kj.karta_id = 1
    AND (d.id * 3 + kj.seciba) % 11 <> 0
) v
JOIN atbildes pa ON pa.jautajums_id = v.jautajums_id AND pa.ir_pareiza
JOIN LATERAL (
  SELECT id FROM atbildes
  WHERE jautajums_id = v.jautajums_id AND NOT ir_pareiza
  ORDER BY seciba LIMIT 1
) na ON true;

-- Identitātes skaitītāji turpinās pēc ievietotajiem id
SELECT setval(pg_get_serial_sequence('temas', 'id'), (SELECT max(id) FROM temas));
SELECT setval(pg_get_serial_sequence('jautajumi', 'id'), (SELECT max(id) FROM jautajumi));
SELECT setval(pg_get_serial_sequence('speles', 'id'), (SELECT max(id) FROM speles));
SELECT setval(pg_get_serial_sequence('kartas', 'id'), (SELECT max(id) FROM kartas));
SELECT setval(pg_get_serial_sequence('dalibnieki', 'id'), (SELECT max(id) FROM dalibnieki));
