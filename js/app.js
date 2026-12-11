/* Folio — start-up: apply the member's preferences, follow sign-ins and sign-outs, open the first page. */
(function () {
  'use strict';
  const F = window.Folio, M = F.motion, S = F.store, UI = F.ui, R = F.router;

  /* Reduce Motion: the member's own switch wins; otherwise the system setting decides. */
  function prefs() { M.setReduced(S.pref('reduceMotion') === true ? true : null); }
  prefs();
  S.on('prefs', prefs);

  S.on('auth', function (d) {
    prefs();
    if (d.refresh) { R.refresh(); return; }
    if (d.user) R.go(R.next(), { replace: true });
    else R.go('#/login');
  });

  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  R.start();

  /* A change the server could not save, or a session that ended: say so. */
  S.on('error', function (d) { UI.toast(d.message || 'That change could not be saved.', { duration: 8000 }); });
})();
