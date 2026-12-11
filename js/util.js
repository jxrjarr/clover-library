/* Folio — small helpers shared by every module. */
(function () {
  'use strict';
  const F = window.Folio = window.Folio || {};
  const U = F.util = {};

  /* ---------- Safe HTML templates ----------
     U.html`<b>${userText}</b>` escapes every interpolated value unless it is
     itself the result of U.html / U.raw, so user-written text can never inject markup. */
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  U.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ESC[c]);
  function Raw(s) { this.s = s; }
  Raw.prototype.toString = function () { return this.s; };
  U.raw = s => new Raw(String(s == null ? '' : s));
  function render(v) {
    if (v == null || v === false || v === true) return '';
    if (v instanceof Raw) return v.s;
    if (Array.isArray(v)) return v.map(render).join('');
    return U.esc(v);
  }
  U.html = function (strings) {
    let out = strings[0];
    for (let i = 1; i < strings.length; i++) out += render(arguments[i]) + strings[i];
    return new Raw(out);
  };

  /* ---------- DOM ---------- */
  U.$ = (sel, root) => (root || document).querySelector(sel);
  U.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  U.el = function (markup) {
    const t = document.createElement('template');
    t.innerHTML = String(markup).trim();
    return t.content.firstElementChild;
  };
  /* Delegated listener; returns a function that removes it. */
  U.on = function (root, type, sel, fn, opts) {
    const h = function (e) {
      const t = e.target && e.target.closest ? e.target.closest(sel) : null;
      if (t && root.contains(t)) fn(e, t);
    };
    root.addEventListener(type, h, opts);
    return () => root.removeEventListener(type, h, opts);
  };
  U.nextFrame = fn => requestAnimationFrame(() => requestAnimationFrame(fn));
  U.debounce = function (fn, ms) {
    let t = 0;
    return function () { const a = arguments; clearTimeout(t); t = setTimeout(() => fn.apply(null, a), ms); };
  };

  /* ---------- Numbers, text, dates ---------- */
  U.clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  U.fmtCount = n => (n >= 1000 ? (n / 1000).toFixed(1) + 'K' : String(n));
  U.plural = (n, one, many) => n + ' ' + (n === 1 ? one : (many || one + 's'));
  U.initials = function (name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    /* First two words, as the design shows it: "Juan Dela Cruz" is JD. */
    const a = parts[0][0], b = parts.length > 1 ? parts[1][0] : (parts[0][1] || '');
    return (a + b).toUpperCase();
  };
  U.firstName = name => String(name || '').trim().split(/\s+/)[0] || 'reader';
  U.uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

  U.DAY = 86400000;
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  U.fmtDate = function (ts, withYear) {
    const d = new Date(ts);
    const s = MONTHS[d.getMonth()] + ' ' + d.getDate();
    return (withYear || d.getFullYear() !== new Date().getFullYear()) ? s + ', ' + d.getFullYear() : s;
  };
  U.fmtMonthYear = ts => { const d = new Date(ts); return MONTHS[d.getMonth()] + ' ' + d.getFullYear(); };
  U.dayKey = function (ts) {
    const d = new Date(ts);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };
  U.ago = function (ts) {
    const s = (Date.now() - ts) / 1000;
    if (s < 60) return 'Just now';
    if (s < 3600) return Math.floor(s / 60) + 'm ago';
    if (s < 86400) return Math.floor(s / 3600) + 'h ago';
    if (s < 86400 * 6) return DAYS[new Date(ts).getDay()];
    return U.fmtDate(ts);
  };
  U.greeting = function () {
    const h = new Date().getHours();
    return h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  };

  /* ---------- Deterministic randomness (stable placeholder data) ---------- */
  U.hash = function (s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  };
  U.prng = function (seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  /* ---------- SHA-256 (synchronous, so it also works from file://) ---------- */
  U.sha256 = function (input) {
    const rot = (v, n) => (v >>> n) | (v << (32 - n));
    const maxWord = Math.pow(2, 32);
    const H = U.sha256.h = U.sha256.h || [];
    const K = U.sha256.k = U.sha256.k || [];
    let primes = K.length;
    const composite = {};
    for (let c = 2; primes < 64; c++) {
      if (!composite[c]) {
        for (let i = 0; i < 313; i += c) composite[i] = c;
        H[primes] = (Math.pow(c, 0.5) * maxWord) | 0;
        K[primes++] = (Math.pow(c, 1 / 3) * maxWord) | 0;
      }
    }
    const bytes = new TextEncoder().encode(String(input));
    let str = '';
    for (let i = 0; i < bytes.length; i++) str += String.fromCharCode(bytes[i]);
    const bitLength = str.length * 8;
    str += '\x80';
    while (str.length % 64 - 56) str += '\x00';
    const words = [];
    for (let i = 0; i < str.length; i++) words[i >> 2] |= str.charCodeAt(i) << (((3 - i) % 4) * 8);
    words[words.length] = (bitLength / maxWord) | 0;
    words[words.length] = bitLength;
    let hash = H.slice(0, 8);
    for (let j = 0; j < words.length;) {
      const w = words.slice(j, j += 16);
      const old = hash;
      hash = hash.slice(0, 8);
      for (let i = 0; i < 64; i++) {
        const w15 = w[i - 15], w2 = w[i - 2];
        const a = hash[0], e = hash[4];
        const t1 = hash[7]
          + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25))
          + ((e & hash[5]) ^ ((~e) & hash[6]))
          + K[i]
          + (w[i] = (i < 16) ? w[i] : (
            w[i - 16] + (rot(w15, 7) ^ rot(w15, 18) ^ (w15 >>> 3)) + w[i - 7] + (rot(w2, 17) ^ rot(w2, 19) ^ (w2 >>> 10))
          ) | 0);
        const t2 = (rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash = [(t1 + t2) | 0].concat(hash);
        hash[4] = (hash[4] + t1) | 0;
      }
      for (let i = 0; i < 8; i++) hash[i] = (hash[i] + old[i]) | 0;
    }
    let out = '';
    for (let i = 0; i < 8; i++) {
      for (let j = 3; j + 1; j--) {
        const b = (hash[i] >> (j * 8)) & 255;
        out += (b < 16 ? '0' : '') + b.toString(16);
      }
    }
    return out;
  };

  /* ---------- Icons (same hand as the design: round caps, 24px grid) ---------- */
  const BOOK = '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"></path><path d="M4 19V5"></path><path d="M8 7h7"></path>';
  const ICONS = {
    home: '<path d="M3 11l9-7 9 7"></path><path d="M5 10v10h14V10"></path><path d="M10 20v-6h4v6"></path>',
    chart: '<path d="M5 20V11M12 20V4M19 20v-6"></path><path d="M3 20h18"></path>',
    book: BOOK,
    bookLines: BOOK + '<path d="M8 11h5"></path>',
    list: '<path d="M9 6h12M9 12h12M9 18h12"></path><path d="M4 6h.01M4 12h.01M4 18h.01"></path>',
    user: '<circle cx="12" cy="8" r="4"></circle><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"></path>',
    search: '<circle cx="11" cy="11" r="7"></circle><path d="M20 20l-4-4"></path>',
    bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"></path><path d="M10 21h4"></path>',
    check: '<path d="M5 12l5 5 9-10"></path>',
    plus: '<path d="M12 5v14M5 12h14"></path>',
    minus: '<path d="M5 12h14"></path>',
    chevLeft: '<path d="M15 5l-7 7 7 7"></path>',
    chevDown: '<path d="M6 9l6 6 6-6"></path>',
    x: '<path d="M6 6l12 12M18 6L6 18"></path>',
    bookmark: '<path d="M6 3h12v18l-6-4-6 4z"></path>',
    trash: '<path d="M4 7h16"></path><path d="M9 7V4h6v3"></path><path d="M6 7l1 13h10l1-13"></path>',
    pencil: '<path d="M4 20l1-4L16 5l3 3L8 19z"></path><path d="M14 7l3 3"></path>',
    logout: '<path d="M10 4H5v16h5"></path><path d="M14 8l4 4-4 4"></path><path d="M18 12H9"></path>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"></rect><path d="M8 11V8a4 4 0 0 1 8 0v3"></path>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"></path><path d="M20 4v7h-7"></path>',
    arrowRight: '<path d="M5 12h14"></path><path d="M13 6l6 6-6 6"></path>',
    flag: '<path d="M5 21V4"></path><path d="M5 4h12l-2 4 2 4H5"></path>',
    warn: '<path d="M12 4l9 16H3z"></path><path d="M12 10v5"></path><path d="M12 18h.01"></path>'
  };
  U.icon = function (name, size, sw, attrs) {
    size = size || 20;
    return U.raw('<svg aria-hidden="true" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' +
      (sw || 2.25) + '" stroke-linecap="round" stroke-linejoin="round"' + (attrs ? ' ' + attrs : '') + '>' + ICONS[name] + '</svg>');
  };
  /* Same icon, but its strokes can be drawn in with .draw / .is-on. */
  U.drawIcon = function (name, size, sw, cls) {
    const body = ICONS[name].replace(/<path /g, '<path pathLength="1" ');
    return U.raw('<svg aria-hidden="true" class="draw ' + (cls || '') + '" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' +
      (sw || 2.5) + '" stroke-linecap="round" stroke-linejoin="round">' + body + '</svg>');
  };
  /* ---------- Clovers ----------
     A rating is a clover with as many leaves as the rating: a 1 is a single leaf, a 5 a five-leaf
     clover. Each leaf is a heart with its point at the middle, the leaves spread evenly round it,
     with a stem below. n of 0 (no rating yet) draws an empty three-leaf outline. */
  const LEAF = 'M0 0C-1.6-1.4-5.2-3.4-5.2-6.6-5.2-9.2-1.8-10.4 0-7.8 1.8-10.4 5.2-9.2 5.2-6.6 5.2-3.4 1.6-1.4 0 0z';
  const VEIN = 'M-2.3-5.7 0-4 2.3-5.7';
  const SPARK = 'M20.4 .9l.85 2.2 2.2.85-2.2.85-.85 2.2-.85-2.2-2.2-.85 2.2-.85z';
  /* For each number of leaves: where the middle sits, how big the leaves are, which way each one points, and the stem. */
  const CLOVER = {
    1: { x: 12, y: 16.6, s: 1.3, a: [0], stem: 'M12 16.6c.3 2 1.1 3.6 2.6 5' },
    2: { x: 12, y: 15, s: .95, a: [-54, 54], stem: 'M12 15c.2 2.8.9 4.9 2.3 6.9' },
    3: { x: 12, y: 12.6, s: .92, a: [0, 120, 240], stem: 'M12 12.6c.4 3.6 1.6 6.4 3.5 9.2' },
    4: { x: 12, y: 12, s: .88, a: [45, 135, 225, 315], stem: 'M12 12c.3 4 1.4 7.2 3.4 9.8' },
    5: { x: 12, y: 12.2, s: .79, a: [0, 72, 144, 216, 288], stem: 'M12 12c.3 4 1.4 7.2 3.4 9.8' }
  };
  /* The logo: the book icon, its cover holding a four-leaf clover. 24-unit grid, like U.icon. */
  const BOOK_COVER = 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z';
  const LOGO_AT = { x: 11.6, y: 10.5, s: .5 };
  U.logo = function (size) {
    const leaves = [45, 135, 225, 315].map(a => '<path class="logo-leaf" transform="translate(' + LOGO_AT.x + ' ' + LOGO_AT.y + ') rotate(' + a + ') scale(' + LOGO_AT.s + ')" d="' + LEAF + '"></path>').join('');
    return U.raw('<svg class="logo" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" aria-hidden="true">' +
      '<path class="logo-book" d="' + BOOK_COVER + '"></path><path class="logo-stem" d="M11.6 10.5c.3 2.1 1.1 3.7 2.6 5.1"></path>' + leaves + '</svg>');
  };
  U.leavesOf = function (n) { return n > 0 ? Math.max(1, Math.min(5, Math.round(n))) : 0; };
  U.clover = function (n, size, cls) {
    const k = U.leavesOf(n), c = CLOVER[k || 3];
    let leaves = '';
    c.a.forEach(function (a, i) {
      leaves += '<g transform="translate(' + c.x + ' ' + c.y + ') rotate(' + a + ') scale(' + c.s + ')"><g class="leaf" style="--i:' + i + '"><path d="' + LEAF + '"></path><path class="vein" d="' + VEIN + '"></path></g></g>';
    });
    return U.raw('<svg aria-hidden="true" class="clover clover--' + (k || 'none') + (size < 20 ? ' clover--sm' : '') + (cls ? ' ' + cls : '') +
      '" width="' + size + '" height="' + size + '" viewBox="0 0 24 24"><path class="stem" d="' + c.stem + '"></path>' + leaves +
      (k === 5 ? '<path class="spark" d="' + SPARK + '"></path>' : '') + '</svg>');
  };
  U.spinner = () => U.raw('<span class="spinner" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>');
})();
