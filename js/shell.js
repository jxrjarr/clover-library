/* Folio — the frame around every signed-in page: sidebar, reading goal, search,
   notifications and the account menu. */
(function () {
  'use strict';
  const F = window.Folio, U = F.util, M = F.motion, B = F.books, S = F.store, UI = F.ui;
  const Shell = F.shell = {};
  const html = U.html;

  const NAV = [
    { key: 'home', href: '#/', label: 'Home', icon: 'home', auth: true },
    { key: 'charts', href: '#/charts', label: 'Top Charts', short: 'Charts', icon: 'chart' },
    { key: 'shelves', href: '#/shelves', label: 'My Shelves', short: 'Shelves', icon: 'book', auth: true },
    { key: 'lists', href: '#/lists', label: 'Lists', icon: 'list', auth: true },
    { key: 'profile', href: '#/profile', label: 'Profile', icon: 'user', auth: true },
    { key: 'login', href: '#/login', label: 'Log In', icon: 'user', guest: true }
  ];
  let active = null;

  function brand(cls, size) {
    return html`<a class="brand ${cls || ''}" href="${S.user() ? '#/' : '#/charts'}" aria-label="Clover Library home"><span class="brand-mark">${U.logo((size || 22) + 6)}</span><span class="brand-name"><span class="brand-script">Clover</span><span class="brand-caps">Library</span></span></a>`;
  }
  Shell.brand = brand;

  function navHtml() {
    const u = S.user();
    return html`<span class="nav-pill" aria-hidden="true"></span>${NAV.filter(function (n) { return u ? !n.guest : !n.auth; }).map(function (n) {
      return html`<a class="nav-item" href="${n.href}" data-nav="${n.key}">${U.icon(n.icon, 20)}<span class="nav-long">${n.label}</span><span class="nav-short">${n.short || n.label}</span></a>`;
    })}`;
  }
  function goalHtml() {
    if (!S.user()) {
      return html`<div class="goal goal--guest"><span class="eyebrow">Just browsing</span><p>Log in to rate books, fill your shelves and track a reading goal.</p><a class="btn btn--primary btn--md btn--block" href="#/login">Log In</a></div>`;
    }
    const st = S.stats();
    return html`<a class="goal" href="#/profile" aria-label="Reading goal: ${st.readThisYear} of ${st.goal} books"><span class="eyebrow">${st.year} Goal</span><span class="goal-line"><b data-goal-count>${st.readThisYear} / ${st.goal}</b> books</span><div class="bar bar--lg"><div class="bar-fill${st.goalRatio > 0 ? '' : ' is-empty'}" data-goal-bar style="--p:${st.goalRatio.toFixed(4)}"></div></div></a>`;
  }
  function toolButtons() {
    const u = S.user();
    if (!u) return html`<a class="btn btn--sm btn--primary" href="#/login">Log In</a>`;
    const n = S.unread();
    return html`<button type="button" class="btn btn--icon" data-bell aria-label="Notifications" aria-haspopup="dialog" aria-expanded="false">${U.icon('bell', 20)}<span class="badge${n ? '' : ' is-zero'}" data-note-badge>${n}</span></button><button type="button" class="avatar" data-avatar aria-label="Account menu" aria-haspopup="menu" aria-expanded="false">${U.initials(u.name)}</button>`;
  }
  /* The search field, bell and avatar that sit in a page header. */
  Shell.tools = function () {
    return html`<div class="head-tools"><label class="search" data-search-field>${U.icon('search', 20, 2.5)}<input type="search" placeholder="Search books, authors, lists" aria-label="Search Clover Library" autocomplete="off" spellcheck="false" enterkeyhint="search"><kbd>/</kbd></label>${toolButtons()}</div>`;
  };

  Shell.render = function () {
    return html`<div class="app"><aside class="sidebar">${brand()}<button type="button" class="side-search" data-search-open>${U.icon('search', 18, 2.5)}<span>Search</span><kbd>${/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K'}</kbd></button><nav class="nav" aria-label="Main">${navHtml()}</nav><div data-goal-slot style="margin-top:auto">${goalHtml()}</div></aside><main class="main" id="main"><div class="topbar">${brand()}<div class="topbar-tools"><button type="button" class="btn btn--sm btn--icon" data-search-open aria-label="Search">${U.icon('search', 18, 2.5)}</button><span data-top-tools class="topbar-tools">${toolButtons()}</span></div></div><div id="view"></div></main></div>`;
  };

  function placePill(instant) {
    const nav = U.$('.nav');
    if (!nav) return;
    const item = active ? nav.querySelector('[data-nav="' + active + '"]') : null;
    M.glide(nav.querySelector('.nav-pill'), item, instant, 'snappy');
  }
  Shell.setActive = function (key, instant) {
    active = key || null;
    U.$$('.nav-item').forEach(function (a) {
      if (a.dataset.nav === active) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    placePill(instant);
  };
  let navWatcher = null;
  Shell.mounted = function () {
    if (navWatcher) navWatcher.disconnect();
    const nav = U.$('.nav');
    if (nav && window.ResizeObserver) { navWatcher = new ResizeObserver(function () { placePill(true); }); navWatcher.observe(nav); }
    Shell.setActive(active, true);
  };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { placePill(true); U.$$('.seg').forEach(function (s) { UI.segSet(s, UI.segValue(s), true); }); });

  /* Refresh the bits of the frame that show who is signed in. */
  Shell.refreshUser = function () {
    const nav = U.$('.nav');
    if (!nav) return;
    const pill = nav.querySelector('.nav-pill');
    if (pill) pill._placed = false;
    nav.innerHTML = String(navHtml());
    U.$('[data-goal-slot]').innerHTML = String(goalHtml());
    U.$$('[data-top-tools]').forEach(function (el) { el.innerHTML = String(toolButtons()); });
    Shell.setActive(active, true);
  };
  function refreshGoal() {
    if (!S.user()) return;
    const st = S.stats();
    U.$$('[data-goal-count]').forEach(function (el) { M.rollText(el, st.readThisYear + ' / ' + st.goal); });
    U.$$('[data-goal-bar]').forEach(function (el) { el.style.setProperty('--p', st.goalRatio.toFixed(4)); el.classList.toggle('is-empty', st.goalRatio <= 0); });
    U.$$('.goal[aria-label]').forEach(function (el) { el.setAttribute('aria-label', 'Reading goal: ' + st.readThisYear + ' of ' + st.goal + ' books'); });
  }
  S.on('book', function (d) { if (d.what === 'status' || d.what === 'restore') refreshGoal(); });
  S.on('goal', refreshGoal);
  S.on('profile', function () {
    const u = S.user();
    if (u) U.$$('.avatar[data-avatar]').forEach(function (el) { el.textContent = U.initials(u.name); });
  });
  S.on('notes', function () {
    const n = S.unread();
    U.$$('[data-note-badge]').forEach(function (el) { el.textContent = n; el.classList.toggle('is-zero', !n); });
  });

  /* ---------- Notifications ---------- */
  function notesHtml() {
    const notes = S.notes();
    if (!notes.length) return html`<div class="search-empty"><b>All caught up</b>New activity on your reviews and shelves shows up here.</div>`;
    return html`${notes.map(function (n) {
      return html`<a class="note${n.read ? ' is-read' : ''}" href="${n.href}" data-note="${n.id}"><span class="note-dot"></span><span class="note-body"><span>${n.text}</span><time>${U.ago(n.at)}</time></span></a>`;
    })}`;
  }
  U.on(document, 'click', '[data-bell]', function (e, btn) {
    const p = UI.popover(btn, html`<div class="pop-head"><b>Notifications</b>${S.unread() ? html`<button type="button" class="linkish" data-read-all>Mark all read</button>` : ''}</div><div data-notes>${notesHtml()}</div>`, { cls: 'pop--wide', align: 'end', label: 'Notifications' });
    if (!p) return;
    p.el.addEventListener('click', function (ev) {
      const all = ev.target.closest('[data-read-all]');
      if (all) {
        S.readAllNotes();
        U.$$('.note', p.el).forEach(function (n) { n.classList.add('is-read'); });
        all.remove();
        return;
      }
      const note = ev.target.closest('[data-note]');
      if (note) { S.readNote(note.dataset.note); p.close(); }
    });
  });

  /* ---------- Account menu ---------- */
  U.on(document, 'click', '[data-avatar]', function (e, btn) {
    const u = S.user();
    if (!u) return;
    UI.menu(btn, [
      { title: u.name + ' · @' + u.username },
      { label: 'Profile', icon: 'user', run: function () { location.hash = '#/profile'; } },
      { label: 'My Shelves', icon: 'book', run: function () { location.hash = '#/shelves'; } },
      { label: 'Lists', icon: 'list', run: function () { location.hash = '#/lists'; } },
      { sep: true },
      { label: 'Log out', icon: 'logout', run: function () { Shell.logout(); } }
    ], { align: 'end', label: 'Account' });
  });
  Shell.logout = function () {
    S.logout();
    UI.toast('You are logged out');
  };

  /* ---------- Search ---------- */
  function listsMatching(q) {
    const n = B.norm(q);
    return n ? S.lists().filter(function (l) { return B.norm(l.name).indexOf(n) >= 0; }) : [];
  }
  function resultsHtml(q) {
    const r = B.search(q), lists = listsMatching(q), trimmed = q.trim();
    if (!trimmed) {
      return html`<div class="search-section">Top rated</div>${B.top(5).map(function (b) { return bookItem(b, ''); })}`;
    }
    if (!r.books.length && !r.authors.length && !lists.length) {
      return html`<div class="search-empty"><b>No matches for “${trimmed}”</b>Check the spelling, or try an author or a genre.</div>`;
    }
    const out = [];
    if (r.books.length) {
      out.push(html`<div class="search-section">Books</div>`);
      r.books.slice(0, 6).forEach(function (b) { out.push(bookItem(b, trimmed)); });
    }
    if (r.authors.length) {
      out.push(html`<div class="search-section">Authors</div>`);
      r.authors.slice(0, 3).forEach(function (a) {
        out.push(html`<a class="search-item" href="#/search/${encodeURIComponent(a.name)}" role="option"><span class="search-ico">${U.icon('user', 16, 2.5)}</span><span class="txt"><span class="t">${B.mark(a.name, trimmed)}</span><span class="a">${U.plural(a.count, 'book')} in Clover Library</span></span></a>`);
      });
    }
    if (lists.length) {
      out.push(html`<div class="search-section">Your lists</div>`);
      lists.slice(0, 3).forEach(function (l) {
        out.push(html`<a class="search-item" href="#/lists/${l.id}" role="option"><span class="search-ico">${U.icon('list', 16, 2.5)}</span><span class="txt"><span class="t">${B.mark(l.name, trimmed)}</span><span class="a">${U.plural(l.books.length, 'book')}</span></span></a>`);
      });
    }
    if (r.books.length > 6) out.push(html`<a class="search-item" href="#/search/${encodeURIComponent(trimmed)}" role="option"><span class="search-ico">${U.icon('arrowRight', 16, 2.5)}</span><span class="txt"><span class="t">See all ${r.books.length} books</span></span></a>`);
    return html`${out}`;
  }
  function bookItem(b, q) {
    return html`<a class="search-item" href="#/book/${b.id}" role="option">${UI.cover(b, 'xs')}<span class="txt"><span class="t">${B.mark(b.title, q)}</span><span class="a">${B.mark(b.author, q)} · ${b.year}</span></span><span class="r">${U.clover(b.precise, 16)} ${b.rating}</span></a>`;
  }

  /* One controller drives both the header field and the ⌘K spotlight. */
  let search = null;
  function openSearch(input, o) {
    if (search && search.input === input) return search;
    if (search) search.close(true);
    const field = input.closest('.search');
    const pop = U.el('<div class="search-pop" role="listbox" aria-label="Search results"><span class="search-hl" aria-hidden="true"></span><div class="search-scroll"></div><div class="search-foot"><span><kbd>↑</kbd><kbd>↓</kbd> to move</span><span><kbd>↵</kbd> to open</span></div></div>');
    const scroll = pop.querySelector('.search-scroll'), hl = pop.querySelector('.search-hl');
    scroll.appendChild(hl);
    (o.host || document.getElementById('overlays')).appendChild(pop);
    const st = M.style(pop);
    let index = -1, closed = false;

    const place = function () {
      if (o.host) return;
      const r = field.getBoundingClientRect(), w = Math.max(r.width, Math.min(380, window.innerWidth - 24));
      pop.style.width = w + 'px';
      pop.style.left = Math.max(12, Math.min(window.innerWidth - w - 18, r.right - w)) + 'px';
      pop.style.top = (r.bottom + 10) + 'px';
    };
    const items = function () { return U.$$('.search-item', scroll); };
    const setActive = function (i, instant) {
      const list = items();
      index = list.length ? U.clamp(i, -1, list.length - 1) : -1;
      list.forEach(function (el, j) { el.classList.toggle('is-active', j === index); el.setAttribute('aria-selected', j === index ? 'true' : 'false'); });
      const el = list[index];
      const hs = M.style(hl);
      if (!el) { hs.to({ opacity: 0 }, 'quick'); hl._on = false; return; }
      const target = { y: el.offsetTop, height: el.offsetHeight };
      if (!hl._on || instant) { hs.set(target); hs.to({ opacity: 1 }, 'quick'); }
      else { hs.to(target, 'snappy'); hs.spring('opacity').to(1, 'quick'); }
      hl._on = true;
      if (el.offsetTop < scroll.scrollTop) scroll.scrollTop = el.offsetTop - 6;
      else if (el.offsetTop + el.offsetHeight > scroll.scrollTop + scroll.clientHeight) scroll.scrollTop = el.offsetTop + el.offsetHeight - scroll.clientHeight + 6;
    };
    const render = function (first) {
      const h0 = pop.offsetHeight;
      hl._on = false; M.style(hl).set({ opacity: 0 });
      Array.prototype.slice.call(scroll.children).forEach(function (c) { if (c !== hl) c.remove(); });
      scroll.insertAdjacentHTML('beforeend', String(resultsHtml(input.value)));
      pop.style.height = '';
      const h1 = pop.offsetHeight;
      if (!first && !M.reduced && Math.abs(h1 - h0) > 1) { st.set({ height: h0 }); st.to({ height: h1 }, 'snappy'); }
      else if ('height' in st.vals) st.set({ height: h1 });
      index = -1;
      if (input.value.trim() && items().length) setActive(0, true);
    };
    const go = function (el) {
      const href = el ? el.getAttribute('href') : (input.value.trim() ? '#/search/' + encodeURIComponent(input.value.trim()) : null);
      if (!href) return;
      api.close();
      input.blur();
      if (location.hash === href) return;
      location.hash = href;
    };
    const onKey = function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setActive(index + 1 >= items().length ? 0 : index + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(index <= 0 ? items().length - 1 : index - 1); }
      else if (e.key === 'Enter') { e.preventDefault(); go(items()[index]); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (input.value && !o.host) { input.value = ''; render(); } else { api.close(); input.blur(); } }
    };
    const onInput = function () { render(); };
    const onDown = function (e) { if (!pop.contains(e.target) && !field.contains(e.target)) api.close(); };
    const onMove = function (e) {
      const el = e.target.closest ? e.target.closest('.search-item') : null;
      if (el) { const i = items().indexOf(el); if (i !== index) setActive(i); }
    };
    const onClick = function (e) {
      const el = e.target.closest('.search-item');
      if (el) { e.preventDefault(); go(el); }
    };
    const onScroll = function (e) { if (e.target === document || !pop.contains(e.target)) place(); };

    const api = search = {
      input: input,
      close: function (instant) {
        if (closed) return;
        closed = true;
        if (search === api) search = null;
        input.removeEventListener('keydown', onKey);
        input.removeEventListener('input', onInput);
        document.removeEventListener('pointerdown', onDown, true);
        window.removeEventListener('resize', place);
        window.removeEventListener('scroll', onScroll, true);
        input.setAttribute('aria-expanded', 'false');
        pop.style.pointerEvents = 'none';
        if (o.onClose) o.onClose();
        if (instant === true || M.reduced || o.host) { st.stop(); pop.remove(); return; }
        st.to({ scale: .96, opacity: 0, y: -6 }, 'quick', { onRest: function () { pop.remove(); } });
      }
    };
    input.addEventListener('keydown', onKey);
    input.addEventListener('input', onInput);
    pop.addEventListener('pointermove', onMove);
    pop.addEventListener('click', onClick);
    setTimeout(function () { if (!closed) document.addEventListener('pointerdown', onDown, true); }, 0);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', onScroll, true);
    input.setAttribute('aria-expanded', 'true');
    place();
    render(true);
    if (!o.host) {
      st.set({ scale: .95, opacity: 0, y: -8 });
      st.to({ scale: 1, opacity: 1, y: 0 }, 'snappy', { presets: { opacity: 'quick' } });
    }
    return api;
  }
  document.addEventListener('focusin', function (e) {
    const input = e.target;
    if (input && input.matches && input.matches('[data-search-field] input')) openSearch(input, {});
  });
  U.on(document, 'click', '[data-search-field] input', function (e, input) { openSearch(input, {}); });
  Shell.closeSearch = function () { if (search) search.close(true); if (spotlight) spotlight.close(true); };

  let spotlight = null;
  Shell.spotlight = function () {
    if (spotlight) { spotlight.close(); return; }
    UI.closePopover(true);
    if (search) search.close(true);
    const opener = document.activeElement;
    const back = U.el('<div class="spotlight-backdrop"></div>');
    const box = U.el(String(html`<div class="spotlight" role="dialog" aria-modal="true" aria-label="Search Clover Library"><label class="search" data-spot-field>${U.icon('search', 22, 2.5)}<input type="search" placeholder="Search books, authors, lists" aria-label="Search Clover Library" autocomplete="off" spellcheck="false" enterkeyhint="search"><kbd>esc</kbd></label></div>`));
    const host = document.getElementById('overlays');
    host.appendChild(back);
    host.appendChild(box);
    void back.offsetWidth;
    back.classList.add('is-open');
    const st = M.style(box), input = box.querySelector('input');
    st.set({ scale: .94, opacity: 0, y: -14 });
    st.to({ scale: 1, opacity: 1, y: 0 }, 'bouncy', { presets: { opacity: 'quick' } });
    let closed = false;
    const api = spotlight = {
      close: function (instant) {
        if (closed) return;
        closed = true;
        spotlight = null;
        back.classList.remove('is-open');
        box.style.pointerEvents = 'none';
        document.removeEventListener('keydown', onKey, true);
        const done = function () { back.remove(); box.remove(); };
        if (instant === true || M.reduced) { st.stop(); done(); }
        else st.to({ scale: .96, opacity: 0, y: -8 }, 'quick', { onRest: done });
        if (controller) controller.close(true);
        if (opener && opener.isConnected && opener.focus && instant !== true) opener.focus({ preventScroll: true });
      }
    };
    const onKey = function (e) { if (e.key === 'Tab') { e.preventDefault(); input.focus(); } };
    document.addEventListener('keydown', onKey, true);
    back.addEventListener('click', function () { api.close(); });
    const controller = openSearch(input, { host: box, onClose: function () { if (!closed) api.close(); } });
    input.focus({ preventScroll: true });
    return api;
  };
  U.on(document, 'click', '[data-search-open]', function () { Shell.spotlight(); });
  document.addEventListener('keydown', function (e) {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '') || (e.target && e.target.isContentEditable);
    if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey) && !e.altKey) {
      if (!U.$('.app')) return;
      e.preventDefault();
      Shell.spotlight();
    } else if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey && U.$('.app') && !U.$('.sheet')) {
      e.preventDefault();
      const field = U.$('[data-search-field] input');
      if (field && field.getClientRects().length) field.focus(); else Shell.spotlight();
    }
  });
})();
