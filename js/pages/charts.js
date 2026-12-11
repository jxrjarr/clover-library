/* Folio — Top Charts: the ranked list, with sorting, genre filters and inline rating. */
(function () {
  'use strict';
  const F = window.Folio, U = F.util, M = F.motion, B = F.books, S = F.store, UI = F.ui;
  const html = U.html;
  F.pages = F.pages || {};

  const FIRST = 6;
  const TICK = U.raw('<svg viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="M5 12l5 5 9-10"></path></svg>');
  const SORTS = [
    { key: 'rating', label: 'Library rating' },
    { key: 'votes', label: 'Most ratings' },
    { key: 'year', label: 'Year published' },
    { key: 'mine', label: 'Your rating' }
  ];
  /* Kept between visits, so coming back from a book lands on the same list. */
  const state = { sort: 'rating', genre: 'all', hideRead: false, expanded: false };

  function sortLabel() { return SORTS.filter(function (s) { return s.key === state.sort; })[0].label; }
  function visible() {
    let list = B.all.slice();
    if (state.genre !== 'all') list = list.filter(function (b) { return b.genres.indexOf(state.genre) >= 0; });
    if (state.hideRead) list = list.filter(function (b) { return S.entry(b.id).status !== 'read'; });
    if (state.sort === 'votes') list.sort(function (a, b) { return b.votes - a.votes; });
    else if (state.sort === 'year') list.sort(function (a, b) { return b.year - a.year || a.rank - b.rank; });
    else if (state.sort === 'mine') list.sort(function (a, b) { return (S.entry(b.id).rating || 0) - (S.entry(a.id).rating || 0) || a.rank - b.rank; });
    return list;
  }
  function footLabel(total) {
    if (state.expanded) return 'Show fewer';
    const plain = state.sort === 'rating' && state.genre === 'all' && !state.hideRead;
    return plain ? 'Show ranks ' + (FIRST + 1) + '–' + total : 'Show ' + (total - FIRST) + ' more';
  }
  function row(b) {
    return html`<div class="chart-row" role="listitem" data-key="${b.id}"><span class="chart-rank">${b.rank}</span><a class="chart-book" href="#/book/${b.id}">${UI.cover(b, 'sm')}<span class="chart-book-text"><span class="t">${b.title}</span><span class="a">${b.author} · ${b.year}</span></span></a><span class="chart-rating">${UI.avgClover(b, 22)}<b data-avg="${b.id}">${b.rating}</b><span data-votes-n="${b.id}">(${b.votesLabel})</span></span>${UI.clovers(b.id, 20, 'Your rating for ' + b.title)}${UI.shelfBtn(b.id)}</div>`;
  }
  function emptyText() {
    if (state.hideRead && state.genre !== 'all') return 'You have read every ' + state.genre + ' book on the chart. Nicely done.';
    if (state.hideRead) return 'You have read the whole chart. That is a hundred classics.';
    return 'No books match this filter.';
  }

  F.pages.charts = {
    title: 'Top Charts', nav: 'charts',
    /* Lets another page open the chart already filtered (the genre link on a book page). */
    filter: function (genre) {
      state.genre = B.genresInUse.indexOf(genre) >= 0 ? genre : 'all';
      state.sort = 'rating';
      state.expanded = false;
    },
    render: function () {
      if (!S.user()) { state.hideRead = false; if (state.sort === 'mine') state.sort = 'rating'; }
      const list = visible(), shown = state.expanded ? list : list.slice(0, FIRST);
      return html`<div class="page page--charts">
        <header class="page-head page-head--end" data-enter>
          <div class="page-head-text"><h1 class="h1">${UI.hl('*Clover Library* Top ' + B.all.length)}</h1><p class="sub">The classics members rate highest, ranked live from their ratings</p></div>
          <div class="chart-tools">
            <button type="button" class="btn control" data-sort aria-haspopup="menu" aria-expanded="false"><span>Sort by</span><b data-bind>${sortLabel()}</b>${U.icon('chevDown', 16, 3, 'class="chev"')}</button>
            <label class="btn btn--meadow control control--check check"><input type="checkbox" class="sr-only" data-hide-read ${state.hideRead ? U.raw('checked') : ''}><span class="check-box">${TICK}</span>Hide books I've read</label>
          </div>
        </header>
        <div class="chips" role="group" aria-label="Filter by genre" data-enter>
          ${['all'].concat(B.genresInUse).map(function (g) {
            return html`<button type="button" class="chip" data-genre="${g}" aria-pressed="${state.genre === g ? 'true' : 'false'}">${g === 'all' ? 'All genres' : g}</button>`;
          })}
        </div>
        <section class="table-card" data-enter aria-label="Ranked books">
          <div class="table-inner">
            <div class="chart-head" aria-hidden="true"><span>Rank</span><span>Book</span><span>Library rating</span><span>Your rating</span><span>Shelf</span></div>
            <div data-rows role="list">${shown.map(row)}</div>
            <div class="chart-empty" data-empty ${list.length ? U.raw('hidden') : ''}>${UI.empty('check', 'Nothing left to show', emptyText(), html`<button type="button" class="btn btn--sm btn--meadow" data-clear>Clear filters</button>`)}</div>
            <div class="chart-foot" data-foot ${list.length > FIRST ? '' : U.raw('hidden')}><button type="button" class="btn btn--sm" data-more><span data-bind>${footLabel(list.length)}</span></button></div>
          </div>
        </section>
      </div>`;
    },
    mount: function (root) {
      const rows = U.$('[data-rows]', root), foot = U.$('[data-foot]', root), empty = U.$('[data-empty]', root);
      const card = U.$('.table-card', root), hide = U.$('[data-hide-read]', root);
      let timer = 0;

      function apply() {
        const list = visible(), shown = state.expanded ? list : list.slice(0, FIRST);
        M.flip(function () { return U.$$('.chart-row', rows); }, function () {
          UI.reconcile(rows, shown, function (b) { return b.id; }, function (b) { return U.el(String(row(b))); });
        });
        empty.hidden = list.length > 0;
        if (!list.length) U.$('.empty span', empty).textContent = emptyText();
        foot.hidden = list.length <= FIRST;
        M.rollText(U.$('[data-bind]', foot), footLabel(list.length));
        U.$$('.chip', root).forEach(function (c) { c.setAttribute('aria-pressed', c.dataset.genre === state.genre ? 'true' : 'false'); });
        UI.reveal(U.$('.chip[aria-pressed="true"]', root));
        hide.checked = state.hideRead;
        M.rollText(U.$('[data-sort] [data-bind]', root), sortLabel());
      }

      U.on(root, 'click', '[data-sort]', function (e, btn) {
        UI.menu(btn, SORTS.map(function (s) {
          return {
            label: s.label, checked: state.sort === s.key,
            run: function () {
              if (s.key === 'mine' && !UI.requireAuth('sort by your own ratings')) return;
              state.sort = s.key;
              apply();
            }
          };
        }), { label: 'Sort by' });
      });
      hide.addEventListener('change', function () {
        if (hide.checked && !UI.requireAuth('hide the books you have read')) { hide.checked = false; return; }
        state.hideRead = hide.checked;
        apply();
      });
      U.on(root, 'click', '.chip', function (e, chip) {
        if (state.genre === chip.dataset.genre) return;
        state.genre = chip.dataset.genre;
        apply();
      });
      U.on(root, 'click', '[data-clear]', function () {
        state.genre = 'all'; state.hideRead = false;
        apply();
      });
      U.on(root, 'click', '[data-more]', function () {
        state.expanded = !state.expanded;
        apply();
        if (!state.expanded) {
          const top = card.getBoundingClientRect().top + window.scrollY - 96;
          if (window.scrollY > top) window.scrollTo({ top: Math.max(0, top), behavior: M.reduced ? 'auto' : 'smooth' });
        }
      });
      /* Arriving with a genre already picked (from a book page), its chip may be off to the side on a phone. */
      UI.reveal(U.$('.chip[aria-pressed="true"]', root), true);
      /* With "hide read" on, a book you just finished leaves the list a beat later. */
      const off = S.on('book', function (d) {
        if (!state.hideRead || (d.what !== 'status' && d.what !== 'restore')) return;
        clearTimeout(timer);
        timer = setTimeout(apply, 650);
      });
      return function () { off(); clearTimeout(timer); };
    }
  };
})();
