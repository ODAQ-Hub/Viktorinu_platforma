# Viktorīnu platforma: lietotāja pamācība

Adrese: **https://viktorinu-platforma.onrender.com**

Lapa strādā telefonā un datorā. Ja lapa ilgāk nav atvērta, pirmā ielāde var ilgt līdz minūtei (bezmaksas serveris "pamostas"), tāpēc pirms spēles atver to laikus.

Visi dati ir izdomāti. Spēlē ieteicams lietot segvārdu, nevis īsto vārdu.

---

## Dalībniekam

### 1. Pievienojies spēlei

1. Atver saiti, ko iedeva vadītājs (`…/join?kods=123456`), vai sākumlapā ievadi 6 ciparu **spēles kodu**.
2. Ievadi **vārdu** (3–20 rakstzīmes). Ja tas jau aizņemts, izvēlies citu.
3. Ja kods ir nepareizs, beidzies vai spēlē jau ir 15 dalībnieki, lapa to pateiks.

### 2. Uzgaidāmā telpa un balsošana

![Uzgaidāmā telpa](ekranuznemumi/lietotne/uzgaidama-telpa.png)

- Redzi sveicienu, īsu instrukciju un pārējos spēlētājus.
- **Nobalso** par vienu no 4 tēmām, ko gribi spēlēt. Balsi vari mainīt, līdz vadītājs sāk kārtu. Spēlēs tēmu ar visvairāk balsīm.

### 3. Atbildi uz jautājumiem

![Jautājums ar taimeri](ekranuznemumi/lietotne/jautajums.png)

- Kārtas sākumā 2 sekundes redzams **"Gatavojies!"**, tad visiem reizē parādās pirmais jautājums.
- Augšā redzams, cik sekundes atlicis, un josla.
- Pieskaries vienai no 4 krāsainajām atbildēm. Atbildēt var **tikai vienu reizi**; parādīsies "TAVA IZVĒLE PIEŅEMTA".
- Kad laiks beidzies vai visi spēlētāji jau atbildējuši, 3 sekundes redzama pareizā atbilde un tavs rezultāts, tad nāk nākamais jautājums.
- **Punkti**: pareiza atbilde dod 500–1000 punktu: jo ātrāk, jo vairāk. Nepareiza vai neiesniegta: 0. Ja pareizā atbilde parādās agrāk (visi atbildējuši), punkti tiek skaitīti tāpat kā parasti.

### 4. Rezultāti

Pēc kārtas redzi reitingu un nominācijas:
- **SUPERMENS**: visvairāk punktu;
- **Ātrākais**: mazākais vidējais atbildes laiks (jābūt atbildētam vismaz uz pusi jautājumu);
- **Gudrākais**: visvairāk pareizo atbilžu.

Ja vadītājs sāk nākamo kārtu, tu atgriezies uzgaidāmajā telpā un balso par atlikušajām tēmām. Spēlē var būt līdz 4 kārtām; beigās redzams arī kopējais reitings.

Kad spēle beigusies, zem rezultātiem ir divas pogas:
- **Pievienoties jaunai spēlei**: atveras koda ievade, tavs vārds jau ierakstīts (to var mainīt);
- **Iziet**: "Paldies par spēli!" un tukša koda ievade.

Tavi rezultāti paliek saglabāti, tos var apskatīt rezultātu lapā.

### Ja pazūd savienojums

Neaizver lapu. Kad internets atgriežas, lapa pati atjaunojas un tu turpini spēlēt ar to pašu vārdu. Ja lapu aizvēri, atver to pašu saiti tajā pašā pārlūkā: spēle tevi atcerēsies. Ja spēle tikmēr jau beigusies, redzēsi koda ievadi un saiti uz tās rezultātiem.

---

## Vadītājam

### 1. Pieteikšanās

Augšējā izvēlnē nospied **Vadītājs** un ievadi paroli. Pēc 5 nepareiziem mēģinājumiem ieeja uz 15 minūtēm tiek bloķēta. Sesija ilgst 12 stundas; pēc darba nospied **Iziet**.

### 2. Tēmas un jautājumi

![Tēmu bibliotēka](ekranuznemumi/lietotne/biblioteka.png)

- **Tēmas** lapā vari meklēt pēc vārda (meklē arī jautājumu tekstos), kārtot un rādīt tikai spēlei gatavās tēmas (vismaz 10 jautājumi).
- **+ Jauna tēma**: nosaukums (unikāls) un apraksts.
- Tēmas lapā **Dzēst** → atveras jautājums "Vai tiešām vēlies dzēst?" ar tēmas nosaukumu; **Atcelt** neko nemaina.
  - Tēmu, kas nav bijusi nevienā spēlē, izdzēš kopā ar jautājumiem.
  - Tēmu, kas ir vēl nebeigtā spēlē, dzēst nevar: vispirms beidz spēli.
  - Tēmu, kas bijusi tikai beigušās spēlēs, paslēpj: to vairs neredz bibliotēkā, spēles izveidē un Claude, bet veco spēļu rezultāti saglabājas. Tās nosaukumu var izmantot jaunai tēmai.
- Tēmas lapā **+ Pievienot jautājumu**: jautājuma teksts, 4 atbildes, viena atzīmēta kā pareizā, grūtība un veids (teksts, teksts ar attēlu vai foto; attēlam vajag `https://` saiti). Pie katra jautājuma ir saite **Labot**.

![Jautājuma forma ar kļūdu paziņojumiem](ekranuznemumi/lietotne/forma-kludas.png)

Ja kaut kas nav kārtībā (piem., nav aizpildītas visas 4 atbildes vai nav atzīmēta pareizā), forma netiek saglabāta un parāda, kas jāizlabo. Ievadītais teksts saglabājas.

### 3. Ģenerēšana ar MI

1. Tēmas lapā nospied **✨ Ģenerēt ar MI**.
2. Izvēlies, cik jautājumus (līdz 10) un kādu grūtību. Lapā redzams, cik ģenerēšanas reižu vēl atlicis šajā stundā (kopā 20).
3. Pēc ~10–40 sekundēm redzēsi **melnrakstu**. Izlasi katru jautājumu: pārbaudi faktus, vai pareizā atbilde tiešām ir pareiza un vai nepareizās nav arī pareizas. Vari labot tekstu un atbildes un noņemt ķeksīti jautājumiem, kurus nevēlies.
4. Nospied **Saglabāt atzīmētos**. Jautājumi tiek pievienoti tēmai ar atzīmi "MI".

MI var kļūdīties, tāpēc neko nesaglabā bez pārbaudes.

### 4. Spēles izveide

1. Izvēlnē **Spēles** → **Jauna spēle**.
2. Atzīmē tieši **4 tēmas** (katrā jābūt vismaz tik jautājumiem, cik būs kārtā).
3. Izvēlies **taimeri** (5–20 s uz jautājumu, sākumā 15 s), **jautājumu skaitu kārtā** (10–12) un **koda derīgumu** (noklusējumā 3 h) un nospied **Izveidot spēli**.
4. Atvērsies **vadītāja panelis** ar lielu spēles kodu un saiti. Parādi tos uz ekrāna vai projektora.

### 5. Spēles vadīšana

![Vadītāja panelis pēc kārtas](ekranuznemumi/lietotne/panelis-statistika.png)

- Panelī redzams, kas pievienojies un kā balso, izmaiņas parādās uzreiz.
- **Sākt kārtu**: sākas kārta ar tēmu, kurai visvairāk balsu. Ja ir neizšķirts, panelis piedāvā izvēlēties tēmu. Visi 2 sekundes redz "Gatavojies!", tad nāk pirmais jautājums.
- Kārtas laikā redzi jautājumu, atlikušo laiku un cik jau atbildējuši. Jautājumi nāk automātiski. Ja visi tiešsaistē esošie dalībnieki jau atbildējuši, pareizā atbilde parādās pēc pussekundes, negaidot taimeri.
- Pēc kārtas: reitings un nominācijas. **Nākamā kārta** atver balsošanu par atlikušajām tēmām, tad atkal **Sākt kārtu**.
- **Beigt spēli** beidz spēli jebkurā brīdī (arī kārtas vidū; neparādītie jautājumi neskaitās). Pēc 4. kārtas spēle beidzas pati.
- **Mainīt koda derīgumu**: ja vakars ievelkas, pagarini kodu.
- Ja serveris kārtas vidū pārstartējas, panelī vēlreiz nospied **Sākt kārtu**: kārta turpināsies no nākamā jautājuma.

### 6. Rezultāti vēlāk

Izvēlnē **Spēles** ir visu spēļu saraksts. Beigušās spēles rezultātu lapu (`/speles/<id>`) var atvērt jebkurš, piemēram, lai to parādītu dalībniekiem pēc spēles.

---

## Dati caur Claude (MCP)

Claude var atbildēt uz jautājumiem par tēmām un rezultātiem, piemēram, "Kurš uzvarēja spēlē 482913?" vai "Kuri jautājumi ir visgrūtākie?".

- **claude.ai**: Settings → Connectors → Add custom connector → `https://viktorinu-platforma.onrender.com/mcp`.
- **Claude Code**: `claude mcp add --transport http viktorina https://viktorinu-platforma.onrender.com/mcp`.

Claude datus var tikai lasīt, ne mainīt. Kamēr spēle nav beigusies, tās tēmu pareizās atbildes Claude netiek rādītas.

---

## Biežākās problēmas

| Problēma | Ko darīt |
|---|---|
| Lapa ilgi ielādējas | Serveris pamostas; pagaidi līdz minūtei |
| "Nepareizs vai beidzies kods" | Pārbaudi ciparus; vadītājs var pagarināt koda derīgumu |
| "Vārds jau aizņemts" | Izvēlies citu vārdu (lielie un mazie burti neatšķiras) |
| "Spēlē jau 15 dalībnieki" | Spēle ir pilna |
| Nevar izveidot spēli | Izvēlētajā tēmā ir par maz jautājumu: pievieno vai ģenerē vēl |
| "Tēmu nevar dzēst" | Tēma ir spēlē, kas vēl nav beigusies: panelī nospied **Beigt spēli** un mēģini vēlreiz |
| MI ģenerēšana neizdodas | Mēģini vēlreiz pēc brīža; pārbaudi, vai nav sasniegts limits 20 reizes stundā |
