/* Folio — routing: which page is on screen, and how one page becomes the next.
   Addresses live in the hash (#/charts, #/book/dracula) so the app also runs from a file. */
(function () {
  'use strict';
  const F = window.Folio, U = F.util, M = F.motion, S = F.store, UI = F.ui, Shell = F.shell;
  const R = F.router = {};
  const app = document.getElementById('app');

  /* depth says how far "in" a page is: going deeper pushes, coming back pops. */
  const ROUTES = [
    { name: 'home', re: /^\/?$/, auth: true, depth: 0 },
    { name: 'login', re: /^\/login\/?$/, depth: 0 },
    { name: 'charts', re: /^\/charts\/?$/, depth: 0 },
    { name: 'book', re: /^\/book\/([^/]+)\/?$/, keys: ['id'], depth: 2 },
    { name: 'shelves', re: /^\/shelves(?:\/([^/]+))?\/?$/, keys: ['tab'], auth: true, depth: 0 },
    { name: 'lists', re: /^\/lists\/?$/, auth: true, depth: 0 },
    { name: 'list', re: /^\/lists\/([^/]+)\/?$/, keys: ['id'], auth: true, depth: 1 },
    { name: 'profile', re: /^\/profile\/?$/, auth: true, depth: 0 },
    { name: 'search', re: /^\/search(?:\/(.*))?$/, keys: ['q'], depth: 1 }
  ];
  function parse(hash) {
    const path = String(hash || '').replace(/^#/, '') || '/';
    for (let i = 0; i < ROUTES.length; i++) {
      const r = ROUTES[i], m = r.re.exec(path);
      if (!m) continue;
      const params = {};
      (r.keys || []).forEach(function (k, j) {
        let v = m[j + 1] || '';
        try { v = decodeURIComponent(v); } catch (e) { /* keep the raw text */ }
        params[k] = v;
      });
      return { name: r.name, params: params, auth: !!r.auth, depth: r.depth };
    }
    return { name: 'notfound', params: {}, auth: false, depth: 0 };
  }
  function here() { return location.hash || '#/'; }
  function titleOf(page, route) {
    const t = typeof page.title === 'function' ? page.title(route.params) : page.title;
    return (t ? t + ' · ' : '') + 'Clover Library';
  }

  let current = null;          /* { hash, route, page, cleanup, from } */
  let shellFor;                /* undefined: no frame; null: guest frame; id: that member's frame */
  let intent = 0;              /* when the last deliberate navigation (a click, or code) happened */
  let lastLink = null;         /* the link that was clicked, so its cover can grow into the book page */
  let restore = false;         /* the next page should come back at its old scroll position */
  let next = null;             /* where a guest was heading before being asked to log in */
  let stopReveal = null;
  const scrolls = new Map();

  function onScreen(el) {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;
  }
  function view() { return document.getElementById('view') || app; }
  function coverOf(id, link) {
    const sel = '[data-cover="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]';
    const root = view();
    let el = null;
    if (link && link.isConnected && root.contains(link)) {
      el = link.querySelector(sel);
      if (!el) { const box = link.closest('[data-key], .hero'); el = box ? box.querySelector(sel) : null; }
    }
    if (!el || !onScreen(el)) el = U.$$(sel, root).filter(onScreen)[0] || null;
    return el;
  }

  function show(hash, force) {
    const route = parse(hash), user = S.user();
    if (route.auth && !user) { next = hash; R.go('#/login', { replace: true }); return; }
    if (route.name === 'login' && user) { R.go(R.next(), { replace: true }); return; }

    const page = F.pages[route.name] || F.pages.notfound;
    const prev = current;
    /* A guest who stops browsing to log in comes back to the page they were on. */
    if (route.name === 'login' && prev && prev.route.name !== 'login' && shellFor === null && !next) next = prev.hash;
    const traverse = !!prev && !force && performance.now() - intent > 1200;   /* the browser's Back / Forward */
    const back = traverse || restore;
    const link = lastLink;
    restore = false; lastLink = null;

    /* Same page with new parameters: let it change in place. */
    if (prev && !force && prev.route.name === route.name && page.update && page.update(route.params) !== false) {
      prev.hash = hash; prev.route = route;
      document.title = titleOf(page, route);
      return;
    }

    let kind = null;
    if (prev) {
      const a = prev.route;
      if ((a.name === 'login') !== (route.name === 'login')) kind = 'auth';
      else if (force) kind = 'tab';
      else if (route.depth > a.depth || (route.name === 'book' && a.name === 'book' && !traverse)) kind = 'push';
      else if (route.depth < a.depth) kind = 'pop';
      else kind = 'tab';
      if (!force) scrolls.set(prev.hash, window.scrollY);
    }
    const y = force ? window.scrollY : back ? (scrolls.get(hash) || 0) : 0;
    const instant = back || !!force;

    /* A book's cover travels between the list it was tapped in and its own page. */
    const morph = !!kind && kind !== 'auth' && M.canMorph && !M.reduced;
    let landed = null;
    if (morph && route.name === 'book' && prev.route.name !== 'book') {
      const from = coverOf(route.params.id, link);
      if (from) from.style.viewTransitionName = 'cover';
    }

    const update = function () {
      if (prev && prev.cleanup) { try { prev.cleanup(); } catch (e) { console.error(e); } }
      if (stopReveal) { stopReveal(); stopReveal = null; }
      UI.closePopover(true); UI.closeSheets(); Shell.closeSearch();

      const framed = route.name !== 'login';
      const who = framed ? (user ? user.id : null) : undefined;
      if (who !== shellFor) {
        app.innerHTML = framed ? String(Shell.render()) : '';
        shellFor = who;
        if (framed) Shell.mounted();
      }
      const host = framed ? document.getElementById('view') : app;
      let markup;
      try { markup = String(page.render(route.params)); }
      catch (e) { console.error(e); markup = String(F.pages.notfound.render()); }
      host.innerHTML = markup;
      document.title = titleOf(page, route);
      if (framed) Shell.setActive(page.nav || null, !prev || kind === 'auth');
      window.scrollTo(0, y);

      /* A page is mounted on its own root element, never on the frame around it, so every
         listener it attaches is discarded with the page instead of leaking into the next one. */
      let cleanup = null;
      try { cleanup = page.mount ? page.mount(host.firstElementChild || host, route.params, { instant: instant }) : null; }
      catch (e) { console.error(e); }
      UI.segInit(host);
      UI.fillBars(host, instant);
      stopReveal = M.reveal(host, { instant: instant || kind === 'pop', delay: kind ? 40 : 0 });
      current = { hash: hash, route: route, page: page, cleanup: cleanup, from: prev ? prev.hash : null };

      if (morph && prev.route.name === 'book' && route.name !== 'book') {
        landed = coverOf(prev.route.params.id, null);
        if (landed) landed.style.viewTransitionName = 'cover';
      }
    };

    if (!kind) { update(); return; }
    M.viewTransition(kind, update, function () { if (landed) landed.style.viewTransitionName = ''; });
  }

  /* Go somewhere from code. */
  R.go = function (hash, o) {
    intent = performance.now();
    lastLink = null;
    if (here() === hash) { show(hash, true); return; }
    if (o && o.replace) location.replace(hash); else location.hash = hash;
  };
  /* Change the address without changing the page (a tab inside a page). */
  R.rewrite = function (hash) {
    if (!current || current.hash === hash) return;
    try { history.replaceState(history.state, '', hash); } catch (e) { return; }
    current.hash = hash;
    current.route = parse(hash);
  };
  /* Draw the current page again (the signed-in member's data was replaced). */
  R.refresh = function () {
    if (shellFor !== undefined) Shell.refreshUser();
    show(here(), true);
  };
  R.next = function () { const n = next; next = null; return n && parse(n).name !== 'login' ? n : '#/'; };
  R.current = function () { return current; };

  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target && e.target.closest ? e.target.closest('a[href^="#/"]') : null;
    if (!a || a.target === '_blank') return;
    const href = a.getAttribute('href');
    intent = performance.now();
    lastLink = a;
    if (href === here()) {
      /* Tapping the page you are already on takes you back to its top. */
      e.preventDefault();
      if (window.scrollY > 0) window.scrollTo({ top: 0, behavior: M.reduced ? 'auto' : 'smooth' });
      return;
    }
    /* Heading back up to the page you came from returns you to where you were on it. */
    restore = !!current && current.from === href && parse(href).depth < current.route.depth && !a.hasAttribute('data-fresh');
  });

  R.start = function () {
    window.addEventListener('hashchange', function () { show(here()); });
    show(here());
  };
})();
