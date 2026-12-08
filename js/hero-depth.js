/* ==========================================================================
   hero-depth.js — «3D-ефект присутності» для фону банера (холодильна камера)
   Фон — рендер холодильної камери, до нього — карта глибини (світліше = ближче).
   WebGL-шейдер зсуває кожен піксель пропорційно його глибині: ближні стелажі рухаються
   сильніше за дальню стіну, тож за рухом миші (або нахилом телефона) здається, що ти
   стоїш усередині камери й трохи повертаєш голову. Без WebGL лишається звичайне фото.
   ========================================================================== */
(() => {
  'use strict';

  const hero = document.querySelector('[data-hero]');
  const photo = hero && hero.querySelector('.hero-photo');
  const canvas = hero && hero.querySelector('.hero-depth');
  if (!photo || !canvas || !photo.dataset.depth) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: false });
  if (!gl) return;

  const VS = `attribute vec2 p; varying vec2 v; void main(){ v = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;
  // cover-кадрування (як object-fit: cover), зсув за глибиною і легке «дихання» камери
  const FS = `precision mediump float;
    varying vec2 v;
    uniform sampler2D img; uniform sampler2D dep;
    uniform vec2 scale; uniform vec2 shift; uniform vec2 m; uniform float focus;
    void main(){
      vec2 uv = vec2(v.x, 1.0 - v.y) * scale + shift;
      float d = texture2D(dep, uv).r;
      vec2 off = m * (d - focus);
      // два кроки уточнення — менше «розривів» на краях стелажів
      d = texture2D(dep, uv + off).r; off = m * (d - focus);
      d = texture2D(dep, uv + off).r; off = m * (d - focus);
      gl_FragColor = texture2D(img, clamp(uv + off, 0.0, 1.0));
    }`;

  function shader(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  }
  const prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const U = (n) => gl.getUniformLocation(prog, n);
  const uScale = U('scale'); const uShift = U('shift'); const uM = U('m'); const uFocus = U('focus');

  function texture(unit, image) {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
  }

  const load = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });

  let imgW = 16; let imgH = 9;
  const target = { x: 0, y: 0 };
  const cur = { x: 0, y: 0 };
  let running = false;
  let visible = true;
  let t0 = performance.now();

  function resize() {
    const r = hero.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(r.width * dpr);
    canvas.height = Math.round(r.height * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    // object-fit: cover; запас 6 % по краях, щоб зсув не показував межі кадру
    const ca = r.width / r.height; const ia = imgW / imgH;
    let sx = 1; let sy = 1;
    if (ca > ia) sy = ia / ca; else sx = ca / ia;
    sx *= 0.94; sy *= 0.94;
    gl.uniform2f(uScale, sx, sy);
    gl.uniform2f(uShift, (1 - sx) * 0.5, (1 - sy) * 0.5);
  }

  function frame(now) {
    if (!running) return;
    const t = (now - t0) / 1000;
    // плавне наближення до цілі + повільне «погойдування», ніби камера дихає
    cur.x += (target.x - cur.x) * 0.06;
    cur.y += (target.y - cur.y) * 0.06;
    const idleX = Math.sin(t * 0.35) * 0.25;
    const idleY = Math.cos(t * 0.27) * 0.15;
    gl.uniform2f(uM, (cur.x + idleX) * 0.028, (cur.y + idleY) * 0.018);
    gl.uniform1f(uFocus, 0.25);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    requestAnimationFrame(frame);
  }
  function start() { if (!running && visible && !document.hidden) { running = true; requestAnimationFrame(frame); } }
  function stop() { running = false; }

  hero.addEventListener('pointermove', (e) => {
    const r = hero.getBoundingClientRect();
    target.x = ((e.clientX - r.left) / r.width - 0.5) * 2;
    target.y = ((e.clientY - r.top) / r.height - 0.5) * 2;
  });
  hero.addEventListener('pointerleave', () => { target.x = 0; target.y = 0; });
  window.addEventListener('deviceorientation', (e) => {
    if (e.gamma == null) return;
    target.x = Math.max(-1, Math.min(1, e.gamma / 25));
    target.y = Math.max(-1, Math.min(1, (e.beta - 45) / 25));
  });

  const boot = () => {
    Promise.all([load(photo.currentSrc || photo.src), load(photo.dataset.depth)]).then(([img, dep]) => {
      imgW = img.naturalWidth; imgH = img.naturalHeight;
      gl.uniform1i(U('img'), 0); gl.uniform1i(U('dep'), 1);
      texture(0, img); texture(1, dep);
      resize();
      hero.classList.add('depth-on');   // CSS ховає звичайне фото й показує WebGL-полотно
      t0 = performance.now();
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) start(); else stop(); }).observe(hero);
      }
      document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
      window.addEventListener('resize', resize);
      start();
    }).catch(() => { /* лишається звичайне фото */ });
  };
  if (document.readyState === 'complete') boot(); else window.addEventListener('load', boot, { once: true });
})();
