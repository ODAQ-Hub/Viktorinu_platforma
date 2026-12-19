// Vadītāja panelis: reāllaikā rāda dalībniekus un balsojumu, sāk kārtu (arī izšķir neizšķirtu),
// rāda pašreizējo jautājumu, atbildējušo skaitu un punktus. Pareizo atbildi panelis uzzina
// tikai pēc taimera (tāpat kā dalībnieki), jo ekrāns var būt redzams visai klasei.
(() => {
  const telpa = document.getElementById('telpa');
  const $ = (sel) => document.querySelector(sel);
  const speleId = Number(telpa.dataset.speleId);
  const savienojums = $('[data-savienojums]');
  const BURTI = ['A', 'B', 'C', 'D'];
  const spelesSkats = $('[data-spele-skats]');
  const statistikasSkats = $('[data-statistika]');
  const saktPoga = $('[data-sakt]');
  const saktKluda = $('[data-sakt-kluda]');
  const neizskirts = $('[data-neizskirts]');

  let vardi = new Map(); // dalibnieksId → vārds
  let jautajums = null;
  let laikaIntervals = null;

  const socket = io({ reconnectionDelayMax: 5000 });

  socket.on('connect', () => {
    socket.emit('vaditajs:skatit', { speleId }, (atb) => {
      savienojums.textContent = atb?.ok ? 'Tiešsaistē: izmaiņas redzamas uzreiz.' : atb?.kluda || 'Kļūda.';
      savienojums.classList.toggle('bridinajums', !atb?.ok);
    });
  });

  socket.on('disconnect', () => {
    savienojums.textContent = 'Savienojums pazuda. Atjaunojam…';
    savienojums.classList.add('bridinajums');
  });

  function raditKludu(teksts) {
    saktKluda.textContent = teksts || '';
    saktKluda.hidden = !teksts;
  }

  // ---------- Uzgaidāmā telpa ----------
  socket.on('telpa:atjaunota', (st) => {
    vardi = new Map(st.dalibnieki.map((d) => [d.id, d.vards]));
    $('[data-karta-nr]').textContent = st.kartaNr;
    $('[data-skaits]').textContent = st.dalibnieki.length;
    $('[data-max]').textContent = st.maxDalibnieku;
    $('[data-nav-dalibnieku]').hidden = st.dalibnieki.length > 0;

    const kartaIet = st.kartaNotiek && !st.kartaApturta;
    const visasNospeletas = st.kartaNr > st.temas.length;
    $('[data-balsojums]').hidden = st.kartaNotiek || visasNospeletas;
    $('[data-vadiba]').hidden = kartaIet || (visasNospeletas && !st.kartaApturta) || st.spele.statuss === 'beigusies';
    saktPoga.textContent = st.kartaApturta ? 'Turpināt kārtu' : `Sākt ${st.kartaNr}. kārtu`;
    saktPoga.disabled = !st.kartaApturta && st.dalibnieki.length === 0;
    if (st.kartaApturta) raditKludu('Kārta tika pārtraukta (serveris pārstartējās). Nospied “Turpināt kārtu”.');
    if (kartaIet) {
      neizskirts.hidden = true;
      raditKludu('');
    }

    const pieejamas = st.temas.filter((t) => !t.speleta);
    const maks = Math.max(0, ...pieejamas.map((t) => t.balsis));
    $('[data-temas]').replaceChildren(
      ...pieejamas.map((t) => {
        const li = document.createElement('li');
        if (maks > 0 && t.balsis === maks) li.classList.add('vadosa');
        const nosaukums = document.createElement('span');
        nosaukums.textContent = t.nosaukums;
        const skaits = document.createElement('strong');
        skaits.textContent = t.balsis;
        li.append(nosaukums, skaits);
        return li;
      }),
    );

    $('[data-dalibnieki]').replaceChildren(
      ...st.dalibnieki.map((d) => {
        const li = document.createElement('li');
        li.textContent = d.vards;
        if (!d.tiessaiste) li.classList.add('bezsaiste');
        if (d.balsojis && !st.kartaNotiek) li.classList.add('balsojis');
        li.title = `${d.tiessaiste ? 'Tiešsaistē' : 'Bezsaistē'}${d.balsojis ? ', nobalsojis' : ''}`;
        return li;
      }),
    );
  });

  function sakt(temaId = null) {
    raditKludu('');
    saktPoga.disabled = true;
    socket.emit('sakt', { speleId, temaId }, (atb) => {
      saktPoga.disabled = false;
      if (atb?.ok) {
        neizskirts.hidden = true;
        return;
      }
      if (atb?.neizskirts) {
        neizskirts.hidden = false;
        $('[data-neizskirts-pogas]').replaceChildren(
          ...atb.neizskirts.map((t) => {
            const poga = document.createElement('button');
            poga.type = 'button';
            poga.className = 'poga';
            poga.textContent = t.nosaukums;
            poga.addEventListener('click', () => sakt(t.id));
            return poga;
          }),
        );
        return;
      }
      raditKludu(atb?.kluda || 'Neizdevās sākt kārtu.');
    });
  }
  saktPoga.addEventListener('click', () => sakt());

  // ---------- Jautājums ----------
  function apturetLaiku() {
    clearInterval(laikaIntervals);
    laikaIntervals = null;
  }

  function atjaunotLaiku() {
    const atlikusi = Math.max(0, jautajums.beigas - performance.now());
    $('[data-j-laiks]').textContent = `${Math.ceil(atlikusi / 1000)} s`;
    $('[data-j-josla]').style.width = `${(atlikusi / jautajums.ilgums) * 100}%`;
    if (atlikusi <= 0) apturetLaiku();
  }

  socket.on('jautajums', (j) => {
    spelesSkats.hidden = false;
    statistikasSkats.hidden = true;
    jautajums = { nr: j.nr, ilgums: j.taimeris_s * 1000, beigas: performance.now() + j.atlikusiMs };
    $('[data-j-karta]').textContent = j.kartaNr;
    $('[data-j-tema]').textContent = j.tema;
    $('[data-j-nr]').textContent = j.nr;
    $('[data-j-kopa]').textContent = j.kopa;
    $('[data-j-teksts]').textContent = j.teksts;
    $('[data-j-skaits]').textContent = '';
    const attels = $('[data-j-attels]');
    attels.hidden = !j.attela_url;
    if (j.attela_url) attels.src = j.attela_url;
    else attels.removeAttribute('src');
    $('[data-j-atbildes]').replaceChildren(
      ...j.atbildes.map((teksts, i) => {
        const li = document.createElement('li');
        li.className = `atbilde-${i}`;
        const burts = document.createElement('span');
        burts.className = 'atbildes-burts';
        burts.textContent = BURTI[i];
        const t = document.createElement('span');
        t.textContent = teksts;
        const skaits = document.createElement('strong');
        skaits.dataset.atbSkaits = '';
        li.append(burts, t, skaits);
        return li;
      }),
    );
    apturetLaiku();
    atjaunotLaiku();
    if (j.atlikusiMs > 0) laikaIntervals = setInterval(atjaunotLaiku, 100);
  });

  socket.on('atbilzu_skaits', (s) => {
    if (!jautajums || s.nr !== jautajums.nr) return;
    $('[data-j-skaits]').textContent = `Atbildējuši: ${s.atbildejusi} no ${s.dalibnieki}`;
  });

  socket.on('pareiza_atbilde', (p) => {
    if (!jautajums || p.nr !== jautajums.nr) return;
    apturetLaiku();
    $('[data-j-laiks]').textContent = '';
    $('[data-j-josla]').style.width = '0%';
    [...$('[data-j-atbildes]').children].forEach((li, i) => {
      li.classList.add(i === p.pareiza ? 'pareiza' : 'izbalejusi');
      li.querySelector('[data-atb-skaits]').textContent = p.sadalijums[i];
    });
    const rindas = Object.entries(p.rezultati)
      .map(([id, r]) => ({ vards: vardi.get(Number(id)) ?? '?', ...r }))
      .sort((a, b) => b.kopa - a.kopa);
    $('[data-j-punkti]').replaceChildren(...rindas.map((r) => reitingaRinda(r.vards, `${r.kopa} p.`, r.punkti ? `+${r.punkti}` : '')));
  });

  function reitingaRinda(vards, punkti, piezime = '') {
    const li = document.createElement('li');
    const v = document.createElement('span');
    v.textContent = vards;
    const p = document.createElement('strong');
    p.textContent = punkti;
    li.append(v);
    if (piezime) {
      const pz = document.createElement('small');
      pz.className = 'blavs';
      pz.textContent = piezime;
      li.append(pz);
    }
    li.append(p);
    return li;
  }

  // ---------- Kārtas rezultāti ----------
  socket.on('statistika', (s) => {
    jautajums = null;
    apturetLaiku();
    spelesSkats.hidden = true;
    statistikasSkats.hidden = false;
    $('[data-s-nr]').textContent = s.kartaNr;
    $('[data-s-tema]').textContent = s.tema;
    $('[data-s-reitings]').replaceChildren(
      ...s.reitings.map((r) => reitingaRinda(r.vards, `${r.punkti} p.`, `${r.pareizas}/${s.jautajumi} pareizi`)),
    );
  });
})();
