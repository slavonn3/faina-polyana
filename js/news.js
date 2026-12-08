/* ==========================================================================
   news.js — фільтр новин за категоріями на сторінці «Новини»
   Кнопки-фільтри мають aria-pressed; картки — data-cat. Без JS видно всі новини.
   ========================================================================== */
(() => {
  'use strict';

  const bar = document.getElementById('newsFilter');
  const cards = [...document.querySelectorAll('[data-cat]')];
  const counter = document.getElementById('newsCount');
  if (!bar || !cards.length) return;

  const t = (key, uk) => (window.FP ? window.FP.t(key, uk) : uk);

  function show(cat) {
    let shown = 0;
    cards.forEach((card) => {
      const match = cat === 'all' || card.dataset.cat === cat;
      card.hidden = !match;
      if (match) {
        shown += 1;
        // коротка поява, щоб фільтр відчувався «живим»
        card.classList.remove('news-in');
        void card.offsetWidth;
        card.classList.add('news-in');
      }
    });
    bar.querySelectorAll('button').forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.filter === cat)));
    if (counter) counter.textContent = `${t('js.news.shown', 'Показано новин')}: ${shown}`;
  }

  bar.addEventListener('click', (event) => {
    const btn = event.target.closest('button[data-filter]');
    if (btn) show(btn.dataset.filter);
  });
  document.addEventListener('fp:lang', () => {
    const active = bar.querySelector('button[aria-pressed="true"]');
    show(active ? active.dataset.filter : 'all');
  });
})();

/* Смужка прогресу читання на сторінці новини */
(() => {
  'use strict';
  const bar = document.getElementById('readProgress');
  const article = document.querySelector('article.bg-paper');
  if (!bar || !article) return;
  let ticking = false;
  const update = () => {
    const rect = article.getBoundingClientRect();
    const total = rect.height - window.innerHeight;
    const p = total > 0 ? Math.min(1, Math.max(0, -rect.top / total)) : 1;
    bar.style.setProperty('--p', p.toFixed(3));
    ticking = false;
  };
  window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  update();
})();
