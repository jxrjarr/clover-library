/* Folio — search results, and the page shown when an address leads nowhere. */
(function () {
  'use strict';
  const F = window.Folio, U = F.util, M = F.motion, B = F.books, S = F.store, UI = F.ui;
  const html = U.html;
  F.pages = F.pages || {};

  function tile(b, q) {
    return html`<div class="tile" data-key="${b.id}"><a class="tile-link" href="#/book/${b.id}">${UI.cover(b, 'tile')}<span class="t">${B.mark(b.title, q)}</span><span class="a">${B.mark(b.author, q)} · <span class="inline-clover">${U.clover(b.precise, 16)}${b.rating}</span></span></a></div>`;
  }

  F.pages.search = {
    title: function (p) { return p.q ? 'Search: ' + p.q : 'Search'; },
    nav: null,
    render: function (p) {
      const q = (p.q || '').trim();
      const r = B.search(q), n = B.norm(q);
      const lists = n ? S.lists().filter(function (l) { return B.norm(l.name).indexOf(n) >= 0; }) : [];
      const found = r.books.length;
      const sub = !q ? 'Type a title, an author or a genre.' : found ? U.plural(found, 'book') + (r.authors.length ? ' · ' + U.plural(r.authors.length, 'author') : '') : 'Nothing matched. Check the spelling, or try an author or a genre.';
      return html`<div class="page page--search">
        <header class="page-head" data-enter>
          <div class="page-head-text"><h1 class="h1">${q ? UI.hl('*Results for* “' + UI.hlText(q) + '”') : UI.hl('Search *Clover Library*')}</h1><p class="sub">${sub}</p></div>
          <button type="button" class="btn btn--md" data-search-open>${U.icon('search', 18, 2.5)}New search</button>
        </header>
        ${r.authors.length || lists.length ? html`<div class="tags" data-enter>${r.authors.map(function (a) {
          return html`<a class="pill pill--sprout" href="#/search/${encodeURIComponent(a.name)}">${a.name} · ${U.plural(a.count, 'book')}</a>`;
        })}${lists.map(function (l) { return html`<a class="pill pill--meadow" href="#/lists/${l.id}">List: ${l.name}</a>`; })}</div>` : ''}
        ${found ? html`<div class="book-grid" data-grid>${r.books.map(function (b) { return tile(b, q); })}</div>`
          : html`<section class="panel" data-enter>${UI.empty('search', q ? 'No books found' : 'Looking for something?', q ? 'Clover Library has ' + B.all.length + ' classics. Here are a few of the highest rated.' : 'Here are a few of the highest rated.', '')}<div>${B.top(4).map(function (t) {
            return html`<a class="top-row" href="#/book/${t.id}"><span class="rank">${t.rank}</span><span class="top-title">${t.title}</span><span class="top-rating">${UI.avgClover(t, 18)}${t.rating}</span></a>`;
          })}</div></section>`}
      </div>`;
    },
    mount: function (root, p, o) {
      if (!(o && o.instant)) M.enter(U.$$('.tile', root), { delay: 90, stagger: 35, y: 20, scale: .96 });
      return null;
    }
  };

  F.pages.notfound = {
    title: 'Page not found', nav: null,
    render: function () {
      return html`<div class="page notfound">${UI.empty('flag', 'This page is not on any shelf', 'The address may be mistyped, or the page has moved.', html`<a class="btn btn--primary btn--md" href="${S.user() ? '#/' : '#/charts'}">${S.user() ? 'Back to Home' : 'See the Top Charts'}</a>`)}</div>`;
    }
  };
})();
