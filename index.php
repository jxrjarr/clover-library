<?php
/*
 * Clover Library: the page, at http://localhost/arolds-library/
 *
 * Before the page goes out, PHP looks up who is signed in and the library's ratings in
 * MySQL (api/lib.php) and puts them in the page as window.FolioBoot, so the app starts
 * with everything it needs. After that the browser talks to the endpoints in api/.
 * The styles are in css/ and the scripts in js/.
 *
 * Needs Apache and MySQL running in the XAMPP Control Panel. The tables are made, and the
 * book list copied into them, the first time the page opens.
 */
declare(strict_types=1);
require __DIR__ . '/api/lib.php';

header('Cache-Control: no-store');

/* Each script and style is linked with its last-changed time, so a browser fetches it again as soon as it changes. */
function asset_url(string $path): string
{
    return $path . '?v=' . (@filemtime(__DIR__ . '/' . $path) ?: 0);
}
header('X-Content-Type-Options: nosniff');

try {
    $boot = boot_data();
} catch (Throwable $e) {
    error_log('Clover Library: ' . $e);
    http_response_code(503);
    $db = $e instanceof mysqli_sql_exception && in_array($e->getCode(), [1044, 1045, 2002, 2006, 2013], true);
    $title = $db ? 'Clover Library cannot reach MySQL' : 'Clover Library could not start';
    $text = $db
        ? 'Open the XAMPP Control Panel, start MySQL (and Apache), then reload this page. If MySQL is running, check the user name and password in api/config.php.'
        : 'Something went wrong on the server. The details are in C:\xampp\php\logs\php_error_log and C:\xampp\apache\logs\error.log.';
    ?>
<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title><?= htmlspecialchars($title) ?></title></head>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#EEF6EA;color:#10301B;font:16px/1.5 system-ui,'Segoe UI',sans-serif">
<main style="max-width:520px;margin:24px;padding:24px 28px;background:#fff;border:3px solid #10301B;border-radius:16px;box-shadow:6px 6px 0 #10301B">
<h1 style="margin:0 0 8px;font-size:22px"><?= htmlspecialchars($title) ?></h1>
<p style="margin:0"><?= htmlspecialchars($text) ?></p>
</main>
</body>
</html>
<?php
    exit;
}
/* JSON_HEX_* keeps a "</script>" inside someone's review from ending the script early. */
$bootJson = json_encode($boot, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT);
?>
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="light">
<meta name="theme-color" content="#B9DEB1">
<meta name="description" content="Clover Library: rate books, fill your shelves, track what you are reading and browse the Top 100.">
<title>Clover Library</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect x='5' y='5' width='54' height='54' rx='14' fill='%23fff' stroke='%2310301B' stroke-width='5'/%3E%3Cg transform='translate(10.2 9.2) scale(1.9)'%3E%3Cpath d='M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z' fill='%23fff' stroke='%2310301B' stroke-width='2.2' stroke-linejoin='round'/%3E%3Cpath d='M11.6 10.5c.3 2.1 1.1 3.7 2.6 5.1' fill='none' stroke='%2310301B' stroke-width='1.5' stroke-linecap='round'/%3E%3Cpath transform='translate(11.6 10.5) rotate(45) scale(.5)' d='M0 0C-1.6-1.4-5.2-3.4-5.2-6.6-5.2-9.2-1.8-10.4 0-7.8 1.8-10.4 5.2-9.2 5.2-6.6 5.2-3.4 1.6-1.4 0 0z' fill='%233DB44E' stroke='%2310301B' stroke-width='2.5' stroke-linejoin='round'/%3E%3Cpath transform='translate(11.6 10.5) rotate(135) scale(.5)' d='M0 0C-1.6-1.4-5.2-3.4-5.2-6.6-5.2-9.2-1.8-10.4 0-7.8 1.8-10.4 5.2-9.2 5.2-6.6 5.2-3.4 1.6-1.4 0 0z' fill='%233DB44E' stroke='%2310301B' stroke-width='2.5' stroke-linejoin='round'/%3E%3Cpath transform='translate(11.6 10.5) rotate(225) scale(.5)' d='M0 0C-1.6-1.4-5.2-3.4-5.2-6.6-5.2-9.2-1.8-10.4 0-7.8 1.8-10.4 5.2-9.2 5.2-6.6 5.2-3.4 1.6-1.4 0 0z' fill='%233DB44E' stroke='%2310301B' stroke-width='2.5' stroke-linejoin='round'/%3E%3Cpath transform='translate(11.6 10.5) rotate(315) scale(.5)' d='M0 0C-1.6-1.4-5.2-3.4-5.2-6.6-5.2-9.2-1.8-10.4 0-7.8 1.8-10.4 5.2-9.2 5.2-6.6 5.2-3.4 1.6-1.4 0 0z' fill='%233DB44E' stroke='%2310301B' stroke-width='2.5' stroke-linejoin='round'/%3E%3C/g%3E%3C/svg%3E">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Anton&family=Playfair+Display:ital,wght@0,500..900;1,400..900&family=Space+Grotesk:wght@400;500;600;700&display=swap">
<link rel="stylesheet" href="<?= asset_url('css/folio.css') ?>">
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<div id="app"></div>
<div id="overlays"></div>
<div id="toasts" aria-live="polite"></div>
<noscript><p style="padding:24px;font:16px system-ui">Clover Library needs JavaScript to run. Please turn it on and reload.</p></noscript>

<script>window.FolioBoot = <?= $bootJson ?>;</script>
<script defer src="<?= asset_url('js/util.js') ?>"></script>
<script defer src="<?= asset_url('js/motion.js') ?>"></script>
<script defer src="<?= asset_url('js/data.books.js') ?>"></script>
<script defer src="<?= asset_url('js/data.credits.js') ?>"></script>
<script defer src="<?= asset_url('js/data.seed.js') ?>"></script>
<script defer src="<?= asset_url('js/catalog.js') ?>"></script>
<script defer src="<?= asset_url('js/store.js') ?>"></script>
<script defer src="<?= asset_url('js/ui.js') ?>"></script>
<script defer src="<?= asset_url('js/shell.js') ?>"></script>
<script defer src="<?= asset_url('js/pages/login.js') ?>"></script>
<script defer src="<?= asset_url('js/pages/home.js') ?>"></script>
<script defer src="<?= asset_url('js/pages/charts.js') ?>"></script>
<script defer src="<?= asset_url('js/pages/book.js') ?>"></script>
<script defer src="<?= asset_url('js/pages/shelves.js') ?>"></script>
<script defer src="<?= asset_url('js/pages/lists.js') ?>"></script>
<script defer src="<?= asset_url('js/pages/profile.js') ?>"></script>
<script defer src="<?= asset_url('js/pages/search.js') ?>"></script>
<script defer src="<?= asset_url('js/router.js') ?>"></script>
<script defer src="<?= asset_url('js/app.js') ?>"></script>
</body>
</html>
