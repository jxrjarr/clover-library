/* Folio — sign in, sign up and password reset, all in one window. */
(function () {
  'use strict';
  const F = window.Folio, U = F.util, M = F.motion, S = F.store, UI = F.ui, Shell = F.shell;
  const html = U.html;
  F.pages = F.pages || {};

  const TICK = U.raw('<svg viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="M5 12l5 5 9-10"></path></svg>');
  const COPY = {
    login: { title: 'Log In', h: 'Welcome back', sub: 'Sign in to pick up where you left off.', submit: 'Log In', other: 'Sign Up', id: 'Username or email', pw: 'Password' },
    signup: { title: 'Sign Up', h: 'Join Clover Library', sub: 'Make an account to rate, shelve and track what you read.', submit: 'Create account', other: 'Log In', id: 'Username', pw: 'Password' },
    forgot: { title: 'Reset password', h: 'Forgot your password?', sub: 'Here is how to get back in.', submit: 'Log In', other: 'Back to log in', id: 'Username or email', pw: 'Password' }
  };

  F.pages.login = {
    title: 'Log in', nav: null,
    render: function () {
      const c = COPY.login, demo = S.demoHint();
      return html`<div class="login">
        <section class="login-hero">
          ${Shell.brand('brand--lg', 28)}
          <div class="login-copy">
            <h1 class="login-h1"><span>${UI.hl('Rate *it.*')}</span> <span>${UI.hl('Shelve *it.*')}</span> <span>${UI.hl('Read *it.*')}</span></h1>
            <p class="login-lede">Track every book you read, rate the ones you love, and see what everyone's reading next.</p>
            <div class="features">
              <span class="feature">${U.clover(5, 20)}Rate every book</span>
              <span class="feature feature--sprout">${U.icon('bookmark', 18, 2.5)}Read · Reading · Want to Read</span>
              <span class="feature feature--moss">${U.icon('chart', 18, 2.5)}Weekly top charts</span>
            </div>
          </div>
          <div class="spines" aria-hidden="true"><span class="spine spine--1"></span><span class="spine spine--2"></span><span class="spine spine--3"></span><span class="spine spine--4"></span></div>
        </section>
        <section class="login-side" id="main">
          <div class="login-box">
            <div class="login-welcome"><h2 data-h>${c.h}</h2><span data-sub>${c.sub}</span></div>
            <form class="window" novalidate>
              <div class="window-bar"><span data-title>${c.title}</span><span class="window-dots" aria-hidden="true"><span></span><span></span><span></span></span></div>
              <div class="window-body">
                <div class="collapse" data-only="signup" inert><div><label class="field">Your name<input class="input" name="name" autocomplete="name" maxlength="60" disabled></label></div></div>
                <div class="collapse is-open is-settled" data-only="login signup"><div><label class="field"><span data-id-label>${c.id}</span><input class="input" name="identifier" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="120"></label></div></div>
                <div class="collapse" data-only="signup" inert><div><label class="field">Email<input class="input" type="email" name="email" autocomplete="email" autocapitalize="none" spellcheck="false" maxlength="120" disabled></label></div></div>
                <div class="collapse is-open is-settled" data-only="login signup"><div><label class="field"><span data-pw-label>${c.pw}</span><input class="input" type="password" name="password" autocomplete="current-password" maxlength="200"></label></div></div>
                <div class="collapse is-open is-settled" data-only="login signup"><div><div class="login-row"><label class="check"><input class="sr-only" type="checkbox" name="remember" checked><span class="check-box">${TICK}</span>Remember me</label><button type="button" class="linkish" data-forgot>Forgot password?</button></div></div></div>
                <div class="collapse" data-only="forgot" inert><div><p class="login-note">${F.local
                  ? U.raw('This online copy keeps accounts in your own browser, so there is no reset email. Make a new account, or use the demo account below. Everything you saved stays on this device only.')
                  : U.raw('Accounts are kept in this library’s MySQL database, and there is no reset email yet. Ask whoever runs Clover Library to set a new password for you: they can do it with <b>tools/reset_password.php</b>, as the README explains.')}</p></div></div>
                <div class="form-error" role="alert" hidden></div>
                <div class="login-actions"><button class="btn btn--primary btn--xl" type="submit"><span class="btn-label" data-submit>${c.submit}</span>${U.spinner()}</button><button class="btn btn--xl" type="button" data-other><span data-bind>${c.other}</span></button></div>
              </div>
            </form>
            <p class="login-demo">Want a look around first? <button type="button" class="linkish" data-demo>Use the demo account</button> (${demo.username})</p>
            <a class="login-guest" href="#/charts">Just looking? See the Top Charts</a>
          </div>
        </section>
      </div>`;
    },
    mount: function (root) {
      const form = U.$('form', root), err = U.$('.form-error', form), submit = U.$('[type="submit"]', form);
      const field = function (name) { return form.elements[name]; };
      let mode = 'login', busy = false;

      /* The page arrives in pieces: headline first, then the shelf of books, then the window. */
      M.enter(U.$$('.login-hero .brand, .login-h1 > span, .login-lede, .feature', root), { stagger: 70, y: 22, preset: 'bouncy' });
      M.enter(U.$$('.spine', root), { delay: 260, stagger: 80, y: 250, fade: 60, preset: 'bouncy' });
      M.enter(U.$$('.login-welcome, .window, .login-demo, .login-guest', root), { delay: 140, stagger: 80, y: 26 });

      function setMode(next, focus) {
        if (next === mode || busy) return;
        mode = next;
        const c = COPY[mode];
        U.$$('[data-only]', form).forEach(function (el) {
          const open = el.dataset.only.split(' ').indexOf(mode) >= 0;
          UI.collapse(el, open);
          U.$$('input', el).forEach(function (i) { if (i.name !== 'remember') i.disabled = !open; });
        });
        M.rollText(U.$('[data-title]', form), c.title);
        M.rollText(U.$('[data-h]', root), c.h);
        M.rollText(U.$('[data-sub]', root), c.sub);
        M.rollText(U.$('[data-id-label]', form), c.id);
        M.rollText(U.$('[data-pw-label]', form), c.pw);
        M.rollText(U.$('[data-submit]', form), c.submit);
        M.rollText(U.$('[data-other] [data-bind]', form), c.other);
        field('password').autocomplete = mode === 'login' ? 'current-password' : 'new-password';
        field('password').value = '';
        /* "Forgot password?" only makes sense while signing in. */
        U.$('[data-forgot]', form).hidden = mode !== 'login';
        submit.hidden = mode === 'forgot';
        document.title = (mode === 'signup' ? 'Sign up' : mode === 'forgot' ? 'Reset password' : 'Log in') + ' · Clover Library';
        UI.formError(form, null);
        if (focus !== false) {
          const first = mode === 'signup' ? field('name') : field('identifier');
          setTimeout(function () { if (first.isConnected) first.focus({ preventScroll: true }); }, 60);
        }
      }
      function fail(res) {
        busy = false;
        submit.classList.remove('is-loading');
        UI.formError(form, res);
        if (!res.field) M.shake(form);
      }
      function run() {
        const id = field('identifier').value.trim(), pw = field('password').value, remember = field('remember').checked, was = mode;
        const asked = was === 'signup'
          ? S.signup({ name: field('name').value, username: id, email: field('email').value, password: pw }, remember)
          : S.login(id, pw, remember);
        asked.then(function (res) {
          if (!res.ok) {
            if (res.field === 'username') res.field = 'identifier';
            fail(res);
            return;
          }
          /* Signed in: the app takes it from here. */
          const u = S.user(), text = was === 'signup' ? 'Welcome to Clover Library, ' + U.firstName(u.name) : 'Welcome back, ' + U.firstName(u.name);
          setTimeout(function () { UI.toast(text); }, 520);
        });
      }

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (busy || mode === 'forgot') return;
        if (!field('identifier').value.trim()) { fail({ field: 'identifier', error: mode === 'signup' ? 'Choose a username.' : 'Enter your username or email.' }); return; }
        if (!field('password').value) { fail({ field: 'password', error: mode === 'login' ? 'Enter your password.' : 'Choose a password.' }); return; }
        UI.formError(form, null);
        busy = true;
        submit.classList.add('is-loading');
        run();
      });
      form.addEventListener('input', function (e) {
        if (e.target.classList) e.target.classList.remove('is-invalid');
        err.hidden = true;
      });
      U.$('[data-other]', form).addEventListener('click', function () { setMode(mode === 'login' ? 'signup' : 'login'); });
      U.$('[data-forgot]', form).addEventListener('click', function () { setMode('forgot'); });
      U.$('[data-demo]', root).addEventListener('click', function () {
        const demo = S.demoHint();
        setMode('login', false);
        field('identifier').value = demo.username;
        field('password').value = demo.password;
        UI.formError(form, null);
        M.bump(field('identifier'), 1.03);
        M.bump(field('password'), 1.03);
        submit.focus({ preventScroll: true });
      });
      return null;
    }
  };
})();
