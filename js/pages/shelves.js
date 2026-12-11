/* Folio — My Shelves: everything you have read, are reading, want to read or gave up on. */
(function () {
  'use strict';
  const F = window.Folio, U = F.util, M = F.motion, B = F.books, S = F.store, UI = F.ui;
  const html = U.html;
  F.pages = F.pages || {};

  const TABS = ['all', 'read', 'reading', 'want', 'dnf'];
  const TAB_LABEL = { all: 'All', read: 'Read', reading: 'Reading', want: 'Want to Read', dnf: 'Did Not Finish' };
  const EMPTY = {
    all: ['Your shelves are empty', 'Rate or shelve a book and it lands here.'],
    read: ['No finished books yet', 'Mark a book as Read and it joins this shelf.'],
    reading: ['Nothing in progress', 'Start a book and track it page by page.'],
    want: ['Nothing on your wish list', 'Tap Want to Read on any book to save it for later.'],
    dnf: ['Nothing abandoned', 'Books you decide not to finish are kept here, no judgement.']
  };
  let tab = 'all';

  function action(id) {
    const e = S.entry(id);
    if (e.status === 'reading') return { action: 'progress', label: 'Update progress', cls: '' };
    if (e.status === 'want') return { action: 'start', label: 'Start reading', cls: '' };
    return e.review ? { action: 'review', label: 'Edit review', cls: '' } : { action: 'review', label: 'Write review', cls: ' btn--meadow' };
  }
  function actionBtn(id) {
    const a = action(id);
    return html`<button type="button" class="btn btn--xs${a.cls}" data-action="${a.action}" data-id="${id}" data-label="${a.label}">${a.label}</button>`;
  }
  function row(item) {
    const b = item.book;
    return html`<div class="srow" role="listitem" data-key="${b.id}"><a class="srow-book" href="#/book/${b.id}">${UI.cover(b, 'sm')}<span class="srow-book-text"><span class="t">${b.title}</span><span class="a">${b.author}</span></span></a><span class="srow-avg">${UI.avgClover(b, 18)}<span data-avg="${b.id}">${b.rating}</span></span><span class="srow-mine">${UI.clovers(b.id, 18, 'Your rating for ' + b.title)}</span><span class="srow-status">${UI.badge(b.id)}</span><span class="srow-date" data-date>${S.dateLabel(item.entry)}</span><span class="srow-act">${actionBtn(b.id)}</span></div>`;
  }
  function stats() {
    const s = S.stats();
    return { read: String(s.readThisYear), avg: s.avg, reviews: String(s.reviews), streak: s.streak + 'd' };
  }
  function emptyHtml() {
    const t = EMPTY[tab];
    return UI.empty('book', t[0], t[1], html`<a class="btn btn--sm btn--meadow" href="#/charts">Browse the Top Charts</a>`);
  }

  F.pages.shelves = {
    title: 'My Shelves', nav: 'shelves',
    render: function (p) {
      tab = TABS.indexOf(p.tab) >= 0 ? p.tab : 'all';
      const c = S.counts(), st = stats(), items = S.shelf(tab), year = new Date().getFullYear();
      return html`<div class="page page--shelves">
        <header class="page-head page-head--end" data-enter>
          <div class="page-head-text"><h1 class="h1">${UI.hl('*My* Shelves')}</h1><p class="sub">Every book you've read, are reading, or want to read.</p></div>
          <button type="button" class="btn btn--primary" data-new-list>${U.icon('plus', 18, 3)}New list</button>
        </header>
        <div class="stat-row">
          <div class="stat-card" data-enter><span class="k">Read in ${year}</span><span class="v" data-stat="read">${st.read}</span></div>
          <div class="stat-card stat-card--meadow" data-enter><span class="k">Avg rating given</span><span class="v" data-stat="avg">${st.avg}</span></div>
          <div class="stat-card stat-card--sprout" data-enter><span class="k">Reviews written</span><span class="v" data-stat="reviews">${st.reviews}</span></div>
          <div class="stat-card stat-card--moss" data-enter><span class="k">Reading streak</span><span class="v" data-stat="streak">${st.streak}</span></div>
        </div>
        <div data-enter style="display:flex">${UI.seg({ name: 'shelf-tab', cls: 'seg--tabs', label: 'Shelf', tabs: true, value: tab, options: TABS.map(function (t) { return { value: t, label: TAB_LABEL[t], count: c[t] }; }) })}</div>
        <section class="table-card table-card--sm" data-enter aria-label="Books on this shelf">
          <div class="table-inner table-inner--wide">
            <div class="shelf-head" aria-hidden="true"><span>Book</span><span>Average</span><span>My rating</span><span>Status</span><span>Date</span><span>Review</span></div>
            <div data-rows role="list">${items.map(row)}</div>
            <div class="shelf-empty" data-empty ${items.length ? U.raw('hidden') : ''}>${emptyHtml()}</div>
          </div>
        </section>
      </div>`;
    },
    mount: function (root, p, o) {
      const rows = U.$('[data-rows]', root), empty = U.$('[data-empty]', root), seg = U.$('[data-seg="shelf-tab"]', root);
      let timer = 0;
      if (!(o && o.instant)) U.$$('[data-stat]', root).forEach(function (el) { M.countUp(el, el.textContent); });

      function refreshRow(id) {
        const el = rows.querySelector('[data-key="' + id + '"]');
        if (!el) return;
        const e = S.entry(id), a = action(id), btn = U.$('.srow-act .btn', el);
        M.rollText(U.$('[data-date]', el), S.dateLabel(e));
        if (btn && btn.dataset.label !== a.label) U.$('.srow-act', el).innerHTML = String(actionBtn(id));
      }
      function apply() {
        const items = S.shelf(tab);
        M.flip(function () { return U.$$('.srow', rows); }, function () {
          UI.reconcile(rows, items, function (it) { return it.book.id; }, function (it) { return U.el(String(row(it))); });
        });
        empty.hidden = items.length > 0;
        if (!items.length) empty.innerHTML = String(emptyHtml());
      }
      function numbers() {
        const c = S.counts(), st = stats();
        TABS.forEach(function (t) { M.rollText(U.$('[data-seg-count="' + t + '"]', seg), String(c[t])); });
        Object.keys(st).forEach(function (k) { M.rollText(U.$('[data-stat="' + k + '"]', root), st[k]); });
      }
      function setTab(next, silent) {
        if (TABS.indexOf(next) < 0) next = 'all';
        if (next === tab) return;
        tab = next;
        if (!silent) F.router.rewrite('#/shelves' + (tab === 'all' ? '' : '/' + tab));
        apply();
      }

      seg.addEventListener('seg:change', function (e) { setTab(e.detail.value); });
      U.on(root, 'click', '[data-new-list]', function () { F.pages.lists.newList(); });
      const off = S.on('book', function (d) {
        numbers();
        refreshRow(d.id);
        /* Let the badge finish changing before the row moves to its new place. */
        clearTimeout(timer);
        timer = setTimeout(function () { apply(); refreshRow(d.id); }, d.what === 'status' || d.what === 'restore' ? 380 : 0);
      });
      F.pages.shelves._setTab = function (next) { UI.segSet(seg, TABS.indexOf(next) >= 0 ? next : 'all'); setTab(next, true); };
      return function () { off(); clearTimeout(timer); F.pages.shelves._setTab = null; };
    },
    /* Same page, different shelf: switch tabs in place instead of reloading the view. */
    update: function (p) {
      if (!F.pages.shelves._setTab) return false;
      F.pages.shelves._setTab(p.tab || 'all');
      return true;
    }
  };
})();
