/* Folio — the data layer. Accounts, shelves, ratings, progress, reviews and lists all live
   behind this one module. They are kept in MySQL by the PHP endpoints in api/.

   index.php puts the signed-in member's data in the page (window.FolioBoot), so every read
   here is instant. A change updates that copy at once, so the page reacts straight away,
   then goes to the server in the background, one at a time and in order. If the server
   says no, the member is told and the page is put back in step with what MySQL holds.
   Signing in and the account settings wait for the server's answer, so they return promises.

   A copy with no PHP behind it (the GitHub Pages site) loads js/local.js, which answers the same
   requests from this browser's own storage and makes window.FolioBoot. call() then goes there. */
(function () {
  'use strict';
  const F = window.Folio, U = F.util, B = F.books;
  const S = F.store = {};
  const boot = window.FolioBoot || {};
  S.persistent = true;

  /* ---------- Events ---------- */
  const subs = {};
  S.on = function (type, fn) {
    (subs[type] = subs[type] || []).push(fn);
    return function () { subs[type] = (subs[type] || []).filter(function (f) { return f !== fn; }); };
  };
  function emit(type, detail) {
    (subs[type] || []).slice().forEach(function (fn) {
      try { fn(detail || {}); } catch (e) { console.error(e); }
    });
  }

  /* ---------- Talking to the server ---------- */
  const OFFLINE = 'Clover Library cannot reach its server. Check that Apache and MySQL are running in the XAMPP Control Panel.';
  function call(method, path, body) {
    if (F.local) return F.local.call(method, path, body);
    const o ={ method: method, credentials: 'same-origin', cache: 'no-store', headers: {} };
    if (body) { o.headers['Content-Type'] = 'application/json'; o.headers['X-Folio'] = '1'; o.body = JSON.stringify(body); }
    return fetch('api/' + path, o).then(function (r) {
      return r.json().catch(function () { return { ok: false, error: 'The server sent back something unexpected (HTTP ' + r.status + ').' }; })
        .then(function (d) { d.status = r.status; return d; });
    }, function () { return { ok: false, error: OFFLINE, offline: true }; });
  }
  /* Changes go out one after another, so a quick rate-then-shelve arrives in that order. */
  let queue = Promise.resolve();
  function enqueue(job) {
    const p = queue.then(job);
    queue = p.catch(function () { /* keep the queue going */ });
    return p;
  }
  function send(path, body, then) {
    return enqueue(function () {
      return call('POST', path, body).then(function (d) {
        if (d.ok) { if (then) then(d); return d; }
        problem(d);
        return d;
      });
    });
  }
  function problem(d) {
    if (d.status === 401) {
      me = null;
      emit('error', { message: d.error });
      emit('auth', { user: null });
      return;
    }
    emit('error', { message: d.error || 'That change could not be saved.' });
    resync();
  }
  /* After a failed save: show what the server actually has. */
  function resync() {
    call('GET', 'account.php').then(function (d) {
      if (!d.ok) return;
      me = d.user;
      if (d.stats) B.setStats(d.stats);
      reviewCache = {};
      emit('auth', { user: me, refresh: true });
    });
  }
  function applyStats(stats) {
    if (!stats) return;
    B.setStats(stats);
    emit('stats', { ids: Object.keys(stats) });
  }
  function tz() { return new Date().getTimezoneOffset(); }

  /* ---------- Accounts ---------- */
  let me = boot.user || null;
  let demoUsername = boot.demoUsername || F.data.demo.username;
  function signedIn(d) {
    me = d.user;
    if (me && me.demo) demoUsername = me.username;
    reviewCache = {};
    if (d.stats) B.setStats(d.stats);
    emit('auth', { user: me });
  }

  S.user = function () { return me; };
  /* What the "Use the demo account" shortcut fills in: the demo member's current username. */
  S.demoHint = function () { return { username: demoUsername, password: F.data.demo.password }; };
  S.login = function (identifier, password, remember) {
    return enqueue(function () {
      return call('POST', 'account.php', { action: 'login', identifier: identifier, password: password, remember: !!remember, tz: tz() });
    }).then(function (d) { if (d.ok) signedIn(d); return d; });
  };
  S.signup = function (f, remember) {
    return enqueue(function () {
      return call('POST', 'account.php', { action: 'signup', name: f.name, username: f.username, email: f.email, password: f.password, remember: !!remember });
    }).then(function (d) { if (d.ok) signedIn(d); return d; });
  };
  S.logout = function () {
    me = null;
    reviewCache = {};
    emit('auth', { user: null });
    return enqueue(function () { return call('POST', 'account.php', { action: 'logout' }); });
  };
  S.updateProfile = function (f) {
    return enqueue(function () {
      return call('POST', 'account.php', { action: 'profile', name: f.name, username: f.username, email: f.email });
    }).then(function (d) {
      if (d.ok && me) {
        me.name = d.user.name; me.username = d.user.username; me.email = d.user.email;
        if (me.demo) demoUsername = me.username;
        emit('profile');
      }
      return d;
    });
  };
  S.changePassword = function (current, next) {
    return enqueue(function () { return call('POST', 'account.php', { action: 'password', current: current, next: next }); });
  };
  S.setPref = function (key, value) {
    me.prefs = me.prefs || {};
    me.prefs[key] = value;
    emit('prefs', { key: key });
    send('account.php', { action: 'pref', key: key, value: value });
  };
  S.pref = function (key) { return me && me.prefs ? me.prefs[key] : null; };
  /* Puts the demo shelves back the way they shipped. */
  S.resetDemo = function () {
    return enqueue(function () { return call('POST', 'account.php', { action: 'resetDemo', tz: tz() }); }).then(function (d) {
      if (!d.ok) { problem(d); return d; }
      me = d.user;
      demoUsername = me.username;
      reviewCache = {};
      B.setStats(d.stats);
      emit('auth', { user: me, refresh: true });
      return d;
    });
  };
  S.deleteAccount = function () {
    return enqueue(function () { return call('POST', 'account.php', { action: 'delete' }); }).then(function (d) {
      if (!d.ok) { problem(d); return d; }
      me = null;
      reviewCache = {};
      B.setStats(d.stats);
      emit('auth', { user: null });
      return d;
    });
  };
  S.exportData = function () {
    return JSON.stringify(me, null, 2);
  };

  /* ---------- Shelves, ratings, progress ---------- */
  const EMPTY = Object.freeze({ status: null, rating: 0, page: 0, review: null });
  function entry(id, create) {
    if (!me) return EMPTY;
    let e = me.books[id];
    if (!e && create) e = me.books[id] = { status: null, rating: 0, page: 0, review: null };
    return e || EMPTY;
  }
  function dayKey(ts) { return U.dayKey(ts); }
  function logDay(ts) { me.days[dayKey(ts)] = 1; }
  /* Sends where a book now stands, and the reading days that changed since `daysBefore`. */
  function saveEntry(id, daysBefore) {
    const add = [], remove = [];
    for (const k in me.days) if (!daysBefore[k]) add.push(k);
    for (const k in daysBefore) if (!me.days[k]) remove.push(k);
    send('books.php', { action: 'entry', id: id, entry: me.books[id] || null, days: { add: add, remove: remove } }, function (d) { applyStats(d.stats); });
  }
  function days() { return Object.assign({}, me.days); }

  S.entry = function (id) { return entry(id); };
  S.progress = function (id) {
    const b = B.get(id), e = entry(id);
    const pg = e.status === 'read' ? b.pages : U.clamp(e.page || 0, 0, b.pages);
    return { page: pg, total: b.pages, ratio: pg / b.pages, pct: Math.round(pg / b.pages * 100) };
  };
  /* "Page 203 of 254 · 80%" */
  S.where = function (id) {
    const b = B.get(id), p = S.progress(id);
    return B.position(b, p.page) + ' · ' + (p.page <= 1 ? 'just started' : p.pct + '%');
  };
  S.rate = function (id, n) {
    const before = days(), e = entry(id, true), prev = e.rating || 0;
    e.rating = prev === n ? 0 : n;
    e.ratedAt = e.rating ? Date.now() : null;
    emit('book', { id: id, what: 'rating', prev: prev, value: e.rating });
    saveEntry(id, before);
    return e.rating;
  };
  S.setStatus = function (id, status) {
    const before = days(), e = entry(id, true), b = B.get(id), prev = e.status || null, now = Date.now();
    if (prev === status) return prev;
    e.status = status || null;
    if (status === 'want') e.addedAt = now;
    if (status === 'reading') {
      e.startedAt = prev === 'dnf' && e.startedAt ? e.startedAt : now;
      if (!(e.page >= 1) || e.page >= b.pages) e.page = 1;
      e.addedAt = e.addedAt || now;
    }
    if (status === 'read') {
      e.finishedAt = now; e.page = b.pages;
      e.startedAt = e.startedAt || now; e.addedAt = e.addedAt || now;
      logDay(now);
    }
    if (status === 'dnf') { e.stoppedAt = now; e.addedAt = e.addedAt || now; }
    emit('book', { id: id, what: 'status', prev: prev, value: e.status });
    saveEntry(id, before);
    return e.status;
  };
  S.setPage = function (id, page) {
    const before = days(), e = entry(id, true), b = B.get(id), prev = e.page || 0;
    const pg = U.clamp(Math.round(page), 1, b.pages);
    if (pg === prev && e.status === 'reading') return pg;
    e.page = pg;
    if (pg > prev) logDay(Date.now());
    if (e.status !== 'reading') { e.status = 'reading'; e.startedAt = e.startedAt || Date.now(); e.addedAt = e.addedAt || Date.now(); }
    emit('book', { id: id, what: 'progress', prev: prev, value: pg });
    saveEntry(id, before);
    return pg;
  };
  S.snapshot = function (id) { return JSON.stringify({ e: (me && me.books[id]) || null, d: me ? me.days : {} }); };
  S.restore = function (id, snap) {
    const v = JSON.parse(snap), before = days();
    if (v.e) me.books[id] = v.e; else delete me.books[id];
    me.days = v.d || me.days;
    emit('book', { id: id, what: 'restore' });
    saveEntry(id, before);
  };

  /* ---------- Reviews ---------- */
  S.saveReview = function (id, text) {
    const before = days(), e = entry(id, true), isNew = !e.review;
    e.review = { text: String(text).trim(), at: Date.now() };
    emit('book', { id: id, what: 'review' });
    saveEntry(id, before);
    return isNew;
  };
  S.deleteReview = function (id) {
    const before = days(), e = entry(id, true);
    e.review = null;
    emit('book', { id: id, what: 'review' });
    saveEntry(id, before);
  };
  /* Other members' reviews of a book, most helpful first: a promise of
     [{ key, by, stars, text, helpful, at }]. Fetched once per book and kept. */
  let reviewCache = {};
  S.reviews = function (id) {
    if (!reviewCache[id]) {
      reviewCache[id] = call('GET', 'reviews.php?book=' + encodeURIComponent(id)).then(function (d) {
        if (d.ok) return d.reviews;
        delete reviewCache[id];
        return Promise.reject(new Error(d.error || 'Reviews could not be loaded.'));
      });
    }
    return reviewCache[id];
  };
  S.isHelpful = function (id, key) { return !!(me && me.helpful[key]); };
  S.toggleHelpful = function (id, key) {
    if (me.helpful[key]) delete me.helpful[key]; else me.helpful[key] = 1;
    const on = !!me.helpful[key];
    emit('helpful', { id: id, key: key });
    send('reviews.php', { action: 'helpful', review: +key, on: on });
    return on;
  };

  /* ---------- Derived views ---------- */
  const DATE_OF = { read: 'finishedAt', reading: 'startedAt', want: 'addedAt', dnf: 'stoppedAt' };
  const DATE_WORD = { read: 'Finished', reading: 'Started', want: 'Added', dnf: 'Stopped' };
  S.STATUS = { read: 'Read', reading: 'Reading', want: 'Want to Read', dnf: 'Did Not Finish' };
  S.SHELF_NAME = { read: 'Read', reading: 'Currently Reading', want: 'Want to Read', dnf: 'Did Not Finish' };
  S.dateOf = function (e) { return e.status ? (e[DATE_OF[e.status]] || e.addedAt || 0) : 0; };
  S.dateLabel = function (e) { return e.status ? DATE_WORD[e.status] + ' ' + U.fmtDate(S.dateOf(e)) : ''; };
  S.counts = function () {
    const c = { all: 0, read: 0, reading: 0, want: 0, dnf: 0 };
    if (!me) return c;
    for (const id in me.books) {
      const st = me.books[id].status;
      if (st && B.get(id)) { c[st]++; c.all++; }
    }
    return c;
  };
  /* Books on a shelf ("all" for every shelf): what you are reading first, then newest activity. */
  S.shelf = function (status) {
    const out = [];
    if (!me) return out;
    for (const id in me.books) {
      const e = me.books[id], b = B.get(id);
      if (!b || !e.status) continue;
      if (status && status !== 'all' && e.status !== status) continue;
      out.push({ book: b, entry: e, date: S.dateOf(e) });
    }
    out.sort(function (x, y) {
      const rx = x.entry.status === 'reading' ? 1 : 0, ry = y.entry.status === 'reading' ? 1 : 0;
      return ry - rx || y.date - x.date;
    });
    return out;
  };
  S.streak = function () {
    if (!me) return 0;
    let n = 0, t = Date.now();
    if (!me.days[dayKey(t)]) t -= U.DAY;
    while (me.days[dayKey(t)]) { n++; t -= U.DAY; }
    return n;
  };
  S.stats = function () {
    const year = new Date().getFullYear();
    let readThisYear = 0, sum = 0, rated = 0, reviews = 0;
    if (me) {
      for (const id in me.books) {
        const e = me.books[id];
        if (!B.get(id)) continue;
        if (e.status === 'read' && new Date(e.finishedAt).getFullYear() === year) readThisYear++;
        if (e.rating) { sum += e.rating; rated++; }
        if (e.review) reviews++;
      }
    }
    const goal = me ? me.goal : 12;
    return {
      /* With nothing rated yet the average is a dash, not a made-up zero. */
      year: year, readThisYear: readThisYear, avg: rated ? (sum / rated).toFixed(1) : '–', rated: rated, reviews: reviews,
      streak: S.streak(), goal: goal, goalRatio: U.clamp(readThisYear / goal, 0, 1)
    };
  };
  S.setGoal = function (n) {
    me.goal = U.clamp(Math.round(n), 1, 200);
    emit('goal');
    send('account.php', { action: 'goal', goal: me.goal });
    return me.goal;
  };
  /* What you have been up to, newest first, read straight off the shelves. */
  S.activity = function (limit) {
    const ev = [];
    if (!me) return ev;
    for (const id in me.books) {
      const e = me.books[id], b = B.get(id);
      if (!b) continue;
      if (e.status === 'read' && e.finishedAt) ev.push({ at: e.finishedAt, type: 'finished', book: b });
      if (e.status === 'reading' && e.startedAt) ev.push({ at: e.startedAt, type: 'started', book: b });
      if (e.status === 'want' && e.addedAt) ev.push({ at: e.addedAt, type: 'want', book: b });
      if (e.status === 'dnf' && e.stoppedAt) ev.push({ at: e.stoppedAt, type: 'stopped', book: b });
      if (e.review) ev.push({ at: e.review.at + 1, type: 'reviewed', book: b });
      else if (e.rating && e.ratedAt && e.ratedAt !== e.finishedAt) ev.push({ at: e.ratedAt + 1, type: 'rated', book: b, rating: e.rating });
    }
    ev.sort(function (a, b) { return b.at - a.at; });
    return ev.slice(0, limit || 8);
  };
  S.genreCounts = function () {
    const counts = {};
    if (me) {
      for (const id in me.books) {
        const b = B.get(id);
        if (b && me.books[id].status === 'read') counts[b.genre] = (counts[b.genre] || 0) + 1;
      }
    }
    return Object.keys(counts).map(function (g) { return { genre: g, count: counts[g] }; }).sort(function (a, b) { return b.count - a.count; });
  };

  /* ---------- Lists ---------- */
  function saveList(l) { send('lists.php', { action: 'save', list: l }); }
  S.lists = function () { return me ? me.lists : []; };
  S.list = function (id) { return S.lists().filter(function (l) { return l.id === id; })[0] || null; };
  S.createList = function (name, desc) {
    const l = { id: 'l_' + U.uid(), name: String(name).trim().slice(0, 60), desc: String(desc || '').trim().slice(0, 200), createdAt: Date.now(), books: [] };
    me.lists.unshift(l);
    emit('lists', { id: l.id, what: 'create' });
    saveList(l);
    return l;
  };
  S.updateList = function (id, f) {
    const l = S.list(id);
    if (!l) return;
    l.name = String(f.name).trim().slice(0, 60); l.desc = String(f.desc || '').trim().slice(0, 200);
    emit('lists', { id: id, what: 'update' });
    saveList(l);
  };
  S.deleteList = function (id) {
    const i = me.lists.findIndex(function (l) { return l.id === id; });
    if (i < 0) return null;
    const removed = me.lists.splice(i, 1)[0];
    emit('lists', { id: id, what: 'delete' });
    send('lists.php', { action: 'delete', id: id });
    return { list: removed, index: i };
  };
  S.restoreList = function (r) {
    me.lists.splice(Math.min(r.index, me.lists.length), 0, r.list);
    emit('lists', { id: r.list.id, what: 'create' });
    saveList(r.list);
  };
  S.inList = function (listId, bookId) { const l = S.list(listId); return !!l && l.books.indexOf(bookId) >= 0; };
  S.toggleInList = function (listId, bookId) {
    const l = S.list(listId);
    if (!l) return false;
    const i = l.books.indexOf(bookId);
    if (i >= 0) l.books.splice(i, 1); else l.books.push(bookId);
    emit('lists', { id: listId, what: 'books', book: bookId });
    saveList(l);
    return i < 0;
  };

  /* Puts a book back at a given place in a list (used to undo a removal). */
  S.insertInList = function (listId, bookId, index) {
    const l = S.list(listId);
    if (!l || l.books.indexOf(bookId) >= 0) return;
    l.books.splice(U.clamp(index, 0, l.books.length), 0, bookId);
    emit('lists', { id: listId, what: 'books', book: bookId });
    saveList(l);
  };

  /* ---------- Notifications ---------- */
  S.notes = function () { return me ? me.notes.slice().sort(function (a, b) { return b.at - a.at; }) : []; };
  S.unread = function () { return me ? me.notes.filter(function (n) { return !n.read; }).length : 0; };
  S.readNote = function (id) {
    const n = me.notes.filter(function (x) { return x.id === id; })[0];
    if (n && !n.read) { n.read = true; emit('notes'); send('notes.php', { action: 'read', id: id }); }
  };
  S.readAllNotes = function () {
    me.notes.forEach(function (n) { n.read = true; });
    emit('notes');
    send('notes.php', { action: 'readAll' });
  };
})();
