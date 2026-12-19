// Kopīga reitinga un nomināciju attēlošana dalībnieka un vadītāja lapās (tikai textContent).
window.Statistika = (() => {
  const sekundes = (ms) => `${(ms / 1000).toFixed(1).replace('.', ',')} s`;
  const vardi = (saraksts) => saraksts.map((x) => x.vards).join(', ');

  function el(birka, teksts, klase) {
    const e = document.createElement(birka);
    if (teksts !== undefined) e.textContent = teksts;
    if (klase) e.className = klase;
    return e;
  }

  function nominacijas(ul, n) {
    const rindas = [
      ['SUPERMENS', 'visvairāk punktu', n.supermens, (x) => `${x[0].punkti} p.`],
      ['Ātrākais', 'mazākais vidējais laiks', n.atrakais, (x) => `vid. ${sekundes(x[0].videjaisLaiksMs)}`],
      ['Gudrākais', 'visvairāk pareizu', n.gudrakais, (x) => `${x[0].pareizas} pareizi`],
    ];
    ul.replaceChildren(
      ...rindas.map(([nosaukums, apraksts, kas, vertiba]) => {
        const li = el('li', undefined, 'nominacija');
        li.append(el('span', nosaukums, 'nominacijas-nosaukums'), el('span', apraksts, 'blavs nominacijas-apraksts'));
        li.append(el('strong', kas.length ? `${vardi(kas)} (${vertiba(kas)})` : 'nav'));
        return li;
      }),
    );
  }

  function reitings(ol, saraksts, { jautajumi, mansId = null } = {}) {
    ol.replaceChildren(
      ...saraksts.map((r) => {
        const li = el('li');
        if (r.id === mansId) li.classList.add('es');
        li.append(el('span', r.vards));
        li.append(el('small', `${r.pareizas}/${jautajumi} pareizi`, 'blavs'));
        li.append(el('strong', `${r.punkti} p.`));
        return li;
      }),
    );
  }

  function mansTeksts(saraksts, mansId, jautajumi) {
    const m = saraksts.find((r) => r.id === mansId);
    return m ? `Tev ${m.punkti} punkti un ${m.vieta}. vieta (${m.pareizas} no ${jautajumi} pareizi).` : '';
  }

  return { nominacijas, reitings, mansTeksts };
})();
