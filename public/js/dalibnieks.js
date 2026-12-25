// Dalībnieka skats: pievienošanās ar kodu un vārdu, uzgaidāmā telpa, balsošana, jautājumi un kārtas rezultāti.
// Identitāte (id + parakstīts žetons) glabājas localStorage, lai pēc savienojuma
// pārrāvuma vai lapas atjaunošanas dalībnieks atgrieztos spēlē ar to pašu vārdu.
// Pulkstenis ir serverī: pārlūks tikai attēlo atlikušo laiku, ko atsūtījis serveris.
(() => {
  const sakne = document.getElementById('dalibnieks');
  const $ = (sel) => sakne.querySelector(sel);
  const skati = {
    pievienoties: $('[data-skats="pievienoties"]'),
    telpa: $('[data-skats="telpa"]'),
    gatavojies: $('[data-skats="gatavojies"]'),
    jautajums: $('[data-skats="jautajums"]'),
    statistika: $('[data-skats="statistika"]'),
  };
  const forma = $('[data-forma]');
  const kludasLauks = $('[data-kluda]');
  const savienojums = $('[data-savienojums]');

  const KRATUVES_ATSLEGA = 'viktorina:dalibnieks';
  const BURTI = ['A', 'B', 'C', 'D'];
  let identitate = nolasitIdentitati();
  let manaBalss = null;
  let pedejaisStavoklis = null;
  let skats = null;
  let jautajums = null; // { nr, izvele, beigas (performance.now laiks) }
  let laikaIntervals = null;

  function nolasitIdentitati() {
    try {
      const v = JSON.parse(localStorage.getItem(KRATUVES_ATSLEGA) || 'null');
      return v && Number.isInteger(v.dalibnieksId) && typeof v.zetons === 'string' ? v : null;
    } catch {
      return null;
    }
  }

  function saglabatIdentitati(v) {
    identitate = v;
    try {
      if (v) localStorage.setItem(KRATUVES_ATSLEGA, JSON.stringify(v));
      else localStorage.removeItem(KRATUVES_ATSLEGA);
    } catch {
      /* privātais režīms: atgriešanās darbosies tikai līdz lapas aizvēršanai */
    }
  }

  function radit(jaunais) {
    skats = jaunais;
    for (const [nosaukums, el] of Object.entries(skati)) el.hidden = nosaukums !== jaunais;
    if (jaunais !== 'jautajums') apturetLaiku();
  }

  function raditKludu(el, teksts) {
    el.textContent = teksts || '';
    el.hidden = !teksts;
  }

  // Ja URL ir cits kods nekā saglabātajai spēlei, vecā identitāte nav vajadzīga
  const urlKods = sakne.dataset.kods;
  if (identitate && urlKods && identitate.kods !== urlKods) saglabatIdentitati(null);

  const socket = io({ reconnectionDelayMax: 5000 });

  function atgriezties() {
    const vards = identitate.vards;
    socket.emit('pievienoties', { dalibnieksId: identitate.dalibnieksId, zetons: identitate.zetons }, (atb) => {
      if (atb?.ok) return pievienojies(atb);
      // Saglabātā spēle beigusies: aizmirstam to un piedāvājam saiti uz tās rezultātiem
      if (atb?.beigusies) return aizmirstSpeli({ vards, ieprieksejaSpele: atb.speleId });
      saglabatIdentitati(null);
      radit('pievienoties');
      raditKludu(kludasLauks, atb?.kluda || 'Neizdevās atgriezties spēlē.');
    });
  }

  // Aizmirst spēli TIKAI šajā pārlūkā (datubāzē nekas netiek dzēsts) un atver koda ievadi.
  //   vards: ko ielikt vārda laukā; paldies: rādīt "Paldies par spēli!";
  //   ieprieksejaSpele: spēles id saitei uz tās rezultātiem.
  let apzinatiAtvienots = false;
  function aizmirstSpeli({ vards = '', paldies = false, ieprieksejaSpele = null } = {}) {
    saglabatIdentitati(null);
    manaBalss = null;
    pedejaisStavoklis = null;
    jautajums = null;
    // Jauns savienojums: serveris izņem dalībnieku no vecās spēles istabas
    if (socket.connected) {
      apzinatiAtvienots = true;
      socket.disconnect();
      socket.connect();
    }
    forma.kods.value = '';
    forma.vards.value = vards;
    raditKludu(kludasLauks, '');
    $('[data-paldies]').hidden = !paldies;
    $('[data-ieprieksejais]').hidden = !ieprieksejaSpele;
    if (ieprieksejaSpele) $('[data-ieprieksejais-saite]').href = `/speles/${ieprieksejaSpele}`;
    $('[data-beigu-pogas]').hidden = true;
    if (location.pathname !== '/join' || location.search) history.replaceState(null, '', '/join');
    radit('pievienoties');
    forma.kods.focus();
  }

  function pievienojies(atb) {
    saglabatIdentitati({
      dalibnieksId: atb.dalibnieks.id,
      zetons: atb.zetons,
      vards: atb.dalibnieks.vards,
      kods: atb.kods,
    });
    manaBalss = atb.manaBalss;
    $('[data-paldies]').hidden = true;
    $('[data-ieprieksejais]').hidden = true;
    $('[data-vards]').textContent = atb.dalibnieks.vards;
    $('[data-kods-teksts]').textContent = atb.kods;
    if (location.search !== `?kods=${atb.kods}`) history.replaceState(null, '', `/join?kods=${atb.kods}`);
    // Ja notiek jautājums vai ir rezultāti, serveris tos atsūtīs uzreiz pēc šī
    if (skats === 'pievienoties' || skats === null) radit('telpa');
    if (pedejaisStavoklis) zimetTelpu(pedejaisStavoklis);
  }

  socket.on('connect', () => {
    savienojums.textContent = '';
    savienojums.classList.remove('bridinajums');
    if (identitate) atgriezties();
  });

  socket.on('disconnect', () => {
    if (apzinatiAtvienots) {
      apzinatiAtvienots = false;
      return;
    }
    savienojums.textContent = 'Savienojums pazuda. Atjaunojam…';
    savienojums.classList.add('bridinajums');
  });

  forma.addEventListener('submit', (e) => {
    e.preventDefault();
    raditKludu(kludasLauks, '');
    const poga = forma.querySelector('button[type="submit"]');
    poga.disabled = true;
    socket.emit(
      'pievienoties',
      { kods: forma.kods.value.trim(), vards: forma.vards.value.trim() },
      (atb) => {
        poga.disabled = false;
        if (atb?.ok) return pievienojies(atb);
        raditKludu(kludasLauks, atb?.kluda || 'Neizdevās pievienoties.');
        const lauks = forma.elements[atb?.lauks];
        if (lauks) lauks.focus();
      },
    );
  });

  // ---------- Uzgaidāmā telpa ----------
  socket.on('telpa:atjaunota', (st) => {
    pedejaisStavoklis = st;
    zimetTelpu(st);
    // Serveris pārstartējās kārtas laikā: jautājums vairs nenāks, kamēr vadītājs neturpina
    if (st.kartaApturta && (skats === 'jautajums' || skats === 'gatavojies')) radit('telpa');
  });

  function zimetTelpu(st) {
    $('[data-taimeris]').textContent = st.spele.taimeris_s;
    $('[data-karta-nr]').textContent = st.kartaNr;
    $('[data-skaits]').textContent = st.dalibnieki.length;
    const notiek = $('[data-notiek]');
    notiek.hidden = !st.kartaNotiek;
    notiek.textContent = st.kartaApturta
      ? 'Kārta uz brīdi apturēta. Gaidi, kad vadītājs to turpinās.'
      : 'Kārta jau notiek. Nākamais jautājums parādīsies automātiski.';

    const temas = $('[data-temas]');
    temas.replaceChildren(
      ...st.temas.filter((t) => !t.speleta).map((t) => {
        const poga = document.createElement('button');
        poga.type = 'button';
        poga.className = 'poga balss-poga' + (t.id === manaBalss ? ' izveleta' : '');
        poga.setAttribute('aria-pressed', String(t.id === manaBalss));
        poga.disabled = st.kartaNotiek;
        const nosaukums = document.createElement('span');
        nosaukums.textContent = t.nosaukums;
        const balsis = document.createElement('span');
        balsis.className = 'balsu-skaits';
        balsis.textContent = `${t.balsis} ${t.balsis === 1 ? 'balss' : 'balsis'}`;
        poga.append(nosaukums, balsis);
        poga.addEventListener('click', () => balsot(t.id));
        return poga;
      }),
    );

    const saraksts = $('[data-dalibnieki]');
    saraksts.replaceChildren(
      ...st.dalibnieki.map((d) => {
        const li = document.createElement('li');
        li.textContent = d.vards;
        if (identitate && d.id === identitate.dalibnieksId) li.classList.add('es');
        if (!d.tiessaiste) li.classList.add('bezsaiste');
        return li;
      }),
    );
  }

  function balsot(temaId) {
    raditKludu($('[data-balss-kluda]'), '');
    socket.emit('balsot', { temaId }, (atb) => {
      if (!atb?.ok) return raditKludu($('[data-balss-kluda]'), atb?.kluda || 'Neizdevās nobalsot.');
      manaBalss = atb.manaBalss;
      if (pedejaisStavoklis) zimetTelpu(pedejaisStavoklis);
    });
  }

  // ---------- Jautājums ----------
  const atbilzuPogas = () => [...$('[data-j-atbildes]').children];
  const statuss = $('[data-j-statuss]');

  function apturetLaiku() {
    clearInterval(laikaIntervals);
    laikaIntervals = null;
  }

  function atjaunotLaiku() {
    const atlikusi = Math.max(0, jautajums.beigas - performance.now());
    $('[data-j-laiks]').textContent = `${Math.ceil(atlikusi / 1000)} s`;
    $('[data-j-josla]').style.width = `${(atlikusi / jautajums.ilgums) * 100}%`;
    if (atlikusi <= 0) {
      apturetLaiku();
      for (const p of atbilzuPogas()) p.disabled = true;
      if (jautajums.izvele === null) statuss.textContent = 'Laiks beidzies. Gaidām pareizo atbildi…';
    }
  }

  // Kārtas sākums: 2 s "Gatavojies!", tad serveris visiem vienlaikus atsūta 1. jautājumu
  socket.on('gatavojies', (g) => {
    jautajums = null;
    $('[data-g-karta]').textContent = g.kartaNr;
    $('[data-g-tema]').textContent = g.tema;
    radit('gatavojies');
  });

  socket.on('jautajums', (j) => {
    radit('jautajums');
    jautajums = {
      nr: j.nr,
      izvele: j.tavaIzvele,
      ilgums: j.taimeris_s * 1000,
      beigas: performance.now() + j.atlikusiMs,
    };
    $('[data-j-tema]').textContent = j.tema;
    $('[data-j-nr]').textContent = j.nr;
    $('[data-j-kopa]').textContent = j.kopa;
    $('[data-j-teksts]').textContent = j.teksts;
    $('[data-j-skaits]').textContent = '';
    const attels = $('[data-j-attels]');
    attels.hidden = !j.attela_url;
    if (j.attela_url) attels.src = j.attela_url;
    else attels.removeAttribute('src');

    const beidzies = j.atlikusiMs <= 0;
    $('[data-j-atbildes]').replaceChildren(
      ...j.atbildes.map((teksts, i) => {
        const poga = document.createElement('button');
        poga.type = 'button';
        poga.className = `poga atbilde-poga atbilde-${i}`;
        const burts = document.createElement('span');
        burts.className = 'atbildes-burts';
        burts.textContent = BURTI[i];
        const t = document.createElement('span');
        t.textContent = teksts;
        poga.append(burts, t);
        poga.disabled = j.tavaIzvele !== null || beidzies;
        if (i === j.tavaIzvele) poga.classList.add('izveleta');
        poga.addEventListener('click', () => atbildet(i));
        return poga;
      }),
    );
    statuss.className = 'jautajuma-statuss';
    statuss.textContent = j.tavaIzvele !== null ? 'TAVA IZVĒLE PIEŅEMTA' : '';
    if (j.tavaIzvele !== null) statuss.classList.add('pienemta');

    apturetLaiku();
    atjaunotLaiku();
    if (!beidzies) laikaIntervals = setInterval(atjaunotLaiku, 100);
  });

  function atbildet(izvele) {
    if (!jautajums || jautajums.izvele !== null) return;
    jautajums.izvele = izvele; // uzreiz, lai dubultklikšķis nesūtītu otru atbildi
    const pogas = atbilzuPogas();
    for (const p of pogas) p.disabled = true;
    pogas[izvele].classList.add('izveleta');
    statuss.textContent = 'Sūta…';
    const nr = jautajums.nr;
    socket.emit('atbildet', { nr, izvele }, (atb) => {
      if (!jautajums || jautajums.nr !== nr) return;
      if (atb?.ok) {
        statuss.textContent = 'TAVA IZVĒLE PIEŅEMTA';
        statuss.classList.add('pienemta');
        return;
      }
      statuss.textContent = atb?.kluda || 'Neizdevās nosūtīt atbildi.';
      if (atb?.kluda?.includes('jau atbildēji')) return;
      // Citas kļūdas (piem., savienojums): ļaujam mēģināt vēlreiz, ja laiks vēl ir
      jautajums.izvele = null;
      pogas[izvele].classList.remove('izveleta');
      const irLaiks = jautajums.beigas - performance.now() > 0;
      for (const p of pogas) p.disabled = !irLaiks;
    });
  }

  socket.on('atbilzu_skaits', (s) => {
    if (!jautajums || s.nr !== jautajums.nr) return;
    $('[data-j-skaits]').textContent = `Atbildējuši: ${s.atbildejusi} no ${s.dalibnieki}`;
  });

  socket.on('pareiza_atbilde', (p) => {
    if (!jautajums || p.nr !== jautajums.nr) return;
    apturetLaiku();
    $('[data-j-laiks]').textContent = '';
    $('[data-j-josla]').style.width = '0%';
    const mans = identitate ? p.rezultati[String(identitate.dalibnieksId)] : null;
    const izvele = mans ? mans.izvele : jautajums.izvele;
    atbilzuPogas().forEach((poga, i) => {
      poga.disabled = true;
      if (i === p.pareiza) poga.classList.add('pareiza');
      else if (i === izvele) poga.classList.add('nepareiza');
      else poga.classList.add('izbalejusi');
    });
    statuss.className = 'jautajuma-statuss';
    const kopa = mans ? ` Kārtā kopā: ${mans.kopa} p.` : '';
    if (izvele === null || izvele === undefined) {
      statuss.textContent = `Tu neatbildēji: 0 punktu.${kopa}`;
    } else if (mans?.pareiza) {
      statuss.textContent = `Pareizi! +${mans.punkti} punkti.${kopa}`;
      statuss.classList.add('pareizi');
    } else {
      statuss.textContent = `Nepareizi. Pareizā atbilde: ${p.pareizaTeksts}.${kopa}`;
      statuss.classList.add('nepareizi');
    }
  });

  // ---------- Rezultāti ----------
  socket.on('statistika', (s) => {
    radit('statistika');
    jautajums = null;
    const mansId = identitate?.dalibnieksId ?? null;

    const kopejais = $('[data-s-kopejais]');
    kopejais.hidden = !s.kopejais;
    if (s.kopejais) {
      $('[data-k-mani]').textContent = Statistika.mansTeksts(s.kopejais.reitings, mansId, s.kopejais.jautajumi);
      Statistika.nominacijas($('[data-k-nominacijas]'), s.kopejais.nominacijas);
      Statistika.reitings($('[data-k-reitings]'), s.kopejais.reitings, { jautajumi: s.kopejais.jautajumi, mansId });
      $('[data-k-saite]').href = `/speles/${s.speleId}`;
    }

    // Ja nospēlēta tikai viena kārta, kopējais reitings ir tas pats, ko kārtas: nedublējam
    const karta = $('[data-s-karta]');
    karta.hidden = !s.karta || (s.kopejais && s.kartuSkaits === 1);
    if (s.karta) {
      $('[data-s-virsraksts]').textContent = `${s.karta.nr}. kārta beigusies`;
      $('[data-s-tema]').textContent = s.karta.tema;
      $('[data-s-mani]').textContent = Statistika.mansTeksts(s.karta.reitings, mansId, s.karta.jautajumi);
      Statistika.nominacijas($('[data-s-nominacijas]'), s.karta.nominacijas);
      Statistika.reitings($('[data-s-reitings]'), s.karta.reitings, { jautajumi: s.karta.jautajumi, mansId });
    }
    $('[data-s-gaidi]').hidden = s.beigusies || s.vairTemu === 0;
    if (s.beigusies && !s.karta) {
      kopejais.hidden = false;
      $('[data-k-mani]').textContent = 'Vadītājs beidza spēli, pirms tika nospēlēta kāda kārta.';
    }
    $('[data-beigu-pogas]').hidden = !s.beigusies;
  });

  // Pēc spēles beigām: jauna spēle (vārds saglabāts) vai iziešana (lauki tukši)
  $('[data-jauna-spele]').addEventListener('click', () => aizmirstSpeli({ vards: identitate?.vards ?? '' }));
  $('[data-iziet]').addEventListener('click', () => aizmirstSpeli({ paldies: true }));

  // Vadītājs atvēra nākamo kārtu: atpakaļ uz uzgaidāmo telpu balsot par atlikušajām tēmām
  socket.on('nakama_karta', () => {
    manaBalss = null;
    radit('telpa');
    if (pedejaisStavoklis) zimetTelpu(pedejaisStavoklis);
  });

  radit(identitate ? 'telpa' : 'pievienoties');
  if (identitate) {
    $('[data-vards]').textContent = identitate.vards;
    $('[data-kods-teksts]').textContent = identitate.kods;
    savienojums.textContent = 'Atgriežamies spēlē…';
  } else if (!urlKods) {
    forma.kods.focus();
  } else {
    forma.vards.focus();
  }
})();
