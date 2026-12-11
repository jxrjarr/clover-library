/* Folio — a book's page: rate it, shelve it, track progress, read and write reviews. */
(function () {
  'use strict';
  const F = window.Folio, U = F.util, M = F.motion, B = F.books, S = F.store, UI = F.ui;
  const html = U.html;
  F.pages = F.pages || {};

  const STATUSES = [
    { value: 'want', label: 'Want to Read' },
    { value: 'reading', label: 'Reading' },
    { value: 'read', label: 'Read' },
    { value: 'dnf', label: 'Did Not Finish' }
  ];

  function deltaTag(b) {
    if (b.delta > 0) return html`<span class="delta">▲ ${b.delta} this week</span>`;
    if (b.delta < 0) return html`<span class="delta">▼ ${-b.delta} this week</span>`;
    return html`<span class="delta">Holding steady</span>`;
  }
  /* How many members have it on their Read and Currently Reading shelves (yours included). */
  function members(b) {
    const r = b.readers;
    if (!r.read && !r.reading) return html`<span class="friends-line">No member has shelved this as read yet. You could be the first.</span>`;
    const parts = [];
    if (r.read) parts.push(html`<b>${U.plural(r.read, 'member')}</b> read this`);
    if (r.reading) parts.push(html`<b>${r.reading}</b> reading now`);
    return html`<span class="friends-line">${parts.length > 1 ? html`${parts[0]} · ${parts[1]}` : parts[0]}</span>`;
  }
  function topReview(b, list) {
    const r = list && list[0];
    if (!list) return html`<p class="review-text muted">Loading reviews…</p>`;
    if (!r) return html`<p class="review-text muted">${S.entry(b.id).review ? 'No other member has reviewed this yet.' : 'No reviews yet. Yours could be the first.'}</p>`;
    return html`<div class="reviewer"><span class="mini-avatar">${U.initials(r.by)}</span><span class="reviewer-name">${r.by}</span>${UI.leafTag(r.stars)}</div><p class="review-text">${r.text}</p>`;
  }
  function allLink(b) {
    const n = b.reviewCount;
    return n ? (n === 1 ? 'Read the review' : 'All ' + U.fmtCount(n) + ' reviews') : 'Reviews';
  }
  function credit(b) {
    const c = (F.data.credits || {})[b.id];
    if (!c) return '';
    const who = c[1] || 'Wikimedia Commons';
    return html`<p class="cover-credit">Cover image: <a href="${c[2]}" target="_blank" rel="noopener noreferrer">${who}</a> · ${c[3] ? html`<a href="${c[3]}" target="_blank" rel="noopener noreferrer">${c[0]}</a>` : c[0]}</p>`;
  }
  function mine(b) {
    const e = S.entry(b.id);
    if (!S.user() || !e.review) return '';
    return html`<div class="mine"><div class="mine-head"><span>Your review</span>${UI.leafTag(e.rating)}<time>${U.fmtDate(e.review.at)}</time></div><p class="review-text">${e.review.text}</p></div>`;
  }
  function reviewLabel(b) { return S.entry(b.id).review ? 'Edit your review' : 'Write a review'; }
  function dist(b) {
    return html`${b.dist.map(function (pct, i) {
      return html`<div class="dist-row dist-row--${5 - i}" style="--n:${i}"><span class="l">${5 - i}${U.clover(5 - i, 16)}</span>${UI.bar(pct / 100)}<span class="v">${pct}%</span></div>`;
    })}`;
  }

  function missing() {
    return html`<div class="page page--book notfound">${UI.empty('book', 'We could not find that book', 'It may have been moved, or the link is not quite right.', html`<a class="btn btn--primary btn--md" href="#/charts">Browse the Top Charts</a>`)}</div>`;
  }

  F.pages.book = {
    title: function (p) { const b = B.get(p.id); return b ? b.title : 'Book not found'; },
    nav: 'charts',
    render: function (p) {
      const b = B.get(p.id);
      if (!b) return missing();
      const e = S.entry(b.id), reading = e.status === 'reading';
      return html`<div class="page page--book">
        <nav class="crumbs" aria-label="Breadcrumb" data-enter><a href="#/charts">${U.icon('chevLeft', 16, 3)}Top Charts</a><span aria-hidden="true">/</span><a href="#/charts" data-genre="${b.genre}" data-fresh>${b.genre}</a><span aria-hidden="true">/</span><span aria-current="page">${b.title}</span></nav>
        <div class="book-layout">
          <aside class="book-side">
            <div class="book-stage tilt" data-rotate="-3">${UI.cover(b, 'xl', { alt: true, eager: true, glare: true })}</div>
            <section class="card friends" data-enter><span class="eyebrow">Members</span><div data-members>${members(b)}</div></section>
            ${credit(b)}
          </aside>
          <div class="book-main">
            <div class="tags" data-enter><a class="pill pill--moss" href="#/charts">#${b.rank} Top Charts</a>${b.genres.map(function (g) { return html`<a class="pill pill--sprout" href="#/charts" data-genre="${g}" data-fresh>${g}</a>`; })}${b.tags.map(function (t, i) { return html`<span class="pill${i === 0 ? ' pill--meadow' : ''}">${t}</span>`; })}</div>
            <div class="book-title" data-enter><h1>${b.title}</h1><span class="byline"><span class="by">by</span> <span class="author">${b.author}</span> <span class="spec">${b.year} · ${B.lengthLabel(b)}</span></span></div>
            <div class="stat-grid" data-enter>
              <div class="card stat"><span class="eyebrow">Library rating</span><div class="stat-line">${UI.avgClover(b, 32)}<span class="score-num" data-avg="${b.id}">${b.rating}</span><span class="score-meta"><b>/ 5</b><span data-votes="${b.id}">${B.ratingsLabel(b)}</span></span></div></div>
              <div class="card card--meadow stat"><span class="eyebrow">Your rating</span><div class="stat-line">${UI.clovers(b.id, 26)}</div><span class="rate-text" data-rate-text="${b.id}">${UI.rateText(b.id)}</span></div>
              <div class="card stat"><span class="eyebrow">Popularity</span><div class="stat-line stat-line--gap"><span class="score-num" data-rank>#${b.rank}</span><span data-delta>${deltaTag(b)}</span></div></div>
            </div>
            <div class="book-shelf" data-enter>
              <span class="eyebrow">On your shelf</span>
              <div class="book-shelf-row">${UI.seg({ name: 'status:' + b.id, cls: 'seg--status', label: 'Shelf for ' + b.title, options: STATUSES, value: e.status || null })}<button type="button" class="btn btn--tall" data-action="lists" data-id="${b.id}" aria-haspopup="dialog" aria-expanded="false">${U.icon('plus', 18, 3)}Add to list</button></div>
              <div class="collapse${reading ? ' is-open is-settled' : ''}" data-reading-only="${b.id}" style="--gap:8px" ${reading ? '' : U.raw('inert')}><div><div class="progress-inline">${UI.slider(b.id, { commit: true })}<span class="where" data-where="${b.id}">${S.where(b.id)}</span></div></div></div>
            </div>
            <p class="book-synopsis" data-enter>${b.synopsis}</p>
            <div class="book-bottom" data-enter>
              <section class="card breakdown"><h2>${UI.hl('^Rating breakdown')}</h2><div data-dist>${dist(b)}</div></section>
              <section class="card review">
                <div class="review-head"><h2>${UI.hl('^Top review')}</h2><a href="#/book/${b.id}" data-action="reviews" data-id="${b.id}" data-all>${allLink(b)}</a></div>
                <div data-mine>${mine(b)}</div>
                <div data-top>${topReview(b, null)}</div>
                <div class="review-actions"><button type="button" class="btn btn--xs btn--meadow" data-action="review" data-id="${b.id}"><span data-review-label>${reviewLabel(b)}</span></button><span data-top-helpful></span></div>
              </section>
            </div>
          </div>
        </div>
      </div>`;
    },
    mount: function (root, p) {
      const b = B.get(p.id);
      if (!b) return null;
      const offTilt = M.tilt(U.$('.book-stage', root));
      const seg = U.$('[data-seg]', root), mineBox = U.$('[data-mine]', root);

      seg.addEventListener('seg:change', function (e) {
        /* Tapping the shelf it is already on takes the book off your shelves. */
        const ok = UI.setStatus(b.id, e.detail.same ? null : e.detail.value, e.detail.button);
        if (!ok) UI.segSet(seg, S.entry(b.id).status || null);
      });
      U.on(root, 'click', '[data-genre]', function (e, a) { F.pages.charts.filter(a.dataset.genre); });

      /* Other members' reviews come from the server; the most helpful one is the top review. */
      let reviews = null;
      const topBox = U.$('[data-top]', root), helpfulBox = U.$('[data-top-helpful]', root);
      function showTop() {
        topBox.innerHTML = String(topReview(b, reviews));
        helpfulBox.innerHTML = reviews && reviews[0] ? String(UI.helpfulBtn(b, reviews[0])) : '';
      }
      S.reviews(b.id).then(function (list) {
        reviews = list;
        if (root.isConnected) showTop();
      }, function (err) {
        if (root.isConnected) topBox.innerHTML = String(html`<p class="review-text muted">${err.message}</p>`);
      });

      let had = !!S.entry(b.id).review;
      const off = S.on('book', function (d) {
        if (d.id !== b.id) return;
        const has = !!S.entry(b.id).review;
        mineBox.innerHTML = String(mine(b));
        if (has && !had && mineBox.firstElementChild) M.expandIn(mineBox.firstElementChild);
        had = has;
        M.rollText(U.$('[data-review-label]', root), reviewLabel(b));
        if (reviews && !reviews.length) showTop();
      });
      /* Your rating, shelf or review changed the library's numbers for this book. */
      const offStats = S.on('stats', function (d) {
        if ((d.ids || []).indexOf(b.id) < 0) return;
        const box = U.$('[data-dist]', root);
        box.innerHTML = String(dist(b));
        UI.fillBars(box, true);
        U.$('[data-members]', root).innerHTML = String(members(b));
        M.rollText(U.$('[data-rank]', root), '#' + b.rank);
        U.$('[data-delta]', root).innerHTML = String(deltaTag(b));
        M.rollText(U.$('[data-all]', root), allLink(b));
        U.$$('.tags .pill--moss', root).forEach(function (el) { el.textContent = '#' + b.rank + ' Top Charts'; });
      });
      return function () { off(); offStats(); offTilt(); };
    }
  };
})();
