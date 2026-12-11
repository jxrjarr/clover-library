/* Folio — Lists: collections you make yourself, and the page for each one. */
(function () {
  'use strict';
  const F = window.Folio, U = F.util, M = F.motion, B = F.books, S = F.store, UI = F.ui;
  const html = U.html;
  F.pages = F.pages || {};

  const FAN = { 1: [0], 2: [-26, 26], 3: [-50, 0, 50], 4: [-72, -24, 24, 72] };

  function books(l) { return l.books.map(B.get).filter(Boolean); }
  function fan(l) {
    const bs = books(l).slice(0, 4);
    if (!bs.length) return html`<span class="list-fan-empty">No books yet</span>`;
    const xs = FAN[bs.length];
    return html`${bs.map(function (b, i) {
      return html`<span class="fan" style="--x:${xs[i]}px;--r:${(xs[i] / 72 * 11).toFixed(1)}deg">${UI.cover(b, 'fan')}</span>`;
    })}`;
  }
  function card(l) {
    return html`<a class="list-card" href="#/lists/${l.id}" data-key="${l.id}"><div class="list-fan" data-fan>${fan(l)}</div><div class="list-meta"><span class="n" data-n>${l.name}</span><span class="c" data-c>${U.plural(books(l).length, 'book')}</span></div></a>`;
  }
  function tile(b) {
    return html`<div class="tile" data-key="${b.id}"><a class="tile-link" href="#/book/${b.id}">${UI.cover(b, 'tile')}<span class="t">${b.title}</span><span class="a">${b.author}</span></a><button type="button" class="tile-remove" data-remove="${b.id}" aria-label="Remove ${b.title} from this list">${U.icon('x', 14, 3)}</button></div>`;
  }
  function meta(l) { return U.plural(books(l).length, 'book') + ' · Made ' + U.fmtDate(l.createdAt); }

  /* ---------- Sheets ---------- */
  function listForm(l) {
    return html`<form class="form-grid" novalidate><label class="field">Name<input class="input" name="name" maxlength="60" value="${l ? l.name : ''}" placeholder="Rainy day reads" autocomplete="off" data-autofocus></label><label class="field">Description <small>Optional</small><textarea class="textarea" name="desc" maxlength="200" placeholder="What ties these books together?" style="min-height:92px">${l ? l.desc : ''}</textarea></label><div class="form-error" role="alert" hidden></div></form>`;
  }
  function newList(bookId) {
    if (!UI.requireAuth('make lists')) return;
    UI.sheet({
      title: 'New list',
      body: listForm(null),
      foot: html`<button type="button" class="btn btn--primary" data-save>Create list</button><button type="button" class="btn" data-cancel>Cancel</button>`,
      onMount: function (api) {
        const form = U.$('form', api.el);
        const save = function () {
          const name = form.elements.name.value.trim();
          if (!name) { UI.formError(form, { field: 'name', error: 'Give your list a name.' }); return; }
          const l = S.createList(name, form.elements.desc.value);
          if (bookId) S.toggleInList(l.id, bookId);
          api.close();
          UI.toast('Made “' + l.name + '”');
          F.router.go('#/lists/' + l.id);
        };
        form.addEventListener('submit', function (e) { e.preventDefault(); save(); });
        U.$('[data-save]', api.el).addEventListener('click', save);
        U.$('[data-cancel]', api.el).addEventListener('click', function () { api.close(); });
      }
    });
  }
  function editList(l) {
    UI.sheet({
      title: 'Edit list',
      body: listForm(l),
      foot: html`<button type="button" class="btn btn--primary" data-save>Save changes</button><button type="button" class="btn" data-cancel>Cancel</button>`,
      onMount: function (api) {
        const form = U.$('form', api.el);
        const save = function () {
          const name = form.elements.name.value.trim();
          if (!name) { UI.formError(form, { field: 'name', error: 'A list needs a name.' }); return; }
          S.updateList(l.id, { name: name, desc: form.elements.desc.value });
          api.close();
          UI.toast('List updated');
        };
        form.addEventListener('submit', function (e) { e.preventDefault(); save(); });
        U.$('[data-save]', api.el).addEventListener('click', save);
        U.$('[data-cancel]', api.el).addEventListener('click', function () { api.close(); });
      }
    });
  }
  /* Search the catalogue and tick books in or out of a list. */
  function addBooks(l) {
    const results = function (q) {
      const found = q.trim() ? B.search(q).books.slice(0, 30) : B.top(12);
      if (!found.length) return html`<div class="search-empty"><b>No matches for “${q.trim()}”</b>Try a title or an author.</div>`;
      return html`${found.map(function (b) {
        return html`<button type="button" class="menu-item" role="menuitemcheckbox" aria-checked="${S.inList(l.id, b.id) ? 'true' : 'false'}" data-book="${b.id}">${UI.cover(b, 'xs')}<span class="grow"><span class="pick-t">${B.mark(b.title, q)}</span><small>${b.author} · ${b.year}</small></span><svg class="menu-check" viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="M5 12l5 5 9-10"></path></svg></button>`;
      })}`;
    };
    UI.sheet({
      title: 'Add to ' + l.name, size: 'wide',
      body: html`<label class="search search--flat">${U.icon('search', 20, 2.5)}<input type="search" placeholder="Search by title or author" aria-label="Search books to add" autocomplete="off" spellcheck="false" data-autofocus></label><div class="pick-list" role="menu" aria-label="Books" data-results>${results('')}</div>`,
      foot: html`<button type="button" class="btn btn--primary" data-done>Done</button>`,
      onMount: function (api) {
        const input = U.$('input', api.el), box = U.$('[data-results]', api.el);
        input.addEventListener('input', function () { box.innerHTML = String(results(input.value)); box.scrollTop = 0; });
        U.on(box, 'click', '[data-book]', function (e, btn) {
          const on = S.toggleInList(l.id, btn.dataset.book);
          btn.setAttribute('aria-checked', on ? 'true' : 'false');
        });
        U.$('[data-done]', api.el).addEventListener('click', function () { api.close(); });
      }
    });
  }

  /* ---------- All lists ---------- */
  F.pages.lists = {
    title: 'Lists', nav: 'lists',
    newList: newList,
    render: function () {
      const lists = S.lists();
      return html`<div class="page page--lists">
        <header class="page-head page-head--end" data-enter>
          <div class="page-head-text"><h1 class="h1 h1--serif">${UI.hl('^Lists')}</h1><p class="sub" data-sub>${lists.length ? 'Collections you put together, for any reason at all.' : 'Group books any way you like: by mood, by season, by who you would lend them to.'}</p></div>
          <button type="button" class="btn btn--primary" data-new-list>${U.icon('plus', 18, 3)}New list</button>
        </header>
        <div class="list-grid" data-grid>${lists.map(function (l) { return card(l); })}<button type="button" class="list-card list-card--new" data-new-list data-key="__new"><span class="plus">${U.icon('plus', 22, 3)}</span>New list</button></div>
      </div>`;
    },
    mount: function (root, p, o) {
      const grid = U.$('[data-grid]', root);
      if (!(o && o.instant)) M.enter(U.$$('.list-card', grid), { delay: 90, stagger: 55, y: 20, scale: .97 });
      U.on(root, 'click', '[data-new-list]', function () { newList(); });
      const off = S.on('lists', function () {
        const lists = S.lists().concat([{ id: '__new' }]);
        const add = grid.querySelector('[data-key="__new"]');
        M.flip(function () { return U.$$('.list-card', grid); }, function () {
          UI.reconcile(grid, lists, function (l) { return l.id; }, function (l) { return l.id === '__new' ? add : U.el(String(card(l))); });
        });
        S.lists().forEach(function (l) {
          const el = grid.querySelector('[data-key="' + l.id + '"]');
          if (!el) return;
          U.$('[data-n]', el).textContent = l.name;
          U.$('[data-c]', el).textContent = U.plural(books(l).length, 'book');
          U.$('[data-fan]', el).innerHTML = String(fan(l));
        });
      });
      return off;
    }
  };

  /* ---------- One list ---------- */
  F.pages.list = {
    title: function (p) { const l = S.list(p.id); return l ? l.name : 'List not found'; },
    nav: 'lists',
    render: function (p) {
      const l = S.list(p.id);
      if (!l) {
        return html`<div class="page page--lists notfound">${UI.empty('list', 'That list is gone', 'It may have been deleted, or the link is not quite right.', html`<a class="btn btn--primary btn--md" href="#/lists">See your lists</a>`)}</div>`;
      }
      const bs = books(l);
      return html`<div class="page page--lists">
        <nav class="crumbs" aria-label="Breadcrumb" data-enter><a href="#/lists">${U.icon('chevLeft', 16, 3)}Lists</a><span aria-hidden="true">/</span><span aria-current="page" data-crumb>${l.name}</span></nav>
        <header class="list-head" data-enter>
          <div class="page-head-text"><h1 class="h1 h1--serif" data-name>${l.name}</h1><p class="list-desc" data-desc ${l.desc ? '' : U.raw('hidden')}>${l.desc}</p><span class="sub" data-meta>${meta(l)}</span></div>
          <div class="list-actions"><button type="button" class="btn btn--sm btn--primary" data-add>${U.icon('plus', 16, 3)}Add books</button><button type="button" class="btn btn--sm" data-edit>${U.icon('pencil', 16, 2.5)}Edit</button><button type="button" class="btn btn--sm btn--danger" data-delete>${U.icon('trash', 16, 2.5)}Delete</button></div>
        </header>
        <div class="book-grid" data-grid>${bs.map(tile)}</div>
        <div class="panel" data-empty ${bs.length ? U.raw('hidden') : ''}>${UI.empty('bookmark', 'This list is waiting for its first book', 'Add a few and they line up here.', html`<button type="button" class="btn btn--sm btn--meadow" data-add>${U.icon('plus', 16, 3)}Add books</button>`)}</div>
      </div>`;
    },
    mount: function (root, p, o) {
      const l = S.list(p.id);
      if (!l) return null;
      const grid = U.$('[data-grid]', root), empty = U.$('[data-empty]', root);
      if (!(o && o.instant)) M.enter(U.$$('.tile', grid), { delay: 110, stagger: 40, y: 22, scale: .96 });

      U.on(root, 'click', '[data-add]', function () { addBooks(l); });
      U.on(root, 'click', '[data-edit]', function () { editList(l); });
      U.on(root, 'click', '[data-remove]', function (e, btn) {
        const id = btn.dataset.remove, book = B.get(id), at = l.books.indexOf(id);
        S.toggleInList(l.id, id);
        UI.toast('Removed ' + book.title, { action: { label: 'Undo', run: function () { S.insertInList(l.id, id, at); } } });
      });
      U.on(root, 'click', '[data-delete]', function () {
        const n = books(l).length;
        UI.confirm({
          title: 'Delete this list?', danger: true, confirm: 'Delete list',
          text: '“' + l.name + '” and its ' + U.plural(n, 'book') + ' will leave your lists. The books stay on your shelves.'
        }).then(function (yes) {
          if (!yes) return;
          const removed = S.deleteList(l.id);
          F.router.go('#/lists');
          UI.toast('Deleted “' + l.name + '”', { action: { label: 'Undo', run: function () { S.restoreList(removed); } } });
        });
      });

      const off = S.on('lists', function (d) {
        if (d.id !== l.id || d.what === 'delete') return;
        const bs = books(l);
        M.flip(function () { return U.$$('.tile', grid); }, function () {
          UI.reconcile(grid, bs, function (b) { return b.id; }, function (b) { return U.el(String(tile(b))); });
        });
        empty.hidden = bs.length > 0;
        M.rollText(U.$('[data-meta]', root), meta(l));
        if (d.what === 'update') {
          const desc = U.$('[data-desc]', root);
          U.$('[data-name]', root).textContent = l.name;
          U.$('[data-crumb]', root).textContent = l.name;
          desc.textContent = l.desc; desc.hidden = !l.desc;
          document.title = l.name + ' · Clover Library';
        }
      });
      return off;
    }
  };
})();
