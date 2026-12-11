/* Folio — Home: the book of the week, your shelves at a glance, and what you are reading. */
(function () {
  'use strict';
  const F = window.Folio, U = F.util, M = F.motion, B = F.books, S = F.store, UI = F.ui, Shell = F.shell;
  const html = U.html;
  F.pages = F.pages || {};
  const SHELVES = ['read', 'reading', 'want', 'dnf'];

  function subline() {
    const c = S.counts();
    if (!c.all) return 'Your shelves are empty. The Top Charts are a good place to start.';
    return (c.reading ? U.plural(c.reading, 'book') + ' in progress' : 'Nothing in progress') + ' · ' + c.want + ' on your Want to Read shelf';
  }
  function readingRow(b) {
    return html`<div class="reading-row" data-key="${b.id}"><a href="#/book/${b.id}" tabindex="-1" aria-hidden="true">${UI.cover(b, 'sm')}</a><div class="reading-meta"><a href="#/book/${b.id}">${b.title}</a><span>${b.author}</span></div><div class="reading-progress"><span class="where" data-where="${b.id}">${S.where(b.id)}</span>${UI.bar(S.progress(b.id).ratio, '', b.id)}</div><button type="button" class="btn btn--sm" data-action="progress" data-id="${b.id}" aria-label="Update progress for ${b.title}">Update</button></div>`;
  }
  function readingEmpty() {
    const hasWant = S.counts().want > 0;
    return html`<div data-reading-empty>${UI.empty('bookLines', 'Nothing in progress', hasWant ? 'Start a book from your Want to Read shelf and it shows up here.' : 'Find your next book on the Top Charts and it shows up here.',
      hasWant ? html`<a class="btn btn--sm btn--meadow" href="#/shelves/want">Open Want to Read</a>` : html`<a class="btn btn--sm btn--meadow" href="#/charts">Browse Top Charts</a>`)}</div>`;
  }

  F.pages.home = {
    title: 'Home', nav: 'home',
    render: function () {
      const u = S.user(), b = B.ofTheWeek(), c = S.counts(), reading = S.shelf('reading');
      return html`<div class="page page--home">
        <header class="page-head" data-enter>
          <div class="page-head-text"><h1 class="h1">${UI.hl(U.greeting() + ', *' + UI.hlText(U.firstName(u.name)) + '*')}</h1><p class="sub" data-sub>${subline()}</p></div>
          ${Shell.tools()}
        </header>
        <div class="row row--stretch">
          <section class="hero" data-enter aria-label="Book of the week">
            <a class="hero-cover tilt" href="#/book/${b.id}" aria-label="${b.title}">${UI.cover(b, 'lg', { eager: true, glare: true })}</a>
            <div class="hero-body">
              <div class="tags"><span class="tag tag--moss tag--caps">Book of the Week</span><a class="tag" href="#/charts">#${b.rank} on Top Charts</a></div>
              <div class="hero-title"><h2>${b.title}</h2><span class="byline"><span class="by">by</span> <span class="author">${b.author}</span> <span class="spec">${b.year} · ${b.genre}</span></span></div>
              <div class="hero-ratings">
                <div class="score">${UI.avgClover(b, 32)}<span class="score-num" data-avg="${b.id}">${b.rating}</span><span class="score-meta"><b>/ 5</b><span data-votes="${b.id}">${B.ratingsLabel(b)}</span></span></div>
                <span class="vr" aria-hidden="true"></span>
                <div class="your-rating"><span class="label">Your rating</span>${UI.clovers(b.id, 24, 'Your rating for ' + b.title)}</div>
              </div>
              <p class="hero-blurb">${b.blurb}</p>
              <div class="hero-actions">${UI.wantBtn(b.id, 'btn--primary btn--md')}<a class="btn btn--md" href="#/book/${b.id}">See book page</a></div>
            </div>
          </section>
          <section class="panel shelves-card" data-enter>
            <div class="panel-head panel-head--sprout"><h2>${UI.hl('^Your Shelves')}</h2><a href="#/shelves">Open</a></div>
            ${SHELVES.map(function (k) {
              return html`<a class="shelf-link" href="#/shelves/${k}"><span class="dot" style="background:${UI.DOT[k]}"></span><span class="shelf-name">${S.SHELF_NAME[k]}</span><span class="shelf-count" data-count="${k}">${c[k]}</span></a>`;
            })}
          </section>
        </div>
        <div class="row row--start">
          <section class="panel reading-card" data-enter>
            <div class="panel-head panel-head--meadow"><h2>${UI.hl('^Continue Reading')}</h2><span data-reading-count>${U.plural(reading.length, 'book')}</span></div>
            <div data-reading-list>${reading.length ? reading.map(function (x) { return readingRow(x.book); }) : readingEmpty()}</div>
          </section>
          <section class="panel top-card" data-enter>
            <div class="panel-head panel-head--moss"><h2>${UI.hl('^Top Rated')}</h2><a href="#/charts">Top Charts</a></div>
            ${B.top(4).map(function (t) {
              return html`<a class="top-row" href="#/book/${t.id}"><span class="rank">${t.rank}</span><span class="top-title">${t.title}</span><span class="top-rating">${UI.avgClover(t, 18)}${t.rating}</span></a>`;
            })}
          </section>
        </div>
      </div>`;
    },
    mount: function (root) {
      const offTilt = M.tilt(U.$('.hero-cover', root));
      const list = U.$('[data-reading-list]', root);
      const sync = function () {
        const c = S.counts();
        SHELVES.forEach(function (k) { M.rollText(U.$('[data-count="' + k + '"]', root), String(c[k])); });
        M.rollText(U.$('[data-sub]', root), subline());

        const books = S.shelf('reading').map(function (x) { return x.book; });
        const ids = books.map(function (b) { return b.id; });
        U.$$('.reading-row', list).forEach(function (el) {
          if (ids.indexOf(el.dataset.key) >= 0 || el._leaving) return;
          el._leaving = true;
          M.collapseOut(el);
        });
        const empty = U.$('[data-reading-empty]', list);
        if (ids.length && empty) empty.remove();
        books.forEach(function (b, i) {
          if (U.$$('.reading-row', list).some(function (r) { return r.dataset.key === b.id && !r._leaving; })) return;
          const el = U.el(String(readingRow(b)));
          const staying = U.$$('.reading-row', list).filter(function (r) { return !r._leaving; });
          list.insertBefore(el, staying[i] || null);
          UI.fillBars(el);
          M.expandIn(el);
        });
        if (!ids.length && !U.$('[data-reading-empty]', list)) {
          const el = U.el(String(readingEmpty()));
          list.appendChild(el);
          M.enter(el, { y: 10, delay: 180 });
        }
        M.rollText(U.$('[data-reading-count]', root), U.plural(ids.length, 'book'));
      };
      const off = S.on('book', sync);
      return function () { off(); offTilt(); };
    }
  };
})();
