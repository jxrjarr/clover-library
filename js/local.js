/* Clover Library — the browser-only library, for copies that have no PHP and MySQL behind them
   (the GitHub Pages site, or index.html opened straight from disk).

   It answers the same requests as the PHP endpoints in api/ (account.php, books.php,
   reviews.php, lists.php, notes.php), with the same rules and the same replies, and keeps
   the tables in this browser's localStorage instead of MySQL. js/store.js sends its requests
   here whenever this file is on the page, so the rest of the app cannot tell the difference.
   Everyone who opens this copy gets a library of their own: accounts, shelves, ratings,
   reviews and lists stay in their browser and are not shared with anyone else.

   It also builds window.FolioBoot, which index.php makes on the server for the full version. */
(function () {
  'use strict';
  const F = window.Folio = window.Folio || {};

  const DB_KEY = 'clover-library-db';
  const SESSION_KEY = 'clover-library-session';
  const DAY = 86400000;
  const REMEMBER_DAYS = 30, SESSION_DAYS = 7;
  const DEMO = { username: 'juan.reads', email: 'juan@cloverlibrary.example', password: 'password', name: 'Juan Dela Cruz' };

  /* ---------- The book list ---------- */
  const BOOKS = {};
  (F.data && F.data.books || []).forEach(function (b) { BOOKS[b.id] = b; });

  /* ---------- Tables ---------- */
  function fresh() {
    return { v: 1, seq: 1, users: [], shelves: [], reviews: [], helpful: [], lists: [], listBooks: [], notes: [], days: [] };
  }
  let db = load();
  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(DB_KEY) || 'null');
      if (d && d.v === 1) return d;
    } catch (e) { /* unreadable: start over */ }
    return fresh();
  }
  function save() {
    try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch (e) { throw new Error('This browser has no room left to save Clover Library.'); }
  }
  function nextId() { return db.seq++; }
  function now() { return Date.now(); }
  const lower = function (s) { return String(s).toLowerCase(); };
  const len = function (s) { return Array.from(String(s)).length; };
  const cut = function (s, n) { return Array.from(String(s)).slice(0, n).join(''); };

  /* ---------- Passwords ---------- */
  /* SHA-256 with a salt where the browser offers it (https and localhost), a plain hash elsewhere.
     The data never leaves this browser either way. */
  function hex(buf) { return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join(''); }
  function digest(salt, password) {
    const text = salt + ':' + password;
    if (window.crypto && crypto.subtle && window.TextEncoder) {
      return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function (b) { return 'sha256:' + hex(b); });
    }
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return Promise.resolve('fnv:' + h.toString(16));
  }
  function hashPassword(password) {
    const salt = Math.random().toString(36).slice(2) + now().toString(36);
    return digest(salt, password).then(function (h) { return { salt: salt, hash: h }; });
  }
  function verifyPassword(user, password) {
    return digest(user.pass.salt, password).then(function (h) { return h === user.pass.hash; });
  }

  /* ---------- Sessions ---------- */
  /* "Remember me" keeps you signed in for 30 days; without it the browser forgets when the tab closes. */
  function readSession() {
    const stores = [window.sessionStorage, window.localStorage];
    for (let i = 0; i < stores.length; i++) {
      try {
        const s = JSON.parse(stores[i].getItem(SESSION_KEY) || 'null');
        if (s && s.expires > now() && userById(s.uid)) return s.uid;
      } catch (e) { /* storage blocked */ }
    }
    return null;
  }
  function startSession(uid, remember) {
    endSession();
    const s = JSON.stringify({ uid: uid, expires: now() + (remember ? REMEMBER_DAYS : SESSION_DAYS) * DAY });
    (remember ? localStorage : sessionStorage).setItem(SESSION_KEY, s);
  }
  function endSession() {
    try { sessionStorage.removeItem(SESSION_KEY); localStorage.removeItem(SESSION_KEY); } catch (e) { /* storage blocked */ }
  }

  /* ---------- Lookups ---------- */
  function userById(id) { return db.users.filter(function (u) { return u.id === id; })[0] || null; }
  function findUser(identifier) {
    const id = lower(String(identifier).trim());
    if (!id) return null;
    return db.users.filter(function (u) { return lower(u.username) === id || lower(u.email) === id; })[0] || null;
  }
  function shelfOf(uid, slug) { return db.shelves.filter(function (s) { return s.uid === uid && s.slug === slug; })[0] || null; }
  function reviewOf(uid, slug) { return db.reviews.filter(function (r) { return r.uid === uid && r.slug === slug; })[0] || null; }
  function reviewById(id) { return db.reviews.filter(function (r) { return r.id === id; })[0] || null; }

  /* "Juan Dela Cruz" becomes "Juan D." on other people's screens. */
  function shortName(name) {
    const parts = String(name).trim().split(/\s+/).filter(Boolean);
    if (parts.length < 2) return parts[0] || 'A reader';
    return parts[0] + ' ' + Array.from(parts[1])[0].toUpperCase() + '.';
  }

  function notify(uid, text, href) {
    db.notes.push({ id: nextId(), uid: uid, text: cut(text, 255), href: cut(href, 120), at: now(), read: false });
  }

  /* ---------- What the page needs ---------- */
  /* Everything one member has saved, shaped the way js/store.js keeps it (as user_state in api/lib.php does). */
  function userState(uid) {
    const u = userById(uid);
    if (!u) return null;
    const books = {};
    const slugs = {};
    db.shelves.forEach(function (s) { if (s.uid === uid) slugs[s.slug] = 1; });
    db.reviews.forEach(function (r) { if (r.uid === uid) slugs[r.slug] = 1; });
    Object.keys(slugs).forEach(function (slug) {
      const s = shelfOf(uid, slug) || {}, r = reviewOf(uid, slug) || {};
      books[slug] = {
        status: s.status || null,
        rating: r.rating || 0,
        ratedAt: r.ratedAt == null ? null : r.ratedAt,
        page: s.page || 0,
        addedAt: s.addedAt == null ? null : s.addedAt,
        startedAt: s.startedAt == null ? null : s.startedAt,
        finishedAt: s.finishedAt == null ? null : s.finishedAt,
        stoppedAt: s.stoppedAt == null ? null : s.stoppedAt,
        review: r.review != null ? { text: r.review, at: r.reviewedAt == null ? null : r.reviewedAt } : null
      };
    });
    const days = {};
    db.days.forEach(function (d) { if (d.uid === uid) days[d.day] = 1; });
    const helpful = {};
    db.helpful.forEach(function (h) { if (h.uid === uid) helpful[String(h.reviewId)] = 1; });
    const lists = db.lists.filter(function (l) { return l.uid === uid; })
      .sort(function (a, b) { return b.createdAt - a.createdAt || b.row - a.row; })
      .map(function (l) {
        const items = db.listBooks.filter(function (x) { return x.list === l.row; }).sort(function (a, b) { return a.position - b.position; });
        return { id: l.id, name: l.name, desc: l.desc, createdAt: l.createdAt, books: items.map(function (x) { return x.slug; }) };
      });
    const notes = db.notes.filter(function (n) { return n.uid === uid; })
      .sort(function (a, b) { return b.at - a.at || b.id - a.id; }).slice(0, 50)
      .map(function (n) { return { id: 'n' + n.id, text: n.text, href: n.href, at: n.at, read: !!n.read }; });
    return {
      id: 'u' + u.id, username: u.username, email: u.email, name: u.name, createdAt: u.createdAt, demo: !!u.demo, goal: u.goal,
      prefs: u.prefs && typeof u.prefs === 'object' ? u.prefs : { reduceMotion: null },
      books: books, days: days, helpful: helpful, lists: lists, notes: notes
    };
  }

  /* The library's numbers for each book (as book_stats in api/lib.php): n, sum, d (5 to 1 stars),
     wn and wsum (only ratings at least a week old), rv (reviews), read and reading (shelf counts). */
  function bookStats(only) {
    const out = {}, weekAgo = now() - 7 * DAY;
    Object.keys(BOOKS).forEach(function (slug) {
      if (only && slug !== only) return;
      out[slug] = { n: 0, sum: 0, d: [0, 0, 0, 0, 0], wn: 0, wsum: 0, rv: 0, read: 0, reading: 0 };
    });
    db.reviews.forEach(function (r) {
      const s = out[r.slug];
      if (!s) return;
      if (r.rating > 0) {
        s.n++; s.sum += r.rating; s.d[5 - r.rating]++;
        if (r.ratedAt != null && r.ratedAt <= weekAgo) { s.wn++; s.wsum += r.rating; }
      }
      if (r.review != null) s.rv++;
    });
    db.shelves.forEach(function (sh) {
      const s = out[sh.slug];
      if (!s) return;
      if (sh.status === 'read') s.read++;
      if (sh.status === 'reading') s.reading++;
    });
    return out;
  }

  function demoUsername() {
    const d = db.users.filter(function (u) { return u.demo; }).sort(function (a, b) { return a.id - b.id; })[0];
    return d ? d.username : DEMO.username;
  }

  /* ---------- The demo member (as folio_create_demo and folio_fill_demo in api/schema.php) ---------- */
  function createDemo(tz) {
    if (db.users.some(function (u) { return lower(u.username) === DEMO.username || lower(u.email) === DEMO.email; })) return Promise.resolve(null);
    return hashPassword(DEMO.password).then(function (pass) {
      const u = { id: nextId(), username: DEMO.username, email: DEMO.email, pass: pass, name: DEMO.name, goal: 12, prefs: { reduceMotion: null }, demo: true, createdAt: now() };
      db.users.push(u);
      fillDemo(u.id, tz);
      return u.id;
    });
  }

  function removeUserData(uid) {
    const theirReviews = db.reviews.filter(function (r) { return r.uid === uid; }).map(function (r) { return r.id; });
    db.helpful = db.helpful.filter(function (h) { return h.uid !== uid && theirReviews.indexOf(h.reviewId) < 0; });
    db.shelves = db.shelves.filter(function (s) { return s.uid !== uid; });
    db.reviews = db.reviews.filter(function (r) { return r.uid !== uid; });
    const theirLists = db.lists.filter(function (l) { return l.uid === uid; }).map(function (l) { return l.row; });
    db.listBooks = db.listBooks.filter(function (x) { return theirLists.indexOf(x.list) < 0; });
    db.lists = db.lists.filter(function (l) { return l.uid !== uid; });
    db.notes = db.notes.filter(function (n) { return n.uid !== uid; });
    db.days = db.days.filter(function (d) { return d.uid !== uid; });
  }

  function fillDemo(uid, tz) {
    removeUserData(uid);
    const t = now();
    const local = t - tz * 60000;                                         /* the member's wall clock, as if it were UTC */
    const noon = Math.floor(local / DAY) * DAY + 12 * 3600000 + tz * 60000;
    const yearStart = Date.UTC(new Date(local).getUTCFullYear(), 0, 1, 9, 0, 0) + tz * 60000;
    const at = function (days) { return noon - days * DAY - (days % 5) * 600000; };
    const thisYear = function (days) { return Math.max(yearStart, at(days)); };
    const shelf = function (slug, status, page, added, started, finished, stopped) {
      if (!BOOKS[slug]) return;
      db.shelves.push({ uid: uid, slug: slug, status: status, page: page, addedAt: added, startedAt: started, finishedAt: finished, stoppedAt: stopped });
    };
    const review = function (slug, rating, ratedAt, text, reviewedAt) {
      if (!BOOKS[slug]) return;
      db.reviews.push({ id: nextId(), uid: uid, slug: slug, rating: rating, ratedAt: ratedAt, review: text, reviewedAt: reviewedAt, createdAt: t });
    };

    [
      ['pride-and-prejudice', 18, 5, 'Elizabeth Bennet is still the sharpest person in any room. I laughed more than I expected, and the slow thaw between her and Darcy earns every page.'],
      ['frankenstein', 40, 4, null],
      ['time-machine', 128, 4, 'A hundred pages and it still out-thinks most modern sci-fi. The Morlocks are properly unsettling; the frame story drags a little.'],
      ['jane-eyre', 161, 5, 'Jane refuses to be small for anyone, and I loved her for it. The Thornfield chapters kept me up way past midnight.'],
      ['sherlock-holmes', 196, 5, 'Twelve cases, zero duds. Perfect one-per-night reading, and Watson is a better narrator than he gets credit for.'],
      ['little-women', 233, 5, null],
      ['jekyll-and-hyde', 284, 4, null],
      ['treasure-island', 311, 4, null],
      ['christmas-carol', 338, 4, 'Read it in one sitting on a rainy night. Shorter and funnier than the films make it seem.']
    ].forEach(function (r) {
      const slug = r[0], days = r[1];
      if (!BOOKS[slug]) return;
      shelf(slug, 'read', BOOKS[slug].pages, at(days + 30), at(days + 11), thisYear(days), null);
      review(slug, r[2], thisYear(days), r[3], r[3] ? thisYear(Math.max(0, days - 1)) : null);
    });
    /* Part-way through two books (page 203 of 254, page 181 of 488), and one given up on. */
    const page = function (slug, share) { return BOOKS[slug] ? Math.max(1, Math.round(BOOKS[slug].pages * share)) : 1; };
    shelf('dorian-gray', 'reading', page('dorian-gray', 0.8), at(30), at(9), null, null);
    shelf('dracula', 'reading', page('dracula', 0.37), at(52), at(23), null, null);
    shelf('moby-dick', 'dnf', page('moby-dick', 0.304), at(150), at(121), null, at(88));
    review('moby-dick', 2, at(88), null, null);

    const want = { 'great-gatsby': 3, 'crime-and-punishment': 8, 'count-of-monte-cristo': 14, 'anna-karenina': 21, 'wuthering-heights': 27,
      'hound-of-the-baskervilles': 35, 'emma': 44, 'secret-garden': 58, 'les-miserables': 66, 'war-of-the-worlds': 79,
      'anne-of-green-gables': 93, 'tale-of-two-cities': 104, 'wizard-of-oz': 117, 'persuasion': 140 };
    Object.keys(want).forEach(function (slug) { shelf(slug, 'want', 0, at(want[slug]), null, null, null); });

    for (let d = 1; d <= 12; d++) db.days.push({ uid: uid, day: new Date(local - d * DAY).toISOString().slice(0, 10) });

    [
      ['l_gothic', 'Gothic October', 'Candles, castles and very bad ideas. One a week until Halloween.', 70,
        ['dracula', 'frankenstein', 'dorian-gray', 'jekyll-and-hyde', 'carmilla', 'phantom-of-the-opera']],
      ['l_weekend', 'Weekend reads', 'Short enough to finish between Friday night and Sunday coffee.', 41,
        ['christmas-carol', 'time-machine', 'metamorphosis', 'call-of-the-wild', 'importance-of-being-earnest']],
      ['l_mom', 'Gifts for Mom', 'Things she would love and has somehow not read yet.', 12,
        ['little-women', 'anne-of-green-gables', 'secret-garden', 'emma']]
    ].forEach(function (l) {
      const row = nextId();
      db.lists.push({ row: row, uid: uid, id: l[0], name: l[1], desc: l[2], createdAt: at(l[3]) });
      l[4].forEach(function (slug, pos) { if (BOOKS[slug]) db.listBooks.push({ list: row, slug: slug, position: pos }); });
    });
    const u = userById(uid);
    u.goal = 12;
    u.createdAt = at(420);
    notify(uid, 'Welcome to Clover Library! This is the demo account, so anyone can sign in to it. Rate a few books on Top Charts to see how it works.', '#/charts');
  }

  /* ---------- Replies ---------- */
  function reply(data, status) { data.status = status || 200; return data; }
  function fail(error, field, status) {
    const out = { ok: false, error: error };
    if (field) out.field = field;
    return reply(out, status || 200);
  }
  function loggedOut() { return reply({ ok: false, auth: false, error: 'You were logged out. Log in again to keep going.' }, 401); }
  function str(input, key, max) {
    const v = input[key];
    if (typeof v !== 'string' && typeof v !== 'number') return '';
    return cut(String(v), max || 1000);
  }
  function tzIn(input) { const tz = input.tz; return Number.isInteger(tz) ? Math.max(-840, Math.min(840, tz)) : 0; }
  function signedIn(uid) { return reply({ ok: true, user: userState(uid), stats: bookStats() }); }

  /* ---------- account.php ---------- */
  /* The same rules the sign-up form shows. Returns [field, message] for the first problem, or null. */
  function profileProblem(f, ignoreId) {
    const name = f.name.trim(), username = f.username.trim(), email = f.email.trim();
    if (len(name) < 2) return ['name', 'Tell us your name (at least 2 characters).'];
    if (len(name) > 60) return ['name', 'Keep your name to 60 characters.'];
    if (!/^[a-z0-9._]{3,20}$/i.test(username)) return ['username', 'Usernames are 3 to 20 letters, numbers, dots or underscores.'];
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) return ['email', 'That email address does not look right.'];
    const others = db.users.filter(function (u) { return u.id !== ignoreId; });
    if (others.some(function (u) { return lower(u.username) === lower(username); })) return ['username', 'That username is taken. Try another.'];
    if (others.some(function (u) { return lower(u.email) === lower(email); })) return ['email', 'An account already uses that email. Log in instead.'];
    /* The demo member's name and address stay reserved, so the demo can always be brought back. */
    const me = ignoreId ? userById(ignoreId) : null;
    const isDemo = !!(me && me.demo);
    if (!isDemo && lower(username) === DEMO.username) return ['username', 'That username is taken. Try another.'];
    if (!isDemo && lower(email) === DEMO.email) return ['email', 'An account already uses that email. Log in instead.'];
    return null;
  }

  function account(method, input) {
    if (method === 'GET') {
      const uid = readSession();
      return Promise.resolve(reply({ ok: true, user: uid ? userState(uid) : null, stats: bookStats() }));
    }
    const action = str(input, 'action', 20);

    if (action === 'login') {
      const identifier = str(input, 'identifier', 120).trim(), password = str(input, 'password', 200);
      const demoLogin = password === DEMO.password && [DEMO.username, DEMO.email].indexOf(lower(identifier)) >= 0;
      let user = findUser(identifier);
      let ready = Promise.resolve();
      /* The demo shortcut always works: the demo member is made the first time it is used (or again
         after it was deleted), and its published password always opens it. */
      if (!user && demoLogin && !db.users.some(function (u) { return u.demo; })) {
        ready = createDemo(tzIn(input)).then(function () { user = findUser(identifier); });
      }
      return ready.then(function () {
        if (user && user.demo && password === DEMO.password) {
          return verifyPassword(user, password).then(function (ok) {
            if (ok) return true;
            return hashPassword(DEMO.password).then(function (pass) { user.pass = pass; return true; });
          });
        }
        return user ? verifyPassword(user, password) : false;
      }).then(function (ok) {
        if (!ok) return fail('That username and password do not match. Try again.');
        startSession(user.id, !!input.remember);
        save();
        return signedIn(user.id);
      });
    }

    if (action === 'signup') {
      const f = { name: str(input, 'name', 100), username: str(input, 'username', 100), email: str(input, 'email', 200) };
      const bad = profileProblem(f, null);
      if (bad) return Promise.resolve(fail(bad[1], bad[0]));
      const password = str(input, 'password', 200);
      if (len(password) < 6) return Promise.resolve(fail('Use a password of at least 6 characters.', 'password'));
      return hashPassword(password).then(function (pass) {
        const u = { id: nextId(), username: f.username.trim(), email: f.email.trim(), pass: pass, name: f.name.trim(), goal: 12, prefs: { reduceMotion: null }, demo: false, createdAt: now() };
        db.users.push(u);
        notify(u.id, 'Welcome to Clover Library! Rate a few books on Top Charts to get started.', '#/charts');
        startSession(u.id, !!input.remember);
        save();
        return signedIn(u.id);
      });
    }

    if (action === 'logout') {
      endSession();
      return Promise.resolve(reply({ ok: true }));
    }

    const uid = readSession();
    if (!uid) return Promise.resolve(loggedOut());
    const me = userById(uid);

    if (action === 'profile') {
      const f = { name: str(input, 'name', 100), username: str(input, 'username', 100), email: str(input, 'email', 200) };
      const bad = profileProblem(f, uid);
      if (bad) return Promise.resolve(fail(bad[1], bad[0]));
      me.name = f.name.trim(); me.username = f.username.trim(); me.email = f.email.trim();
      save();
      return Promise.resolve(reply({ ok: true, user: { name: me.name, username: me.username, email: me.email } }));
    }

    if (action === 'password') {
      return verifyPassword(me, str(input, 'current', 200)).then(function (ok) {
        if (!ok) return fail('Your current password is not right.', 'current');
        const next = str(input, 'next', 200);
        if (len(next) < 6) return fail('Use a password of at least 6 characters.', 'next');
        return hashPassword(next).then(function (pass) { me.pass = pass; save(); return reply({ ok: true }); });
      });
    }

    if (action === 'goal') {
      const goal = input.goal;
      if (!Number.isInteger(goal) || goal < 1 || goal > 200) return Promise.resolve(fail('Pick a goal between 1 and 200 books.'));
      me.goal = goal;
      save();
      return Promise.resolve(reply({ ok: true }));
    }

    if (action === 'pref') {
      if (str(input, 'key', 40) !== 'reduceMotion') return Promise.resolve(fail('Unknown setting.'));
      me.prefs = me.prefs && typeof me.prefs === 'object' ? me.prefs : {};
      me.prefs.reduceMotion = input.value === true ? true : null;
      save();
      return Promise.resolve(reply({ ok: true }));
    }

    if (action === 'resetDemo') {
      if (!me.demo) return Promise.resolve(fail('Only the demo account can be reset.'));
      return hashPassword(DEMO.password).then(function (pass) {
        me.username = DEMO.username; me.email = DEMO.email; me.name = DEMO.name; me.pass = pass; me.prefs = { reduceMotion: null };
        fillDemo(uid, tzIn(input));
        save();
        return signedIn(uid);
      });
    }

    if (action === 'delete') {
      removeUserData(uid);
      db.users = db.users.filter(function (u) { return u.id !== uid; });
      endSession();
      save();
      return Promise.resolve(reply({ ok: true, stats: bookStats() }));
    }

    return Promise.resolve(fail('Unknown action.', null, 400));
  }

  /* ---------- books.php ---------- */
  /* A time from the browser, or null when it is missing or not believable. */
  function msIn(v) {
    if (typeof v !== 'number' || !isFinite(v)) return null;
    v = Math.trunc(v);
    return v >= 946684800000 && v <= now() + 2 * DAY ? v : null;
  }
  function validDay(d) {
    const m = typeof d === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
    if (!m) return false;
    const t = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return t.getUTCFullYear() === +m[1] && t.getUTCMonth() === +m[2] - 1 && t.getUTCDate() === +m[3];
  }

  function books(method, input) {
    if (method === 'GET') return reply({ ok: true, stats: bookStats() });
    const uid = readSession();
    if (!uid) return loggedOut();
    if (str(input, 'action', 20) !== 'entry') return fail('Unknown action.', null, 400);
    const slug = str(input, 'id', 100), book = BOOKS[slug];
    if (!book) return fail('That book is not in the library.');

    const e = input.entry && typeof input.entry === 'object' ? input.entry : {};
    const status = e.status == null ? null : e.status;
    if ([null, 'want', 'reading', 'read', 'dnf'].indexOf(status) < 0) return fail('That is not one of the shelves.');
    const rating = e.rating == null ? 0 : e.rating;
    if (!Number.isInteger(rating) || rating < 0 || rating > 5) return fail('Ratings go from 1 to 5 stars.');
    let page = Number.isInteger(e.page) ? Math.max(0, Math.min(book.pages, e.page)) : 0;
    if (status === 'read') page = book.pages;
    const t = now();
    const added = msIn(e.addedAt) != null ? msIn(e.addedAt) : (status ? t : null);
    const started = msIn(e.startedAt), finished = msIn(e.finishedAt), stopped = msIn(e.stoppedAt);
    const ratedAt = rating ? (msIn(e.ratedAt) != null ? msIn(e.ratedAt) : t) : null;

    let text = null, reviewedAt = null;
    if (e.review && typeof e.review === 'object' && typeof e.review.text === 'string') {
      text = e.review.text.trim();
      if (text === '') text = null;
      else if (len(text) < 10) return fail('Write at least a sentence so other readers know what you thought.');
      else if (len(text) > 1200) return fail('Reviews can be up to 1200 characters.');
      reviewedAt = text === null ? null : (msIn(e.review.at) != null ? msIn(e.review.at) : t);
    }

    db.shelves = db.shelves.filter(function (s) { return !(s.uid === uid && s.slug === slug); });
    if (status) db.shelves.push({ uid: uid, slug: slug, status: status, page: page, addedAt: added, startedAt: started, finishedAt: finished, stoppedAt: stopped });

    const old = reviewOf(uid, slug);
    if (rating || text !== null) {
      if (old) {
        /* "Helpful" votes belong to the review text: when it is deleted, they go too. */
        if (old.review != null && text === null) db.helpful = db.helpful.filter(function (h) { return h.reviewId !== old.id; });
        old.rating = rating; old.ratedAt = ratedAt; old.review = text; old.reviewedAt = reviewedAt;
      } else {
        db.reviews.push({ id: nextId(), uid: uid, slug: slug, rating: rating, ratedAt: ratedAt, review: text, reviewedAt: reviewedAt, createdAt: t });
      }
    } else if (old) {
      db.helpful = db.helpful.filter(function (h) { return h.reviewId !== old.id; });
      db.reviews = db.reviews.filter(function (r) { return r !== old; });
    }

    const days = input.days && typeof input.days === 'object' ? input.days : {};
    const dayList = function (key) { return (Array.isArray(days[key]) ? days[key] : []).slice(0, 400).filter(validDay); };
    dayList('add').forEach(function (d) {
      if (!db.days.some(function (x) { return x.uid === uid && x.day === d; })) db.days.push({ uid: uid, day: d });
    });
    const remove = dayList('remove');
    db.days = db.days.filter(function (x) { return !(x.uid === uid && remove.indexOf(x.day) >= 0); });

    save();
    return reply({ ok: true, stats: bookStats(slug) });
  }

  /* ---------- reviews.php ---------- */
  function helpfulCount(reviewId, exceptUid) {
    return db.helpful.filter(function (h) { return h.reviewId === reviewId && h.uid !== exceptUid; }).length;
  }
  function reviews(method, input) {
    if (method === 'GET') {
      const slug = str(input, 'book', 100);
      if (!BOOKS[slug]) return fail('That book is not in the library.', null, 404);
      const me = readSession() || 0;
      const list = db.reviews
        .filter(function (r) { return r.slug === slug && r.review != null && r.uid !== me; })
        .map(function (r) {
          const u = userById(r.uid);
          return { key: String(r.id), by: shortName(u ? u.name : ''), stars: r.rating, text: r.review, helpful: helpfulCount(r.id, me), at: r.reviewedAt != null ? r.reviewedAt : r.createdAt };
        })
        .sort(function (a, b) { return b.helpful - a.helpful || b.at - a.at; })
        .slice(0, 50);
      return reply({ ok: true, reviews: list });
    }
    const uid = readSession();
    if (!uid) return loggedOut();
    if (str(input, 'action', 20) !== 'helpful') return fail('Unknown action.', null, 400);
    const reviewId = parseInt(input.review, 10) || 0;
    const r = reviewById(reviewId);
    if (!r || r.review == null) return fail('That review has been taken down.');
    if (r.uid === uid) return fail('You cannot mark your own review as helpful.');
    const on = input.on === true;
    const had = db.helpful.some(function (h) { return h.uid === uid && h.reviewId === reviewId; });
    if (on && !had) {
      db.helpful.push({ uid: uid, reviewId: reviewId });
      const me = userById(uid), book = BOOKS[r.slug];
      notify(r.uid, shortName(me ? me.name : '') + ' found your review of ' + (book ? book.title : 'a book') + ' helpful.', '#/book/' + r.slug);
    }
    if (!on) db.helpful = db.helpful.filter(function (h) { return !(h.uid === uid && h.reviewId === reviewId); });
    save();
    return reply({ ok: true, on: on, helpful: helpfulCount(reviewId, uid) });
  }

  /* ---------- lists.php ---------- */
  function lists(method, input) {
    const uid = readSession();
    if (!uid) return loggedOut();
    const action = str(input, 'action', 20);
    if (action === 'delete') {
      const id = str(input, 'id', 40);
      const gone = db.lists.filter(function (l) { return l.uid === uid && l.id === id; }).map(function (l) { return l.row; });
      db.listBooks = db.listBooks.filter(function (x) { return gone.indexOf(x.list) < 0; });
      db.lists = db.lists.filter(function (l) { return gone.indexOf(l.row) < 0; });
      save();
      return reply({ ok: true });
    }
    if (action !== 'save') return fail('Unknown action.', null, 400);
    const l = input.list && typeof input.list === 'object' ? input.list : {};
    const id = typeof l.id === 'string' ? l.id : '';
    if (!/^l_[A-Za-z0-9_]{1,36}$/.test(id)) return fail('That list has an id this server cannot use.');
    let name = (typeof l.name === 'string' ? l.name : '').trim();
    if (name === '') return fail('Give the list a name.', 'name');
    name = cut(name, 60);
    const desc = cut((typeof l.desc === 'string' ? l.desc : '').trim(), 200);
    const created = Number.isInteger(l.createdAt) && l.createdAt > 946684800000 ? l.createdAt : now();
    const slugs = [];
    (Array.isArray(l.books) ? l.books : []).forEach(function (s) { if (typeof s === 'string' && slugs.indexOf(s) < 0) slugs.push(s); });

    let row = db.lists.filter(function (x) { return x.uid === uid && x.id === id; })[0];
    if (row) { row.name = name; row.desc = desc; row.createdAt = created; }
    else { row = { row: nextId(), uid: uid, id: id, name: name, desc: desc, createdAt: created }; db.lists.push(row); }
    db.listBooks = db.listBooks.filter(function (x) { return x.list !== row.row; });
    let pos = 0;
    slugs.slice(0, 500).forEach(function (slug) { if (BOOKS[slug]) db.listBooks.push({ list: row.row, slug: slug, position: pos++ }); });
    save();
    return reply({ ok: true });
  }

  /* ---------- notes.php ---------- */
  function notes(method, input) {
    const uid = readSession();
    if (!uid) return loggedOut();
    const action = str(input, 'action', 20);
    if (action === 'read') {
      const id = parseInt(str(input, 'id', 20).replace(/^n+/, ''), 10) || 0;
      db.notes.forEach(function (n) { if (n.id === id && n.uid === uid) n.read = true; });
      save();
      return reply({ ok: true });
    }
    if (action === 'readAll') {
      db.notes.forEach(function (n) { if (n.uid === uid) n.read = true; });
      save();
      return reply({ ok: true });
    }
    return fail('Unknown action.', null, 400);
  }

  /* ---------- The way in ---------- */
  const ENDPOINTS = { 'account.php': account, 'books.php': books, 'reviews.php': reviews, 'lists.php': lists, 'notes.php': notes };

  /* js/store.js calls this in place of fetch('api/' + path). It always answers with a promise. */
  function call(method, path, body) {
    const q = String(path).split('?'), handler = ENDPOINTS[q[0]];
    const input = method === 'GET' ? {} : (body || {});
    if (method === 'GET' && q[1]) q[1].split('&').forEach(function (kv) { const p = kv.split('='); input[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || ''); });
    return new Promise(function (resolve) {
      /* A moment's pause, as a real request would take, so the page never relies on an instant answer. */
      setTimeout(function () {
        if (!handler) { resolve(fail('Not found.', null, 404)); return; }
        db = load();
        Promise.resolve().then(function () { return handler(method, input); }).then(resolve, function (err) {
          console.error(err);
          resolve(reply({ ok: false, error: err && err.message ? err.message : 'That could not be saved in this browser.' }, 500));
        });
      }, 30);
    });
  }

  F.local = { call: call };
  /* What index.php would put in the page: who is signed in, the library's numbers, the demo username. */
  const uid = readSession();
  window.FolioBoot = { user: uid ? userState(uid) : null, stats: bookStats(), demoUsername: demoUsername() };
})();
