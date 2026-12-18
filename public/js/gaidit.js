// Formām ar data-gaidit: pēc iesniegšanas atslēdz pogu un parāda gaidīšanas tekstu,
// lai vadītājs nenospiež pogu atkārtoti (katrs MI izsaukums tiek skaitīts limitā).
document.querySelectorAll('form[data-gaidit]').forEach((forma) => {
  forma.addEventListener('submit', () => {
    const poga = forma.querySelector('button[type="submit"]');
    if (poga) {
      poga.disabled = true;
      poga.textContent = 'Ģenerē…';
    }
    const teksts = forma.querySelector('.gaidisanas-teksts');
    if (teksts) teksts.textContent = forma.dataset.gaidit;
  });
});
