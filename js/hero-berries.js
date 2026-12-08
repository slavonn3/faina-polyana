/* ==========================================================================
   hero-berries.js — інтерактивний фон банера: ягоди, що падають у морозному повітрі
   Ягоди — справжні фото з Unsplash (вільна ліцензія), фон із них прибирає CDN Unsplash
   (параметр bg-remove), а скрипт лишає на кожному кадрі лише одну найбільшу ягоду й обрізає
   її по контуру. Три плани глибини, як у фото з малою глибиною різкості: далекі ягоди дрібні
   й розмиті, середні — різкі, ближні — великі й розмиті. Плюс «іній» — дрібні сніжинки-боке.
   Курсор розштовхує ягоди, клік — «вибух» ягід, фото фону зсувається за мишею (паралакс).
   Анімація спиняється поза екраном і в неактивній вкладці; при «зменшити рух» — статичний кадр.
   ========================================================================== */
(() => {
  'use strict';

  const heroEl = document.querySelector('[data-hero]');
  const canvas = heroEl && heroEl.querySelector('.hero-canvas');
  if (!canvas || !canvas.getContext) return;

  const ctx = canvas.getContext('2d');
  const photo = heroEl.querySelector('.hero-photo');
  const textBox = heroEl.querySelector('.hero-text');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  const TAU = Math.PI * 2;
  const rand = (a, b) => a + Math.random() * (b - a);
  const canFilter = 'filter' in ctx;

  /* ---------- Ягоди: кадри з фото Unsplash ---------- */
  const CDN = 'https://images.unsplash.com/';
  const SOURCES = [
    ['r', 'photo-1615484476889-2830f980a5e3?rect=792,363,1459,2768'],
    ['r', 'photo-1540416465865-1f102746ce47?rect=966,710,1198,1071'],
    ['r', 'photo-1530983820165-35b7aa38a105?rect=3712,691,798,712'],
    ['r', 'photo-1530983820165-35b7aa38a105?rect=648,1289,788,798'],
    ['r', 'photo-1530983820165-35b7aa38a105?rect=2364,1334,798,705'],
    ['r', 'photo-1530983820165-35b7aa38a105?rect=3271,1351,746,695'],
    ['r', 'photo-1530983820165-35b7aa38a105?rect=1612,2177,731,653'],
    ['r', 'photo-1530983820165-35b7aa38a105?rect=3116,2274,658,646'],
    ['r', 'photo-1615484477676-c6f3c18e8462?rect=1636,1493,953,943'],
    ['r', 'photo-1615484477676-c6f3c18e8462?rect=3176,1783,1076,1005'],
    ['l', 'photo-1530983820165-35b7aa38a105?rect=2955,892,591,550'],
    ['l', 'photo-1530983820165-35b7aa38a105?rect=1534,1058,710,473'],
    ['l', 'photo-1530983820165-35b7aa38a105?rect=2374,2678,772,342'],
    ['k', 'photo-1678380055413-f478bb6b3ba9?rect=1405,218,2395,1794'],
    ['k', 'photo-1678380055413-f478bb6b3ba9?rect=886,1351,3147,1759'],
    ['b', 'photo-1595923610180-8b719b76d033?rect=331,3158,670,526'],
    ['b', 'photo-1595923610180-8b719b76d033?rect=5373,2731,1008,771']
  ];
  const sprites = []; // { type, sharp, far, near, ratio }

  // Лишаємо лише найбільшу «пляму» непрозорих пікселів (одну ягоду) й обрізаємо по ній
  function isolate(img) {
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    const data = g.getImageData(0, 0, w, h);
    const a = data.data;
    const label = new Int32Array(w * h).fill(-1);
    let best = { n: 0, id: -1, x0: 0, y0: 0, x1: 0, y1: 0 };
    let id = 0;
    const stack = [];
    for (let i = 0; i < w * h; i += 1) {
      if (label[i] !== -1 || a[i * 4 + 3] < 60) continue;
      let n = 0; let x0 = w; let y0 = h; let x1 = 0; let y1 = 0;
      label[i] = id; stack.push(i);
      while (stack.length) {
        const k = stack.pop();
        const x = k % w; const y = (k / w) | 0;
        n += 1;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (x > 0 && label[k - 1] === -1 && a[(k - 1) * 4 + 3] >= 60) { label[k - 1] = id; stack.push(k - 1); }
        if (x < w - 1 && label[k + 1] === -1 && a[(k + 1) * 4 + 3] >= 60) { label[k + 1] = id; stack.push(k + 1); }
        if (y > 0 && label[k - w] === -1 && a[(k - w) * 4 + 3] >= 60) { label[k - w] = id; stack.push(k - w); }
        if (y < h - 1 && label[k + w] === -1 && a[(k + w) * 4 + 3] >= 60) { label[k + w] = id; stack.push(k + w); }
      }
      if (n > best.n) best = { n, id, x0, y0, x1, y1 };
      id += 1;
    }
    if (best.id < 0) return null;
    // прибираємо все, що не належить найбільшій плямі (сусідні ягоди, обрізані краї)
    for (let i = 0; i < w * h; i += 1) {
      if (label[i] !== best.id && a[i * 4 + 3] > 0) {
        // м'який край зберігаємо лише поруч із головною плямою
        const x = i % w; const y = (i / w) | 0;
        const near = x >= best.x0 - 2 && x <= best.x1 + 2 && y >= best.y0 - 2 && y <= best.y1 + 2 && label[i] === -1;
        if (!near) a[i * 4 + 3] = 0;
      }
    }
    g.putImageData(data, 0, 0);
    const bw = best.x1 - best.x0 + 1;
    const bh = best.y1 - best.y0 + 1;
    const out = document.createElement('canvas');
    out.width = bw; out.height = bh;
    out.getContext('2d').drawImage(c, best.x0, best.y0, bw, bh, 0, 0, bw, bh);
    return out;
  }

  function variant(src, blur, light) {
    const pad = Math.ceil(blur * 2.5);
    const c = document.createElement('canvas');
    c.width = src.width + pad * 2; c.height = src.height + pad * 2;
    const g = c.getContext('2d');
    if (canFilter) g.filter = `blur(${blur}px) brightness(${light}) saturate(1.08)`;
    g.drawImage(src, pad, pad);
    return { c, pad };
  }

  function loadSprite([type, path]) {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      img.onload = () => {
        try {
          const cut = isolate(img);
          if (!cut || cut.width < 40) return resolve(null);
          resolve({ type, ratio: cut.height / cut.width, sharp: variant(cut, 0, 0.9), far: variant(cut, 2.2, 0.6), near: variant(cut, 6, 0.85) });
        } catch (e) { resolve(null); } // CDN без CORS — просто без цієї ягоди
      };
      img.onerror = () => resolve(null);
      img.src = `${CDN}${path}&w=260&fm=webp&q=82&bg-remove=true`;
    });
  }

  /* ---------- Частинки ---------- */
  let W = 0;
  let H = 0;
  let berries = [];
  let frost = [];
  const pointer = { x: -9999, y: -9999, active: false };
  let textRect = null;

  // план: 0 — далекий, 1 — середній, 2 — ближній
  function pickPlane() {
    const r = Math.random();
    return r < 0.45 ? 0 : r < 0.88 ? 1 : 2;
  }
  const PLANE = [
    { size: [34, 52], speed: [14, 22], alpha: 0.75 },
    { size: [64, 104], speed: [26, 40], alpha: 1 },
    { size: [150, 220], speed: [48, 70], alpha: 0.9 }
  ];

  function makeBerry(spawnTop, plane = pickPlane()) {
    const sp = sprites[Math.floor(Math.random() * sprites.length)];
    const P = PLANE[plane];
    const leafy = sp.type === 'l';
    return {
      sp, plane,
      x: rand(-40, W + 40),
      y: spawnTop ? rand(-260, -60) : rand(-60, H),
      vx: 0, vy: 0,
      base: rand(...P.speed),
      w: rand(...P.size) * (leafy ? 0.8 : sp.type === 'k' ? 1.25 : 1),
      rot: rand(-0.35, 0.35),
      spin: rand(-0.25, 0.25) * (leafy ? 2.4 : 1),
      phase: rand(0, TAU),
      sway: rand(8, 22) * (leafy ? 2 : 1),
      life: Infinity
    };
  }

  function makeFrost(spawnTop) {
    const depth = rand(0.2, 1);
    return { x: rand(0, W), y: spawnTop ? rand(-30, -5) : rand(0, H), r: rand(0.8, 2.6) * (0.5 + depth), vy: rand(8, 22) * depth, phase: rand(0, TAU), a: rand(0.25, 0.7) };
  }

  function burst(x, y) {
    if (!sprites.length) return;
    for (let i = 0; i < 9; i += 1) {
      const b = makeBerry(false, 1);
      const ang = rand(0, TAU);
      const speed = rand(220, 460);
      Object.assign(b, { x, y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed - 160, w: rand(46, 84), spin: rand(-3, 3), life: 2.6, gravity: true });
      berries.push(b);
    }
  }

  function populate() {
    const count = Math.round(Math.min(26, Math.max(9, W / 60)));
    berries = berries.filter((b) => b.life !== Infinity);
    if (sprites.length) for (let i = 0; i < count; i += 1) berries.push(makeBerry(false));
    berries.sort((a, b) => a.plane - b.plane);
  }

  function resize() {
    const rect = heroEl.getBoundingClientRect();
    W = rect.width;
    H = rect.height;
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (textBox) {
      const t = textBox.getBoundingClientRect();
      textRect = { x0: t.left - rect.left - 30, x1: t.right - rect.left + 30, y0: t.top - rect.top - 30, y1: t.bottom - rect.top + 30 };
    }
    frost = Array.from({ length: Math.round(Math.min(90, W / 16)) }, () => makeFrost(false));
    populate();
  }

  /* ---------- Кадр ---------- */
  const REPEL = 170;

  function update(dt) {
    berries.forEach((p) => {
      if (p.gravity) {
        p.vy += 620 * dt;
        p.vx *= 0.99;
        p.life -= dt;
      } else {
        p.vx += -p.vx * 1.4 * dt;
        p.vy += (p.base - p.vy) * 1.4 * dt;
        if (pointer.active && p.plane > 0) {
          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          const d = Math.hypot(dx, dy);
          if (d < REPEL && d > 0.1) {
            const f = (1 - d / REPEL) * (p.plane === 2 ? 700 : 1100) * dt;
            p.vx += (dx / d) * f;
            p.vy += (dy / d) * f;
            p.spin += (dx > 0 ? 1 : -1) * f * 0.003;
          }
        }
        p.phase += dt * 0.8;
        p.spin += (-p.spin * 0.4) * dt + Math.sin(p.phase) * 0.02 * dt;
      }
      p.x += (p.vx + Math.sin(p.phase) * p.sway * 0.5) * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
      if (p.life === Infinity && (p.y > H + 160 || p.x < -260 || p.x > W + 260)) Object.assign(p, makeBerry(true, p.plane));
    });
    berries = berries.filter((p) => p.life > 0 && !(p.gravity && p.y > H + 120));
    frost.forEach((f) => {
      f.phase += dt;
      f.y += f.vy * dt;
      f.x += Math.sin(f.phase) * 6 * dt;
      if (f.y > H + 10) Object.assign(f, makeFrost(true));
    });
  }

  function overText(x, y) {
    return textRect && x > textRect.x0 && x < textRect.x1 && y > textRect.y0 && y < textRect.y1;
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    // іній (боке) позаду ягід
    frost.forEach((f) => {
      ctx.globalAlpha = f.a * (0.75 + 0.25 * Math.sin(f.phase * 2));
      ctx.fillStyle = '#E8F2FF';
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, TAU);
      ctx.fill();
    });
    berries.forEach((p) => {
      const v = p.plane === 0 ? p.sp.far : p.plane === 2 ? p.sp.near : p.sp.sharp;
      const fade = p.life === Infinity ? 1 : Math.min(1, p.life / 0.8);
      const dim = overText(p.x, p.y) && !p.gravity ? 0.35 : 1;   // над заголовком — прозоріше, щоб читалося
      ctx.globalAlpha = PLANE[p.plane].alpha * fade * dim;
      const w = p.w;
      const h = w * p.sp.ratio;
      const scale = w / (v.c.width - v.pad * 2);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.drawImage(v.c, -w / 2 - v.pad * scale, -h / 2 - v.pad * scale, v.c.width * scale, v.c.height * scale);
      ctx.restore();
    });
    ctx.globalAlpha = 1;
  }

  let running = false;
  let visible = true;
  let last = 0;
  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(frame);
  }
  function start() {
    if (running || reduceMotion || !visible || document.hidden) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  }
  function stop() { running = false; }

  /* ---------- Взаємодія ---------- */
  function local(event) {
    const rect = heroEl.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top, rect };
  }
  heroEl.addEventListener('pointermove', (event) => {
    const { x, y, rect } = local(event);
    pointer.x = x; pointer.y = y; pointer.active = true;
    if (photo && !reduceMotion) {
      const mx = (x / rect.width - 0.5) * -22;
      const my = (y / rect.height - 0.5) * -14;
      photo.style.transform = `translate3d(${mx.toFixed(1)}px, ${my.toFixed(1)}px, 0) scale(1.08)`;
    }
  });
  heroEl.addEventListener('pointerleave', () => {
    pointer.active = false;
    if (photo) photo.style.transform = '';
  });
  heroEl.addEventListener('pointerdown', (event) => {
    if (reduceMotion || event.target.closest('a, button')) return;
    const { x, y } = local(event);
    burst(x, y);
  });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) start(); else stop();
    }).observe(heroEl);
  }
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { resize(); if (reduceMotion) { update(0); draw(); } }, 150);
  });

  resize();
  if (reduceMotion) draw(); else start();

  // Ягоди вантажимо після завантаження сторінки — вони не гальмують перший показ банера
  const boot = () => {
    Promise.all(SOURCES.map(loadSprite)).then((list) => {
      list.filter(Boolean).forEach((s) => sprites.push(s));
      if (!sprites.length) return;
      populate();
      if (reduceMotion) { update(0); draw(); }
    });
  };
  if (document.readyState === 'complete') boot(); else window.addEventListener('load', boot, { once: true });
})();
