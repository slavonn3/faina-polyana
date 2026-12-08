/* ==========================================================================
   effects.js — «живі» ефекти всіх сторінок
   1) Інтерактивні картки: підсвічування кольором акценту, підйом і легкий 3D-нахил за курсором.
   2) Динамічний набір тексту (typewriter) для елементів з атрибутом data-tw.
   3) Лічильники: числа з data-count «набігають» від нуля, коли з'являються на екрані.
   Усе вимикається, якщо користувач обрав «зменшити рух» (prefers-reduced-motion).
   Текст для пошуковиків і читачів екрана не змінюється: набір лише фарбує вже наявний текст.
   ========================================================================== */
(() => {
  'use strict';

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* ---------- 1. Інтерактивні картки ---------- */
  // Колір підсвічування береться з кольорової крапки, номера чи верхньої смуги картки
  function accentOf(card) {
    const marker = card.querySelector('.dot, .num-circle');
    if (marker) {
      const bg = getComputedStyle(marker).backgroundColor;
      if (bg && bg !== 'rgba(0, 0, 0, 0)') return bg;
    }
    const top = getComputedStyle(card).borderTopColor;
    const topWidth = parseFloat(getComputedStyle(card).borderTopWidth);
    if (topWidth >= 2 && top && !/255, 255, 255/.test(top)) return top;
    return '#78B454';
  }

  const CARD_SELECTOR = '.card:not(details), .tile, .fx';

  function enhance(card) {
    if (card.dataset.fxReady || card.closest('form') || card.querySelector('input, select, textarea')) return; // форми не «гойдаємо»
    card.dataset.fxReady = '1';
    card.classList.add('fx');
    card.style.setProperty('--fx', accentOf(card));
    if (reduceMotion || !finePointer) return;

    let frame = 0;
    card.addEventListener('pointermove', (event) => {
      const rect = card.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width;   // 0…1
      const y = (event.clientY - rect.top) / rect.height;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        card.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
        card.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
        card.style.setProperty('--rx', `${((0.5 - y) * 5).toFixed(2)}deg`);
        card.style.setProperty('--ry', `${((x - 0.5) * 6).toFixed(2)}deg`);
      });
    });
    card.addEventListener('pointerleave', () => {
      cancelAnimationFrame(frame);
      card.style.setProperty('--rx', '0deg');
      card.style.setProperty('--ry', '0deg');
    });
  }

  function initCards() {
    document.querySelectorAll(CARD_SELECTOR).forEach(enhance);
    // Картки, які домальовують інші скрипти (ціни ягід у calculator.js), теж отримують ефект
    new MutationObserver((mutations) => {
      mutations.forEach((m) => m.addedNodes.forEach((node) => {
        if (node.nodeType !== 1) return;
        if (node.matches(CARD_SELECTOR)) enhance(node);
        node.querySelectorAll(CARD_SELECTOR).forEach(enhance);
      }));
    }).observe(document.body, { childList: true, subtree: true });
  }

  /* ---------- 2. Динамічний набір тексту ---------- */
  // Розмітка під час набору: <span class="tw-typed">набране</span><span class="tw-caret"></span><span class="tw-rest">решта</span>
  // «Решта» прозора, але займає місце, тож блок не стрибає, а textContent лишається повним текстом.
  const state = new WeakMap(); // елемент → { timer, done }

  function render(el, text, count) {
    const typed = document.createElement('span');
    typed.className = 'tw-typed';
    typed.textContent = text.slice(0, count);
    const caret = document.createElement('span');
    caret.className = 'tw-caret';
    caret.setAttribute('aria-hidden', 'true');
    const rest = document.createElement('span');
    rest.className = 'tw-rest';
    rest.textContent = text.slice(count);
    el.replaceChildren(typed, caret, rest);
    return { typed, rest };
  }

  function type(el) {
    const prev = state.get(el);
    if (prev) clearTimeout(prev.timer);
    const text = el.textContent;
    if (reduceMotion || !text.trim()) { state.set(el, { done: true }); return; }

    const speed = Number(el.dataset.twSpeed) || (el.tagName === 'H1' ? 32 : 26);
    const parts = render(el, text, 0);
    el.classList.add('tw-on');
    el.classList.remove('tw-wait');
    const st = { timer: 0, done: false };
    state.set(el, st);
    let i = 0;
    const step = () => {
      i += 1;
      parts.typed.textContent = text.slice(0, i);
      parts.rest.textContent = text.slice(i);
      if (i < text.length) {
        // невелика «людська» нерівність і паузи після розділових знаків
        const pause = /[,.:·—]/.test(text[i - 1]) ? speed * 5 : speed * (0.6 + Math.random() * 0.8);
        st.timer = setTimeout(step, pause);
      } else {
        st.done = true;
        st.timer = setTimeout(() => { el.textContent = text; el.classList.remove('tw-on'); }, 1600); // курсор ще блимає й зникає
      }
    };
    st.timer = setTimeout(step, Number(el.dataset.twDelay) || 150);
  }

  function prepare(el) {
    // До початку набору текст прихований (але місце зайняте), щоб не було «спалаху» повного тексту
    if (reduceMotion) return;
    render(el, el.textContent, 0);
    el.classList.add('tw-on', 'tw-wait'); // курсор з'явиться, коли почнеться набір
  }

  function initTypewriter() {
    const items = [...document.querySelectorAll('[data-tw]')];
    if (!items.length) return;
    const hero = items.filter((el) => el.closest('[data-hero]'));
    const rest = items.filter((el) => !hero.includes(el));

    hero.forEach((el) => type(el));
    if (!('IntersectionObserver' in window)) { rest.forEach(type); return; }

    rest.forEach(prepare);
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        io.unobserve(entry.target);
        type(entry.target);
      });
    }, { threshold: 0.6 });
    rest.forEach((el) => io.observe(el));

    // Після перемикання мови i18n.js замінює текст: героя набираємо заново, решту — показуємо одразу
    document.addEventListener('fp:lang', () => {
      items.forEach((el) => {
        const st = state.get(el);
        if (el.closest('[data-hero]')) { type(el); return; }
        if (!st) { prepare(el); return; }        // ще не з'являвся на екрані — чекає своєї черги
        if (!st.done) type(el);                   // переклад під час набору — починаємо новий текст
      });
    });
  }

  /* ---------- 3. Лічильники ---------- */
  let langGen = 0; // зміна мови зупиняє незавершені лічильники (i18n.js уже поставив правильний текст)
  document.addEventListener('fp:lang', () => { langGen += 1; });

  function countUp(el) {
    const gen = langGen;
    const final = el.textContent;
    const match = final.match(/^(\D*)([\d\s.,]+)(.*)$/);
    if (!match || reduceMotion) return;
    const digits = match[2].replace(/[^\d]/g, '');
    const target = Number(digits);
    if (!target) return;
    const grouped = /[\s.,]/.test(match[2].trim()) && target >= 1000;
    const sep = match[2].includes(',') ? ',' : ' ';
    const fmt = (n) => (grouped ? String(n).replace(/\B(?=(\d{3})+(?!\d))/g, sep) : String(n));
    const start = performance.now();
    const duration = 1400;
    const tick = (now) => {
      if (gen !== langGen) return;
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = match[1] + fmt(Math.round(target * eased)) + match[3];
      if (p < 1) requestAnimationFrame(tick); else el.textContent = final;
    };
    requestAnimationFrame(tick);
  }

  function initCounters() {
    const items = document.querySelectorAll('[data-count]');
    if (!items.length || reduceMotion || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        io.unobserve(entry.target);
        countUp(entry.target);
      });
    }, { threshold: 0.8 });
    items.forEach((el) => io.observe(el));
  }

  initCards();
  initTypewriter();
  initCounters();
})();
