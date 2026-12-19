# MCP servera pārbaude (T2, V4)

MCP adrese: **https://viktorinu-platforma.onrender.com/mcp**

Katram jautājumam vispirms nolasa gaidāmo atbildi lapā, tad jautā Claude. Ekrānuzņēmumā redzams jautājums, izsauktais rīks un atbilde. Faili: `docs/ekranuznemumi/1.png…5.png` (pēc T2 rindas numura).

## Sagatavošana

1. Dažas minūtes iepriekš atver https://viktorinu-platforma.onrender.com, lai serveris pamostas.
2. claude.ai → **Settings → Connectors → Add custom connector**: nosaukums `Viktorīna`, adrese `https://viktorinu-platforma.onrender.com/mcp`.
3. Jaunā sarunā ieslēdz savienotāju (rīku izvēlnē), lai Claude to var lietot.

## T2 tabula

Gaidāmās atbildes nolasītas 2026-12-19 no publicētās lapas; pārbaude Claude veikta tajā pašā dienā, visas 5 atbildes sakrita.

| Nr. | Jautājums Claude | Gaidāmā atbilde no lapas | Izsauktais rīks | Sakrīt |
|---|---|---|---|---|
| 1 | Kuras viktorīnu tēmas ir pieejamas un cik jautājumu katrā? | 8 tēmas (lapa `/temas`): Autotransports 17, Datorzinības 20, Kokteiļi 6, Latvijas daba un ģeogrāfija 12, Logotipi 0, Pasaules ģeogrāfija 12, Vēsture 12, Zinātne 12 | `temu_saraksts` | jā |
| 2 | Kurš bija SUPERMENS spēlē 482913 un cik punktu viņš ieguva? | Zibens, 7297 p. (lapa `/speles/1`); arī Ātrākais un Gudrākais | `viktorinas_rezultati` | jā |
| 3 | Kuri ir 3 grūtākie jautājumi? | Zinātne: "Kura ir lielākā planēta Saules sistēmā?" (40 %), "Kāds ir zelta ķīmiskais simbols?" (50 %), "Cik hromosomu pāru ir cilvēka šūnā?" (50 %) | `grutakie_jautajumi` | jā |
| 4 | Tas pats, kas 1. rindā, pēc datu maiņas lapā: lapā pievienota tēma "Latvijas mūzika", tad jautāts "Vai ir kāda jauna tēma?" | 9 tēmas, jaunā "Latvijas mūzika" ar 25 jautājumiem | `temu_saraksts` | jā |
| 5 | Kuri ir tēmas "Kosmosa ēdieni" jautājumi? | Claude pasaka, ka tādas tēmas nav | `temas_jautajumi` | jā |

## Ekrānuzņēmumi

- Katru jautājumu uzdod **jaunā sarunā** vai vienā sarunā pēc kārtas; svarīgi, lai attēlā būtu jautājums, rīka izsaukums (izvērs "Used temu_saraksts" u. c.) un atbilde.
- 4. rindai: lapā **Vadītājs** → **Tēmas** → **+ Jauna tēma** → saglabā; tad jautā vēlreiz. Ja vēlies, uzņem arī lapas attēlu ar jauno tēmu.
- Saglabā kā `1.png…5.png` mapē `docs/ekranuznemumi/`.
