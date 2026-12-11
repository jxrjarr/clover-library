/* Folio — the catalogue: the book list, the library's real ratings from MySQL, ranks and search. */
(function () {
  'use strict';
  const F = window.Folio, U = F.util;
  const B = F.books = {};

  B.GENRES = ['Novel', 'Gothic', 'Science Fiction', 'Fantasy', 'Romance', 'Satire', 'Adventure', 'Mystery', "Children's", 'Drama'];

  const SWATCH = [['#2A7D3F', '#FFFFFF'], ['#B9DEB1', '#10301B'], ['#7BB087', '#10301B'], ['#DCEFD5', '#10301B'], ['#FFFFFF', '#10301B'], ['#34804A', '#FFFFFF']];
  /* How many "average" votes a book's score is pulled towards, so a single 5 does not beat
     fifty ratings averaging 4.8. The average they are pulled towards is the library's own. */
  const PULL = 2;

  function norm(s) {
    return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  }
  B.norm = norm;

  const all = (F.data.books || []).map(function (raw, i) {
    const sw = SWATCH[U.hash(raw.id + 'c') % SWATCH.length];
    const b = {
      id: raw.id, title: raw.title, author: raw.author, year: raw.year,
      genres: raw.genres, genre: raw.genres[0], tags: raw.tags || [],
      pages: raw.pages, synopsis: raw.synopsis, blurb: raw.blurb || raw.synopsis,
      order: i + 1,
      cover: 'assets/covers/l/' + raw.id + '.jpg', thumb: 'assets/covers/s/' + raw.id + '.jpg',
      bg: sw[0], ink: sw[1],
      _t: norm(raw.title), _a: norm(raw.author)
    };
    b._hay = b._t + ' ' + b._a + ' ' + norm(raw.genres.join(' ')) + ' ' + norm((raw.tags || []).join(' ')) + ' ' + raw.year;
    return b;
  });
  const byId = {};
  all.forEach(function (b) { byId[b.id] = b; });

  /* ---------- The library's numbers (from api/, see book_stats in api/lib.php) ---------- */
  const NONE = { n: 0, sum: 0, d: [0, 0, 0, 0, 0], wn: 0, wsum: 0, rv: 0, read: 0, reading: 0 };
  function apply(b, s) {
    s = s || NONE;
    b.stats = s;
    b.votes = s.n;
    b.precise = s.n ? s.sum / s.n : 0;
    /* Shown as "4.4"; a dash until somebody rates it. */
    b.rating = s.n ? b.precise.toFixed(1) : '–';
    b.votesLabel = U.fmtCount(s.n);
    b.reviewCount = s.rv;
    b.readers = { read: s.read, reading: s.reading };
    /* Percent of ratings at 5, 4, 3, 2 and 1 stars, adding up to 100. */
    if (!s.n) b.dist = [0, 0, 0, 0, 0];
    else {
      const raw = s.d.map(function (c) { return c / s.n * 100; });
      const out = raw.map(Math.floor);
      const rest = 100 - out.reduce(function (x, y) { return x + y; }, 0);
      raw.map(function (x, i) { return [x - out[i], i]; }).sort(function (x, y) { return y[0] - x[0]; }).slice(0, rest).forEach(function (p) { out[p[1]]++; });
      b.dist = out;
    }
  }
  /* Ranks: rated books first, by a score that weighs the average against how many rated it;
     books nobody has rated yet follow in the catalogue's own order. */
  function ranking(nOf, sumOf) {
    let n = 0, sum = 0;
    all.forEach(function (b) { n += nOf(b); sum += sumOf(b); });
    const mean = n ? sum / n : 3.5;
    const score = function (b) { return (sumOf(b) + PULL * mean) / (nOf(b) + PULL); };
    const order = all.slice().sort(function (x, y) {
      const rx = nOf(x) > 0, ry = nOf(y) > 0;
      if (rx !== ry) return rx ? -1 : 1;
      if (rx) return score(y) - score(x) || nOf(y) - nOf(x) || x.order - y.order;
      return x.order - y.order;
    });
    const rank = {};
    order.forEach(function (b, i) { rank[b.id] = i + 1; });
    return rank;
  }
  function rerank() {
    const now = ranking(function (b) { return b.stats.n; }, function (b) { return b.stats.sum; });
    const weekAgo = ranking(function (b) { return b.stats.wn; }, function (b) { return b.stats.wsum; });
    all.forEach(function (b) {
      b.rank = now[b.id];
      /* Places climbed (or dropped) since a week ago, counting only ratings that existed then. */
      b.delta = b.stats.n || b.stats.wn ? weekAgo[b.id] - now[b.id] : 0;
    });
    all.sort(function (x, y) { return x.rank - y.rank; });
  }
  /* Takes numbers for some or all books (as the server sends them) and re-ranks. */
  B.setStats = function (stats) {
    if (!stats) return;
    Object.keys(stats).forEach(function (id) { if (byId[id]) apply(byId[id], stats[id]); });
    rerank();
  };
  all.forEach(function (b) { apply(b, ((window.FolioBoot || {}).stats || {})[b.id]); });
  rerank();

  B.all = all;
  B.get = function (id) { return byId[id] || null; };
  B.top = function (n) { return all.slice(0, n); };
  B.genresInUse = B.GENRES.filter(function (g) { return all.some(function (b) { return b.genres.indexOf(g) >= 0; }); });

  /* "Page 120 of 432" */
  B.position = function (book, n) { return 'Page ' + n + ' of ' + book.pages; };
  B.lengthLabel = function (book) { return book.pages + ' pages'; };
  /* "No ratings yet", "1 rating", "31.8K ratings" */
  B.ratingsLabel = function (book) { return book.votes ? U.fmtCount(book.votes) + (book.votes === 1 ? ' rating' : ' ratings') : 'No ratings yet'; };

  /* ---------- Search ---------- */
  B.search = function (q) {
    const n = norm(q);
    if (!n) return { books: [], authors: [] };
    const terms = n.split(' ');
    const scored = [];
    all.forEach(function (b) {
      let score = 0;
      if (b._t.indexOf(n) === 0) score = 100;
      else if ((' ' + b._t).indexOf(' ' + n) >= 0) score = 85;
      else if (b._t.indexOf(n) >= 0) score = 65;
      else if ((' ' + b._a).indexOf(' ' + n) >= 0) score = 55;
      else if (terms.every(function (t) { return (' ' + b._hay).indexOf(' ' + t) >= 0; })) score = 35;
      else if (n.length > 2 && terms.every(function (t) { return b._hay.indexOf(t) >= 0; })) score = 20;
      if (score) scored.push([score - b.rank / 1000, b]);
    });
    scored.sort(function (a, b) { return b[0] - a[0]; });
    const seen = {}, authors = [];
    all.forEach(function (b) {
      if (seen[b.author]) { seen[b.author].count++; return; }
      if ((' ' + b._a).indexOf(' ' + n) >= 0) { seen[b.author] = { name: b.author, count: 1 }; authors.push(seen[b.author]); }
      else seen[b.author] = { name: b.author, count: 1, skip: true };
    });
    return { books: scored.map(function (s) { return s[1]; }), authors: authors.filter(function (a) { return !a.skip; }) };
  };

  /* Wrap the part of text that matches q in <mark>, ignoring case and accents. */
  B.mark = function (text, q) {
    const n = norm(q);
    if (!n) return U.html`${text}`;
    let flat = '';
    for (let i = 0; i < text.length; i++) {
      const base = text[i].normalize('NFD')[0].toLowerCase();
      flat += /[a-z0-9]/.test(base) ? base : ' ';
    }
    const at = flat.indexOf(n);
    if (at < 0) return U.html`${text}`;
    return U.html`${text.slice(0, at)}<mark>${text.slice(at, at + n.length)}</mark>${text.slice(at + n.length)}`;
  };

  /* ---------- Book of the Week: a curated rotation that turns over every Monday ---------- */
  const PICKS = ['great-gatsby', 'jane-eyre', 'time-machine', 'count-of-monte-cristo', 'anne-of-green-gables', 'hound-of-the-baskervilles',
    'persuasion', 'treasure-island', 'wizard-of-oz', 'metamorphosis', 'secret-garden', 'war-of-the-worlds'];
  const ANCHOR = new Date(2026, 11, 7).getTime();
  B.ofTheWeek = function (now) {
    const w = Math.floor(((now || Date.now()) - ANCHOR) / (7 * U.DAY));
    return byId[PICKS[((w % PICKS.length) + PICKS.length) % PICKS.length]] || all[0];
  };
})();
