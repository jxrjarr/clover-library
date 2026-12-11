/* Folio — the demo account's sign-in, for the "Use the demo account" shortcut on the login page.
   The demo member's shelves, ratings, reviews and lists are made on the server (or by js/local.js online) the first time
   it signs in (folio_fill_demo in api/schema.php), and "Reset" on its profile puts them back. */
(function () {
  'use strict';
  const F = window.Folio = window.Folio || {};
  F.data = F.data || {};

  F.data.demo = { username: 'juan.reads', password: 'password' };
})();
