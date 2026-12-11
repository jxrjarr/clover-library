/* Folio — Profile: who you are, your reading goal, what you have been up to, and settings. */
(function () {
  'use strict';
  const F = window.Folio, U = F.util, M = F.motion, B = F.books, S = F.store, UI = F.ui, Shell = F.shell;
  const html = U.html;
  F.pages = F.pages || {};

  const VERB = { finished: 'Finished', started: 'Started', want: 'Wants to read', stopped: 'Stopped reading', reviewed: 'Reviewed', rated: 'Rated' };

  function totalRead() { return S.counts().read; }
  function goalNote(st) {
    const left = st.goal - st.readThisYear;
    if (left <= 0) return st.readThisYear > st.goal ? 'Goal beaten by ' + (st.readThisYear - st.goal) + '. Raise it if you want a new target.' : 'Goal reached. Raise it if you want a new target.';
    const now = new Date(), end = new Date(now.getFullYear() + 1, 0, 1);
    const days = Math.max(1, Math.ceil((end - now) / U.DAY));
    return U.plural(left, 'book') + ' to go · ' + U.plural(days, 'day') + ' left in ' + st.year;
  }
  function activityRow(ev) {
    const b = ev.book;
    return html`<a class="activity-row" href="#/book/${b.id}">${UI.cover(b, 'xs')}<span class="what">${ev.type === 'want' ? html`Added <b>${b.title}</b> to Want to Read` : html`${VERB[ev.type]} <b>${b.title}</b>${ev.type === 'rated' ? html` · <span class="inline-clover">${U.clover(ev.rating, 16)}${ev.rating}</span>` : ''}`}</span><time>${U.ago(ev.at)}</time></a>`;
  }
  function activity() {
    const ev = S.activity(7);
    if (!ev.length) return UI.empty('bookLines', 'Nothing yet', 'Shelve or rate a book and it shows up here.', html`<a class="btn btn--sm btn--meadow" href="#/charts">Browse the Top Charts</a>`);
    return html`${ev.map(activityRow)}`;
  }
  function genres() {
    const g = S.genreCounts();
    if (!g.length) return html`<span class="muted">Finish a book and your genres start to take shape here.</span>`;
    const max = g[0].count;
    return html`<div class="genre-bars">${g.slice(0, 6).map(function (x, i) {
      return html`<div class="genre-bar dist-row" style="--n:${i}"><span class="l">${x.genre}</span>${UI.bar(x.count / max, 'bar--moss')}<span class="v">${x.count}</span></div>`;
    })}</div>`;
  }
  function download(name, text) {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  function editProfile() {
    const u = S.user();
    UI.sheet({
      title: 'Edit profile',
      body: html`<form class="form-grid" novalidate><label class="field">Name<input class="input" name="name" maxlength="60" value="${u.name}" autocomplete="name" data-autofocus></label><label class="field">Username<input class="input" name="username" maxlength="20" value="${u.username}" autocomplete="username" autocapitalize="none" spellcheck="false"></label><label class="field">Email<input class="input" type="email" name="email" maxlength="120" value="${u.email}" autocomplete="email" autocapitalize="none" spellcheck="false"></label><div class="form-error" role="alert" hidden></div></form>`,
      foot: html`<button type="button" class="btn btn--primary" data-save>Save changes</button><button type="button" class="btn" data-cancel>Cancel</button>`,
      onMount: function (api) {
        const form = U.$('form', api.el);
        let busy = false;
        const save = function () {
          if (busy) return;
          busy = true;
          S.updateProfile({ name: form.elements.name.value, username: form.elements.username.value, email: form.elements.email.value }).then(function (res) {
            busy = false;
            UI.formError(form, res);
            if (!res.ok) return;
            api.close();
            UI.toast('Profile updated');
          });
        };
        form.addEventListener('submit', function (e) { e.preventDefault(); save(); });
        U.$('[data-save]', api.el).addEventListener('click', save);
        U.$('[data-cancel]', api.el).addEventListener('click', function () { api.close(); });
      }
    });
  }
  function changePassword() {
    UI.sheet({
      title: 'Change password',
      body: html`<form class="form-grid" novalidate><input class="sr-only" type="text" name="username" autocomplete="username" value="${S.user().username}" tabindex="-1" aria-hidden="true" readonly><label class="field">Current password<input class="input" type="password" name="current" autocomplete="current-password" maxlength="200" data-autofocus></label><label class="field">New password <small>At least 6 characters</small><input class="input" type="password" name="next" autocomplete="new-password" maxlength="200"></label><div class="form-error" role="alert" hidden></div></form>`,
      foot: html`<button type="button" class="btn btn--primary" data-save>Change password</button><button type="button" class="btn" data-cancel>Cancel</button>`,
      onMount: function (api) {
        const form = U.$('form', api.el);
        let busy = false;
        const save = function () {
          if (busy) return;
          busy = true;
          S.changePassword(form.elements.current.value, form.elements.next.value).then(function (res) {
            busy = false;
            UI.formError(form, res);
            if (!res.ok) return;
            api.close();
            UI.toast('Password changed');
          });
        };
        form.addEventListener('submit', function (e) { e.preventDefault(); save(); });
        U.$('[data-save]', api.el).addEventListener('click', save);
        U.$('[data-cancel]', api.el).addEventListener('click', function () { api.close(); });
      }
    });
  }

  F.pages.profile = {
    title: 'Profile', nav: 'profile',
    render: function () {
      const u = S.user(), st = S.stats(), reduce = S.pref('reduceMotion') === true;
      return html`<div class="page page--profile">
        <header class="page-head" data-enter><div class="page-head-text"><h1 class="h1 h1--serif">${UI.hl('^Profile')}</h1><p class="sub">Your reading life, in numbers.</p></div></header>
        <section class="profile-card" data-enter>
          <span class="avatar-xl" data-initials aria-hidden="true">${U.initials(u.name)}</span>
          <div class="profile-id"><h2 data-name>${u.name}</h2><span data-handle>@${u.username} · Member since ${U.fmtMonthYear(u.createdAt)}</span></div>
          <div class="profile-actions"><button type="button" class="btn btn--md" data-edit>${U.icon('pencil', 18, 2.5)}Edit profile</button><button type="button" class="btn btn--md" data-logout>${U.icon('logout', 18, 2.5)}Log out</button></div>
        </section>
        <div class="stat-row">
          <div class="stat-card" data-enter><span class="k">Books read</span><span class="v" data-stat="total">${totalRead()}</span></div>
          <div class="stat-card stat-card--meadow" data-enter><span class="k">Avg rating given</span><span class="v" data-stat="avg">${st.avg}</span></div>
          <div class="stat-card stat-card--sprout" data-enter><span class="k">Reviews written</span><span class="v" data-stat="reviews">${st.reviews}</span></div>
          <div class="stat-card stat-card--moss" data-enter><span class="k">Reading streak</span><span class="v" data-stat="streak">${st.streak}d</span></div>
        </div>
        <div class="two-col">
          <section class="panel" data-enter>
            <div class="panel-head panel-head--meadow"><h2>${UI.hl(st.year + ' *reading goal*')}</h2><span data-goal-pct>${Math.round(st.goalRatio * 100)}%</span></div>
            <div class="goal-panel">
              <div class="goal-row">
                <span><span class="goal-big" data-goal-read>${st.readThisYear}</span> <span class="goal-note">of <span data-goal-of>${st.goal}</span> books</span></span>
                <div class="stepper" role="group" aria-label="Books to read this year"><button type="button" data-step="-1" aria-label="Lower goal">${U.icon('minus', 18, 3)}</button><output data-goal-out aria-live="polite">${st.goal}</output><button type="button" data-step="1" aria-label="Raise goal">${U.icon('plus', 18, 3)}</button></div>
              </div>
              <div class="bar bar--lg"><div class="bar-fill${st.goalRatio > 0 ? '' : ' is-empty'}" data-p="${st.goalRatio.toFixed(4)}" data-goal-fill style="--p:0"></div></div>
              <span class="goal-note" data-goal-note>${goalNote(st)}</span>
            </div>
          </section>
          <section class="panel" data-enter>
            <div class="panel-head panel-head--sprout"><h2>${UI.hl('^What you finish')}</h2><span>By genre</span></div>
            <div class="pad" data-genres>${genres()}</div>
          </section>
        </div>
        <div class="two-col">
          <section class="panel" data-enter>
            <div class="panel-head panel-head--moss"><h2>${UI.hl('^Recent activity')}</h2><a href="#/shelves">My Shelves</a></div>
            <div data-activity>${activity()}</div>
          </section>
          <section class="panel" data-enter>
            <div class="panel-head"><h2>${UI.hl('^Settings')}</h2><span>Saved to your account</span></div>
            <div class="settings-row"><div class="txt"><b id="rm-label">Reduce motion</b><span>Swap slides and springs for simple fades. When off, Clover Library follows your system setting.</span></div><button type="button" class="switch" role="switch" aria-checked="${reduce ? 'true' : 'false'}" aria-labelledby="rm-label" data-reduce></button></div>
            <div class="settings-row"><div class="txt"><b>Password</b><span>Change the password for @${u.username}.</span></div><button type="button" class="btn btn--sm" data-password>${U.icon('lock', 16, 2.5)}Change</button></div>
            <div class="settings-row"><div class="txt"><b>Your data</b><span>Download your shelves, ratings, reviews and lists as a file.</span></div><button type="button" class="btn btn--sm" data-export>Download</button></div>
            ${u.demo ? html`<div class="settings-row"><div class="txt"><b>Demo data</b><span>Put the demo shelves back the way they started.</span></div><button type="button" class="btn btn--sm" data-reset>${U.icon('refresh', 16, 2.5)}Reset</button></div>` : ''}
            <div class="settings-row"><div class="txt"><b>Delete account</b><span>Removes this account and everything on its shelves from Clover Library.</span></div><button type="button" class="btn btn--sm btn--danger" data-delete>${U.icon('trash', 16, 2.5)}Delete</button></div>
          </section>
        </div>
      </div>`;
    },
    mount: function (root, p, o) {
      if (!(o && o.instant)) U.$$('[data-stat]', root).forEach(function (el) { M.countUp(el, el.textContent); });

      function numbers() {
        const st = S.stats();
        M.rollText(U.$('[data-stat="total"]', root), String(totalRead()));
        M.rollText(U.$('[data-stat="avg"]', root), st.avg);
        M.rollText(U.$('[data-stat="reviews"]', root), String(st.reviews));
        M.rollText(U.$('[data-stat="streak"]', root), st.streak + 'd');
        M.rollText(U.$('[data-goal-read]', root), String(st.readThisYear));
        M.rollText(U.$('[data-goal-of]', root), String(st.goal));
        M.rollText(U.$('[data-goal-out]', root), String(st.goal));
        M.rollText(U.$('[data-goal-pct]', root), Math.round(st.goalRatio * 100) + '%');
        M.rollText(U.$('[data-goal-note]', root), goalNote(st));
        const fill = U.$('[data-goal-fill]', root);
        fill.dataset.p = st.goalRatio.toFixed(4);
        fill.style.setProperty('--p', st.goalRatio.toFixed(4));
        fill.classList.toggle('is-empty', st.goalRatio <= 0);
      }

      U.on(root, 'click', '[data-step]', function (e, btn) {
        const before = S.stats(), next = before.goal + (+btn.dataset.step);
        if (next < 1 || next > 200) { M.shake(U.$('.stepper', root)); return; }
        S.setGoal(next);
        const after = S.stats();
        if (before.readThisYear < before.goal && after.readThisYear >= after.goal) M.confetti(U.$('[data-goal-out]', root), 36);
      });
      U.on(root, 'click', '[data-edit]', editProfile);
      U.on(root, 'click', '[data-password]', changePassword);
      U.on(root, 'click', '[data-logout]', function () { Shell.logout(); });
      U.on(root, 'click', '[data-reduce]', function (e, sw) {
        const on = sw.getAttribute('aria-checked') !== 'true';
        sw.setAttribute('aria-checked', on ? 'true' : 'false');
        S.setPref('reduceMotion', on ? true : null);
        UI.toast(on ? 'Reduce motion is on' : 'Motion follows your system setting');
      });
      U.on(root, 'click', '[data-export]', function () {
        download('clover-library-' + S.user().username + '.json', S.exportData());
        UI.toast('Your data is downloading');
      });
      U.on(root, 'click', '[data-reset]', function () {
        UI.confirm({ title: 'Reset the demo?', confirm: 'Reset demo', text: 'The demo shelves, ratings, reviews and lists go back to how they started. Anything you changed on this account is replaced.' })
          .then(function (yes) { if (yes) S.resetDemo().then(function (res) { if (res.ok) UI.toast('Demo data is back to the start'); }); });
      });
      U.on(root, 'click', '[data-delete]', function () {
        const u = S.user();
        UI.confirm({ title: 'Delete your account?', danger: true, confirm: 'Delete account', text: 'This removes @' + u.username + ' and every rating, shelf, review and list on it from Clover Library. It cannot be undone.' })
          .then(function (yes) { if (yes) S.deleteAccount().then(function (res) { if (res.ok) UI.toast('Account deleted'); }); });
      });

      const offs = [
        S.on('goal', numbers),
        S.on('book', function () {
          numbers();
          U.$('[data-activity]', root).innerHTML = String(activity());
          const g = U.$('[data-genres]', root);
          g.innerHTML = String(genres());
          UI.fillBars(g, true);
        }),
        S.on('profile', function () {
          const u = S.user();
          U.$('[data-name]', root).textContent = u.name;
          U.$('[data-initials]', root).textContent = U.initials(u.name);
          U.$('[data-handle]', root).textContent = '@' + u.username + ' · Member since ' + U.fmtMonthYear(u.createdAt);
          M.bump(U.$('[data-initials]', root), 1.12);
        })
      ];
      return function () { offs.forEach(function (off) { off(); }); };
    }
  };
})();
