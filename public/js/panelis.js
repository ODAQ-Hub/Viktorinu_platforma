// Vadītāja panelis: reāllaikā rāda dalībniekus (tiešsaistē / bezsaistē) un balsojumu.
(() => {
  const telpa = document.getElementById('telpa');
  const $ = (sel) => telpa.querySelector(sel);
  const speleId = Number(telpa.dataset.speleId);
  const savienojums = $('[data-savienojums]');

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

  socket.on('telpa:atjaunota', (st) => {
    $('[data-karta-nr]').textContent = st.kartaNr;
    $('[data-skaits]').textContent = st.dalibnieki.length;
    $('[data-max]').textContent = st.maxDalibnieku;
    $('[data-nav-dalibnieku]').hidden = st.dalibnieki.length > 0;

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
        if (d.balsojis) li.classList.add('balsojis');
        li.title = `${d.tiessaiste ? 'Tiešsaistē' : 'Bezsaistē'}${d.balsojis ? ', nobalsojis' : ''}`;
        return li;
      }),
    );
  });
})();
