// Dalībnieka skats: pievienošanās ar kodu un vārdu, uzgaidāmā telpa un balsošana.
// Identitāte (id + parakstīts žetons) glabājas localStorage, lai pēc savienojuma
// pārrāvuma vai lapas atjaunošanas dalībnieks atgrieztos spēlē ar to pašu vārdu.
(() => {
  const sakne = document.getElementById('dalibnieks');
  const $ = (sel) => sakne.querySelector(sel);
  const skati = {
    pievienoties: $('[data-skats="pievienoties"]'),
    telpa: $('[data-skats="telpa"]'),
  };
  const forma = $('[data-forma]');
  const kludasLauks = $('[data-kluda]');
  const savienojums = $('[data-savienojums]');

  const KRATUVES_ATSLEGA = 'viktorina:dalibnieks';
  let identitate = nolasitIdentitati();
  let manaBalss = null;
  let pedejaisStavoklis = null;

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

  function radit(skats) {
    for (const [nosaukums, el] of Object.entries(skati)) el.hidden = nosaukums !== skats;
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
    socket.emit('pievienoties', { dalibnieksId: identitate.dalibnieksId, zetons: identitate.zetons }, (atb) => {
      if (atb?.ok) return pievienojies(atb);
      saglabatIdentitati(null);
      radit('pievienoties');
      raditKludu(kludasLauks, atb?.kluda || 'Neizdevās atgriezties spēlē.');
    });
  }

  function pievienojies(atb) {
    saglabatIdentitati({
      dalibnieksId: atb.dalibnieks.id,
      zetons: atb.zetons,
      vards: atb.dalibnieks.vards,
      kods: atb.kods,
    });
    manaBalss = atb.manaBalss;
    $('[data-vards]').textContent = atb.dalibnieks.vards;
    $('[data-kods-teksts]').textContent = atb.kods;
    if (location.search !== `?kods=${atb.kods}`) history.replaceState(null, '', `/join?kods=${atb.kods}`);
    radit('telpa');
    if (pedejaisStavoklis) zimetTelpu(pedejaisStavoklis);
  }

  socket.on('connect', () => {
    savienojums.textContent = '';
    savienojums.classList.remove('bridinajums');
    if (identitate) atgriezties();
  });

  socket.on('disconnect', () => {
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

  socket.on('telpa:atjaunota', (st) => {
    pedejaisStavoklis = st;
    zimetTelpu(st);
  });

  function zimetTelpu(st) {
    $('[data-taimeris]').textContent = st.spele.taimeris_s;
    $('[data-karta-nr]').textContent = st.kartaNr;
    $('[data-skaits]').textContent = st.dalibnieki.length;

    const temas = $('[data-temas]');
    temas.replaceChildren(
      ...st.temas.filter((t) => !t.speleta).map((t) => {
        const poga = document.createElement('button');
        poga.type = 'button';
        poga.className = 'poga balss-poga' + (t.id === manaBalss ? ' izveleta' : '');
        poga.setAttribute('aria-pressed', String(t.id === manaBalss));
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
