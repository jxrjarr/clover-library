/* Folio — motion.
   One spring engine drives everything that moves. Springs are described the way
   SwiftUI describes them (a perceptual duration and a bounce), they keep their
   velocity when they are retargeted mid-flight, and the same curves are sampled
   into CSS linear() easings so plain CSS transitions feel identical. */
(function () {
  'use strict';
  const F = window.Folio = window.Folio || {};
  const M = F.motion = {};

  /* ---------- Reduce Motion ---------- */
  const mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  let override = null; // null follows the system, true/false is the member's own setting
  M.reduced = !!(mq && mq.matches);
  function syncReduced() {
    M.reduced = override == null ? !!(mq && mq.matches) : override;
    document.documentElement.classList.toggle('reduce-motion', M.reduced);
  }
  if (mq) {
    if (mq.addEventListener) mq.addEventListener('change', syncReduced);
    else if (mq.addListener) mq.addListener(syncReduced);
  }
  M.setReduced = function (value) { override = value; syncReduced(); };

  /* ---------- Spring presets ---------- */
  const PRESETS = {
    quick:       { duration: .2,  bounce: 0 },
    interactive: { duration: .15, bounce: .1 },
    snappy:      { duration: .28, bounce: .16 },
    smooth:      { duration: .42, bounce: 0 },
    bouncy:      { duration: .36, bounce: .32 },
    pop:         { duration: .36, bounce: .48 },
    gentle:      { duration: .55, bounce: .08 }
  };
  const FALLBACK = {
    quick: 'cubic-bezier(.3, .8, .3, 1)',
    interactive: 'cubic-bezier(.3, .8, .3, 1)',
    snappy: 'cubic-bezier(.2, .9, .25, 1)',
    smooth: 'cubic-bezier(.22, 1, .36, 1)',
    bouncy: 'cubic-bezier(.34, 1.56, .64, 1)',
    pop: 'cubic-bezier(.34, 1.8, .64, 1)',
    gentle: 'cubic-bezier(.22, 1, .36, 1)'
  };
  const resolved = {};
  function resolve(p) {
    if (!p) p = 'snappy';
    const named = typeof p === 'string';
    if (named && resolved[p]) return resolved[p];
    const def = named ? (PRESETS[p] || PRESETS.snappy) : p;
    const d = def.duration, b = def.bounce || 0;
    const out = { k: Math.pow(2 * Math.PI / d, 2), c: 4 * Math.PI * (1 - b) / d };
    if (named) resolved[p] = out;
    return out;
  }

  /* ---------- Springs as CSS easings ---------- */
  const LINEAR_OK = !!(window.CSS && CSS.supports && CSS.supports('transition-timing-function', 'linear(0, 1)'));
  function unitStep(k, c, t) {
    const w = Math.sqrt(k), z = c / (2 * w);
    if (z < 1) {
      const wd = w * Math.sqrt(1 - z * z);
      return 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + (z * w / wd) * Math.sin(wd * t));
    }
    return 1 - Math.exp(-w * t) * (1 + w * t);
  }
  const easings = {};
  M.easing = function (name) {
    name = name || 'smooth';
    if (easings[name]) return easings[name];
    const s = resolve(name);
    let T = .12;
    for (let t = 3; t > .1; t -= .004) {
      if (Math.abs(unitStep(s.k, s.c, t) - 1) > .0012) { T = t + .004; break; }
    }
    let css = FALLBACK[name] || FALLBACK.smooth;
    if (LINEAR_OK) {
      const n = Math.max(24, Math.min(72, Math.round(T * 90)));
      const pts = [];
      for (let i = 0; i <= n; i++) pts.push(i === n ? 1 : +unitStep(s.k, s.c, T * i / n).toFixed(4));
      css = 'linear(' + pts.join(', ') + ')';
    }
    return (easings[name] = { duration: T, ms: Math.round(T * 1000), css: css });
  };
  (function install() {
    if (!LINEAR_OK) return;
    const st = document.documentElement.style;
    ['snappy', 'smooth', 'bouncy', 'pop'].forEach(function (n) {
      const e = M.easing(n);
      st.setProperty('--ease-' + n, e.css);
      st.setProperty('--t-' + n, e.ms + 'ms');
    });
  })();

  /* ---------- The ticker ---------- */
  const active = new Set();
  const dirty = new Set();
  let raf = 0, last = 0, ticking = false;
  function tick(now) {
    raf = 0;
    const dt = Math.max(.001, Math.min(.064, (now - last) / 1000));
    last = now;
    ticking = true;
    active.forEach(function (sp) { sp.step(dt); });
    ticking = false;
    dirty.forEach(function (st) { st.apply(); });
    dirty.clear();
    if (active.size && !raf) raf = requestAnimationFrame(tick);
  }
  function wake(sp) {
    active.add(sp);
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
  }

  /* ---------- A single spring ---------- */
  function Spring(value, eps, onUpdate) {
    this.x = value; this.v = 0; this.target = value;
    this.k = 0; this.c = 0; this.eps = eps || .01;
    this.onUpdate = onUpdate; this.onRest = null; this.moving = false;
  }
  Spring.prototype.to = function (target, preset, onRest) {
    const p = resolve(preset);
    this.k = p.k; this.c = p.c; this.target = target; this.onRest = onRest || null;
    if (M.reduced) { this.finish(true); return this; }
    if (!this.moving) { this.moving = true; wake(this); }
    return this;
  };
  Spring.prototype.set = function (value) {
    this.x = this.target = value; this.v = 0; this.onRest = null;
    this.moving = false; active.delete(this);
    this.onUpdate(value, 0);
    return this;
  };
  Spring.prototype.finish = function (async) {
    this.x = this.target; this.v = 0; this.moving = false; active.delete(this);
    this.onUpdate(this.x, 0);
    const cb = this.onRest; this.onRest = null;
    if (cb) { if (async) Promise.resolve().then(cb); else cb(); }
  };
  Spring.prototype.step = function (dt) {
    const n = Math.ceil(dt / .004), h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += (-this.k * (this.x - this.target) - this.c * this.v) * h;
      this.x += this.v * h;
    }
    if (Math.abs(this.x - this.target) < this.eps && Math.abs(this.v) < this.eps * 20) this.finish(false);
    else this.onUpdate(this.x, this.v);
  };
  M.spring = function (value, onUpdate, eps) { return new Spring(value, eps, onUpdate); };

  /* ---------- Springs bound to an element's style ---------- */
  const DEFAULTS = { x: 0, y: 0, scale: 1, scaleX: 1, scaleY: 1, rotate: 0, rotateX: 0, rotateY: 0, opacity: 1 };
  const EPS = { x: .1, y: .1, width: .1, height: .1, scale: .0015, scaleX: .0015, scaleY: .0015, rotate: .05, rotateX: .05, rotateY: .05, opacity: .004 };
  function Styler(el) { this.el = el; this.vals = {}; this.springs = {}; this.token = 0; this.persp = 0; }
  Styler.prototype.spring = function (k) {
    const self = this;
    if (!this.springs[k]) {
      if (!(k in this.vals)) this.vals[k] = k in DEFAULTS ? DEFAULTS[k] : 0;
      this.springs[k] = new Spring(this.vals[k], EPS[k], function (x) { self.vals[k] = x; if (ticking) dirty.add(self); else self.apply(); });
    }
    return this.springs[k];
  };
  Styler.prototype.get = function (k) { return k in this.vals ? this.vals[k] : DEFAULTS[k] || 0; };
  Styler.prototype.set = function (props) {
    for (const k in props) {
      this.vals[k] = props[k];
      if (this.springs[k]) { const sp = this.springs[k]; sp.x = sp.target = props[k]; sp.v = 0; sp.onRest = null; sp.moving = false; active.delete(sp); }
    }
    this.apply();
    return this;
  };
  Styler.prototype.to = function (props, preset, opts) {
    opts = opts || {};
    const self = this, token = ++this.token;
    let pending = 0, armed = false;
    const done = function () {
      if (--pending === 0 && armed && self.token === token && opts.onRest) opts.onRest();
    };
    for (const k in props) {
      pending++;
      this.spring(k).to(props[k], (opts.presets && opts.presets[k]) || preset, done);
    }
    armed = true;
    if (pending === 0 && opts.onRest) Promise.resolve().then(opts.onRest);
    return this;
  };
  Styler.prototype.velocity = function (k, v) { this.spring(k).v = v; return this; };
  Styler.prototype.stop = function () {
    for (const k in this.springs) { const sp = this.springs[k]; sp.moving = false; sp.onRest = null; active.delete(sp); }
    return this;
  };
  Styler.prototype.apply = function () {
    const v = this.vals, s = this.el.style;
    let t = '';
    if (v.x || v.y) t += 'translate3d(' + (v.x || 0).toFixed(2) + 'px,' + (v.y || 0).toFixed(2) + 'px,0) ';
    if (v.rotateX) t += 'rotateX(' + v.rotateX.toFixed(2) + 'deg) ';
    if (v.rotateY) t += 'rotateY(' + v.rotateY.toFixed(2) + 'deg) ';
    if (v.rotate) t += 'rotate(' + v.rotate.toFixed(2) + 'deg) ';
    const sx = (v.scale == null ? 1 : v.scale) * (v.scaleX == null ? 1 : v.scaleX);
    const sy = (v.scale == null ? 1 : v.scale) * (v.scaleY == null ? 1 : v.scaleY);
    if (sx !== 1 || sy !== 1) t += 'scale(' + sx.toFixed(4) + ',' + sy.toFixed(4) + ')';
    if (t && this.persp) t = 'perspective(' + this.persp + 'px) ' + t;
    s.transform = t;
    if ('opacity' in v) s.opacity = String(Math.max(0, Math.min(1, v.opacity)));
    if ('width' in v) s.width = v.width.toFixed(2) + 'px';
    if ('height' in v) s.height = v.height.toFixed(2) + 'px';
  };
  const stylers = new WeakMap();
  M.style = function (el) {
    let s = stylers.get(el);
    if (!s) { s = new Styler(el); stylers.set(el, s); }
    return s;
  };

  /* ---------- Gliding selection (segmented thumbs, the sidebar pill) ---------- */
  M.glide = function (thumb, target, instant, preset) {
    const st = M.style(thumb);
    if (!target) {
      if (thumb._placed) st.to({ opacity: 0 }, 'quick');
      thumb._placed = false;
      return;
    }
    const r = { x: target.offsetLeft, y: target.offsetTop, width: target.offsetWidth, height: target.offsetHeight };
    if (!r.width || !r.height) return;
    if (!thumb._placed) {
      st.set(r);
      if (instant) st.set({ opacity: 1 }); else st.to({ opacity: 1 }, 'quick');
    } else if (instant) {
      r.opacity = 1; st.set(r);
    } else {
      st.to(r, preset || 'snappy');
      st.spring('opacity').to(1, 'quick');
    }
    thumb._placed = true;
  };

  /* ---------- Web Animations with spring easings ---------- */
  M.play = function (el, keyframes, o) {
    o = o || {};
    if (M.reduced || !el || !el.animate) return null;
    const e = M.easing(o.preset || 'smooth');
    const timing = {
      duration: o.duration || e.ms,
      delay: o.delay || 0,
      easing: o.easing || e.css,
      fill: o.fill || 'backwards'
    };
    if (o.composite) timing.composite = o.composite;
    try { return el.animate(keyframes, timing); }
    catch (err) {
      delete timing.composite; timing.easing = 'ease-out';
      try { return el.animate(keyframes, timing); } catch (err2) { return null; }
    }
  };

  /* Staggered entrance. Transforms are added on top of whatever the element already has. */
  M.enter = function (els, o) {
    o = o || {};
    els = els instanceof Element ? [els] : Array.prototype.slice.call(els || []);
    els.forEach(function (el, i) {
      el.classList.remove('will-enter');
      if (M.reduced) return;
      const delay = (o.delay || 0) + Math.min(i, 14) * (o.stagger == null ? 40 : o.stagger);
      const y = o.y == null ? 14 : o.y, x = o.x || 0, s = o.scale == null ? 1 : o.scale;
      M.play(el, [{ opacity: 0 }, { opacity: 1 }], { duration: o.fade || 280, delay: delay, easing: 'cubic-bezier(.3, .7, .4, 1)' });
      M.play(el, [{ transform: 'translate3d(' + x + 'px,' + y + 'px,0) scale(' + s + ')' }, { transform: 'none' }],
        { preset: o.preset || 'smooth', delay: delay, composite: 'add' });
    });
  };

  /* Reveal every [data-enter] inside root: what is on screen staggers in now,
     the rest waits until it scrolls into view. Returns a cleanup function. */
  M.reveal = function (root, o) {
    o = o || {};
    const els = Array.prototype.slice.call(root.querySelectorAll('[data-enter]'));
    if (M.reduced || o.instant || !els.length) return function () {};
    const vh = window.innerHeight, now = [], later = [];
    els.forEach(function (el) {
      const r = el.getBoundingClientRect();
      (r.top < vh - 24 && r.bottom > -40 ? now : later).push(el);
    });
    M.enter(now, { delay: o.delay || 0, stagger: o.stagger == null ? 45 : o.stagger, y: o.y });
    if (!later.length || !window.IntersectionObserver) { later.forEach(function (el) { el.classList.remove('will-enter'); }); return function () {}; }
    later.forEach(function (el) { el.classList.add('will-enter'); });
    const io = new IntersectionObserver(function (entries) {
      const hits = entries.filter(function (e) { return e.isIntersecting; }).map(function (e) { return e.target; });
      hits.forEach(function (el) { io.unobserve(el); });
      if (hits.length) M.enter(hits, { stagger: 50, y: 18 });
    }, { rootMargin: '0px 0px -6% 0px' });
    later.forEach(function (el) { io.observe(el); });
    return function () { io.disconnect(); };
  };

  /* FLIP: run mutate(), then spring every element from where it was to where it is. */
  M.flip = function (getEls, mutate, o) {
    o = o || {};
    if (M.reduced) { mutate(); return; }
    const before = getEls(), first = new Map(), vh = window.innerHeight;
    before.forEach(function (el) { first.set(el, el.getBoundingClientRect()); });
    before.forEach(function (el) { if (el._flip) { el._flip.cancel(); el._flip = null; } });
    mutate();
    let n = 0;
    getEls().forEach(function (el) {
      const a = first.get(el), b = el.getBoundingClientRect();
      const visible = (b.bottom > -120 && b.top < vh + 120) || (a && a.bottom > -120 && a.top < vh + 120);
      if (!visible) return;
      if (!a) {
        if (o.enter !== false) M.enter(el, { y: 0, scale: .96, delay: 60 + Math.min(n, 10) * 16, preset: 'snappy' });
        n++;
        return;
      }
      const dx = a.left - b.left, dy = a.top - b.top;
      if (Math.abs(dx) < .5 && Math.abs(dy) < .5) return;
      el._flip = M.play(el, [{ transform: 'translate3d(' + dx + 'px,' + dy + 'px,0)' }, { transform: 'none' }],
        { preset: o.preset || 'snappy', delay: Math.min(n, 12) * (o.stagger || 0), fill: 'both' });
      if (el._flip) el._flip.onfinish = function () { if (el._flip) { el._flip.cancel(); el._flip = null; } };
      n++;
    });
  };

  /* Height collapse / expand for rows that come and go. */
  M.collapseOut = function (el, done) {
    const finish = function () { if (el.parentNode) el.parentNode.removeChild(el); if (done) done(); };
    if (M.reduced || !el.animate || !el.offsetHeight) { finish(); return; }
    const h = el.offsetHeight, cs = getComputedStyle(el);
    el.style.overflow = 'hidden'; el.style.pointerEvents = 'none';
    const a = M.play(el, [
      { height: h + 'px', opacity: 1, paddingTop: cs.paddingTop, paddingBottom: cs.paddingBottom, borderBottomWidth: cs.borderBottomWidth },
      { height: '0px', opacity: 0, paddingTop: '0px', paddingBottom: '0px', borderBottomWidth: '0px' }
    ], { preset: 'smooth', fill: 'forwards' });
    if (!a) { finish(); return; }
    a.onfinish = finish; a.oncancel = finish;
  };
  M.expandIn = function (el) {
    if (M.reduced || !el.animate) return;
    const h = el.offsetHeight;
    if (!h) return;
    el.style.overflow = 'hidden';
    const a = M.play(el, [{ height: '0px', opacity: 0 }, { height: h + 'px', opacity: 1 }], { preset: 'smooth' });
    const clear = function () { el.style.overflow = ''; };
    if (a) { a.onfinish = clear; a.oncancel = clear; } else clear();
  };

  /* A little emphasis: the element pops and settles. */
  M.bump = function (el, amount) {
    if (!el) return;
    M.play(el, [{ transform: 'scale(' + (amount || 1.22) + ')' }, { transform: 'none' }], { preset: 'pop', composite: 'add', fill: 'none' });
  };
  M.shake = function (el) {
    if (!el) return;
    el.classList.remove('is-shaking');
    void el.offsetWidth;
    el.classList.add('is-shaking');
    const off = function () { el.classList.remove('is-shaking'); el.removeEventListener('animationend', off); };
    el.addEventListener('animationend', off);
    setTimeout(off, 700);
  };

  /* ---------- Rolling text (numbers tick over instead of snapping) ---------- */
  function tokens(s) { return s.match(/\d+|\D+/g) || []; }
  const DIGITS = /^\d+$/;
  M.rollText = function (el, text, dir) {
    if (!el) return;
    text = String(text);
    const old = el._roll != null ? el._roll : el.textContent;
    if (old === text) return;
    el._roll = text;
    if (M.reduced || !el.animate || !el.isConnected || document.hidden || !el.getClientRects().length) { el.textContent = text; return; }
    const a = tokens(old), b = tokens(text);
    const aligned = a.length === b.length && a.every(function (t, i) { return t === b[i] || (DIGITS.test(t) && DIGITS.test(b[i])); });
    if (dir == null) {
      dir = 1;
      if (aligned) {
        for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { dir = +b[i] < +a[i] ? -1 : 1; break; }
      }
    }
    const cells = aligned ? b.map(function (t, i) { return [a[i], t]; }) : [[old, text]];
    const e = M.easing('bouncy');
    el.textContent = '';
    let n = 0;
    cells.forEach(function (pair) {
      if (pair[0] === pair[1]) { el.appendChild(document.createTextNode(pair[1])); return; }
      const cell = document.createElement('span'); cell.className = 'roll-cell';
      const nu = document.createElement('span'); nu.className = 'roll-new'; nu.textContent = pair[1];
      const ol = document.createElement('span'); ol.className = 'roll-old'; ol.textContent = pair[0]; ol.setAttribute('aria-hidden', 'true');
      cell.appendChild(nu); cell.appendChild(ol); el.appendChild(cell);
      const d = n++ * 34;
      ol.animate([{ transform: 'translateY(0)', opacity: 1, filter: 'blur(0px)' }, { transform: 'translateY(' + (-dir * 60) + '%)', opacity: 0, filter: 'blur(2px)' }],
        { duration: 190, delay: d, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'both' });
      nu.animate([{ transform: 'translateY(' + (dir * 60) + '%)', opacity: 0, filter: 'blur(2px)' }, { transform: 'translateY(0)', opacity: 1, filter: 'blur(0px)' }],
        { duration: e.ms, delay: d + 50, easing: e.css, fill: 'backwards' });
    });
    const token = el._rollToken = (el._rollToken || 0) + 1;
    setTimeout(function () { if (el._rollToken === token && el._roll === text) el.textContent = text; }, e.ms + 120 + n * 34);
  };

  /* Count a number up from zero the first time a figure appears. */
  M.countUp = function (el, text) {
    text = String(text);
    const m = text.match(/^(\D*)(\d+(?:\.\d+)?)(.*)$/);
    if (M.reduced || !m || !el.isConnected) { el.textContent = text; return; }
    const to = parseFloat(m[2]), dec = (m[2].split('.')[1] || '').length;
    el._roll = text;
    const sp = new Spring(0, Math.max(to, 1) / 400, function (x) { el.textContent = m[1] + Math.max(0, x).toFixed(dec) + m[3]; });
    const fin = function () { el.textContent = text; };
    el.textContent = m[1] + (0).toFixed(dec) + m[3];
    sp.to(to, { duration: .7, bounce: 0 }, fin);
  };

  /* ---------- Press: a tap always shows its pressed state, however brief ---------- */
  const PRESS = '.btn, .chip, .shelf-btn, .goal:not(.goal--guest), .list-card:not(.list-card--new)';
  const MIN_PRESS = 130;
  document.addEventListener('pointerdown', function (e) {
    if (e.button) return;
    const el = e.target && e.target.closest ? e.target.closest(PRESS) : null;
    if (!el || el.disabled) return;
    const t0 = performance.now();
    let released = false;
    el.classList.add('is-pressed');
    const up = function () {
      if (released) return;
      released = true;
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', up, true);
      el.removeEventListener('pointerleave', up);
      setTimeout(function () { el.classList.remove('is-pressed'); }, Math.max(0, MIN_PRESS - (performance.now() - t0)));
    };
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', up, true);
    el.addEventListener('pointerleave', up);
  }, true);
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || e.repeat) return;
    const el = e.target && e.target.closest ? e.target.closest(PRESS) : null;
    if (!el || el.disabled) return;
    el.classList.add('is-pressed');
    setTimeout(function () { el.classList.remove('is-pressed'); }, MIN_PRESS);
  }, true);

  /* ---------- Cover tilt (pointer-driven, with a moving highlight) ---------- */
  M.tilt = function (wrap) {
    const cover = wrap.querySelector('.cover');
    if (!cover) return function () {};
    const base = parseFloat(wrap.dataset.rotate || '0');
    const st = M.style(cover);
    st.persp = 900;
    st.set({ rotate: base });
    let rect = null;
    const move = function (e) {
      if (e.pointerType === 'touch' || M.reduced) return;
      rect = rect || wrap.getBoundingClientRect();
      const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      st.to({ rotateY: (px - .5) * 24, rotateX: (.5 - py) * 18, scale: 1.045, rotate: base * .35 }, 'interactive');
      wrap.style.setProperty('--gx', (px * 100).toFixed(1) + '%');
      wrap.style.setProperty('--gy', (py * 100).toFixed(1) + '%');
      wrap.classList.add('is-hot');
    };
    const leave = function () {
      rect = null;
      wrap.classList.remove('is-hot');
      st.to({ rotateX: 0, rotateY: 0, scale: 1, rotate: base }, 'bouncy');
    };
    wrap.addEventListener('pointermove', move);
    wrap.addEventListener('pointerleave', leave);
    window.addEventListener('scroll', leave, { passive: true });
    return function () {
      wrap.removeEventListener('pointermove', move);
      wrap.removeEventListener('pointerleave', leave);
      window.removeEventListener('scroll', leave);
      st.stop();
    };
  };

  /* ---------- Drag helpers ---------- */
  M.rubber = function (x, limit) { return (1 - 1 / (x * .55 / limit + 1)) * limit; };
  M.tracker = function () {
    const pts = [];
    return {
      add: function (v) {
        const t = performance.now();
        pts.push([t, v]);
        while (pts.length > 2 && t - pts[0][0] > 90) pts.shift();
      },
      velocity: function () {
        if (pts.length < 2) return 0;
        const a = pts[0], b = pts[pts.length - 1], dt = (b[0] - a[0]) / 1000;
        return dt > .004 ? (b[1] - a[1]) / dt : 0;
      }
    };
  };

  /* ---------- Confetti, in house colours ---------- */
  M.confetti = function (origin, count) {
    if (M.reduced) return;
    const r = origin && origin.getBoundingClientRect ? origin.getBoundingClientRect() : null;
    const ox = r ? r.left + r.width / 2 : window.innerWidth / 2;
    const oy = r ? r.top + r.height / 2 : window.innerHeight * .4;
    const layer = document.createElement('div');
    layer.className = 'confetti';
    layer.setAttribute('aria-hidden', 'true');
    const colors = ['#2A7D3F', '#B9DEB1', '#7BB087', '#FFFFFF', '#DCEFD5', '#E4B43A', '#C6F24E'];
    const parts = [];
    for (let i = 0; i < (count || 46); i++) {
      const el = document.createElement('i');
      const size = 7 + Math.random() * 8;
      el.style.width = size.toFixed(1) + 'px';
      el.style.height = (Math.random() < .35 ? size * .45 : size).toFixed(1) + 'px';
      el.style.background = colors[i % colors.length];
      if (Math.random() < .22) el.style.borderRadius = '50%';
      const ang = -Math.PI / 2 + (Math.random() - .5) * 2.2;
      const speed = 380 + Math.random() * 640;
      parts.push({ el: el, x: ox, y: oy, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, r: Math.random() * 360, vr: (Math.random() - .5) * 900, life: 0, ttl: 1.1 + Math.random() * .7 });
      layer.appendChild(el);
    }
    document.body.appendChild(layer);
    let prev = performance.now();
    function frame(now) {
      const dt = Math.min(.05, Math.max(.001, (now - prev) / 1000));
      prev = now;
      let alive = 0;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        p.life += dt;
        if (p.life > p.ttl) { p.el.style.opacity = '0'; continue; }
        alive++;
        const drag = Math.exp(-1.7 * dt);
        p.vx *= drag; p.vy = p.vy * drag + 1500 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
        p.el.style.opacity = String(Math.min(1, (p.ttl - p.life) / .3));
        p.el.style.transform = 'translate3d(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px,0) rotate(' + p.r.toFixed(0) + 'deg)';
      }
      if (alive) requestAnimationFrame(frame); else layer.remove();
    }
    requestAnimationFrame(frame);
  };

  /* ---------- Page-to-page transitions ---------- */
  let vtCount = 0;
  M.canMorph = !!document.startViewTransition;
  M.viewTransition = function (kind, update, done) {
    const root = document.documentElement;
    const run = function () { try { update(); } catch (err) { console.error(err); } };
    const after = function () { if (done) { try { done(); } catch (err) { console.error(err); } } };
    if (!document.startViewTransition || document.hidden) { run(); after(); return Promise.resolve(); }
    const id = ++vtCount;
    /* With Reduce Motion on, pages cross-fade in place instead of sliding. */
    root.dataset.nav = M.reduced ? 'fade' : (kind || 'tab');
    let t;
    try { t = document.startViewTransition(run); }
    catch (err) { run(); delete root.dataset.nav; after(); return Promise.resolve(); }
    const clear = function () { if (vtCount === id) delete root.dataset.nav; after(); };
    t.finished.then(clear, clear);
    t.ready.catch(function () {});
    return t.updateCallbackDone.catch(function () {});
  };

  syncReduced();
})();
