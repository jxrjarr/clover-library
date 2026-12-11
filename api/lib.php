<?php
/*
 * Clover Library: code every endpoint shares.
 * The MySQL connection (the tables are created or updated on first use), sign-in
 * sessions, JSON replies, and the two things the page needs at start: the signed-in
 * member's data and the library-wide rating numbers for every book.
 */
declare(strict_types=1);
// Only for including: asked for directly (where .htaccess does not apply, as with php -S), it is not found.
if (PHP_SAPI !== 'cli' && realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

const FOLIO_SCHEMA = 3;               /* raise this when api/schema.php changes */
const FOLIO_COOKIE = 'folio_session';
const FOLIO_REMEMBER_DAYS = 30;       /* "Remember me" keeps you signed in this long */
const FOLIO_SESSION_DAYS = 7;         /* without it, the browser forgets on close; the server after this */

define('FOLIO_ROOT', dirname(__DIR__));

/* ---------- Database ---------- */

function folio_config(): array
{
    static $c = null;
    if ($c === null) {
        $c = require __DIR__ . '/config.php';
        $env = ['host' => 'FOLIO_DB_HOST', 'port' => 'FOLIO_DB_PORT', 'user' => 'FOLIO_DB_USER', 'pass' => 'FOLIO_DB_PASS', 'name' => 'FOLIO_DB_NAME'];
        foreach ($env as $key => $var) {
            $v = getenv($var);
            if ($v !== false && $v !== '') $c[$key] = $v;
        }
    }
    return $c;
}

function db(): mysqli
{
    static $db = null;
    if ($db) return $db;
    mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);
    $c = folio_config();
    if (!preg_match('/^[A-Za-z0-9_]{1,64}$/', (string) $c['name'])) {
        throw new RuntimeException('The database name in api/config.php may only use letters, numbers and underscores.');
    }
    $conn = new mysqli((string) $c['host'], (string) $c['user'], (string) $c['pass'], '', (int) $c['port']);
    $conn->set_charset('utf8mb4');
    /* Every date is stored and compared in UTC; the browser shows it in local time. */
    $conn->query("SET time_zone = '+00:00'");
    $conn->query('CREATE DATABASE IF NOT EXISTS `' . $c['name'] . '` CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci');
    $conn->select_db((string) $c['name']);
    $db = $conn;
    ensure_schema($db);
    return $db;
}

/* Creates or updates the tables, and copies the book list into MySQL, whenever
   api/schema.php or js/data.books.js has changed since the last time. */
function ensure_schema(mysqli $db): void
{
    $want = FOLIO_SCHEMA . ':' . sha1_file(FOLIO_ROOT . '/js/data.books.js');
    if (meta_version($db) === $want) return;
    $db->query("SELECT GET_LOCK('folio_schema', 20)");
    try {
        if (meta_version($db) === $want) return;
        require_once __DIR__ . '/schema.php';
        folio_migrate($db);
        folio_sync_books($db);
        q("REPLACE INTO folio_meta (k, v) VALUES ('version', ?)", [$want]);
    } finally {
        $db->query("SELECT RELEASE_LOCK('folio_schema')");
    }
}

function meta_version(mysqli $db): ?string
{
    try {
        $r = $db->query("SELECT v FROM folio_meta WHERE k = 'version'")->fetch_row();
        return $r ? (string) $r[0] : null;
    } catch (mysqli_sql_exception $e) {
        return null; /* no table yet */
    }
}

/* Runs a prepared statement. Integers are sent as integers, everything else as text. */
function q(string $sql, array $params = []): mysqli_stmt
{
    $st = db()->prepare($sql);
    if ($params) {
        $types = '';
        foreach ($params as $p) $types .= is_int($p) || is_bool($p) ? 'i' : (is_float($p) ? 'd' : 's');
        $st->bind_param($types, ...array_map(fn($p) => is_bool($p) ? (int) $p : $p, $params));
    }
    $st->execute();
    return $st;
}

function rows(string $sql, array $params = []): array
{
    $res = q($sql, $params)->get_result();
    return $res ? $res->fetch_all(MYSQLI_ASSOC) : [];
}

function row(string $sql, array $params = []): ?array
{
    $r = rows($sql, $params);
    return $r ? $r[0] : null;
}

/* Milliseconds since 1970 (what the browser uses) for a DATETIME column, and back. */
function ms_sql(string $col): string
{
    return "CAST(ROUND(UNIX_TIMESTAMP($col) * 1000) AS SIGNED)";
}
const FROM_MS = 'FROM_UNIXTIME(? / 1000)';

function int_or_null($v): ?int
{
    return $v === null ? null : (int) $v;
}

/* ---------- Replies ---------- */

function reply(array $data, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/* A problem the member can fix (a taken username, a short password): shown under the form. */
function fail(string $error, ?string $field = null, int $status = 200): never
{
    $out = ['ok' => false, 'error' => $error];
    if ($field) $out['field'] = $field;
    reply($out, $status);
}

/* What a person sees when the server itself has a problem. The details go to PHP's error log. */
function trouble_message(Throwable $e): string
{
    if ($e instanceof mysqli_sql_exception && in_array($e->getCode(), [1044, 1045, 2002, 2006, 2013], true)) {
        return 'Clover Library cannot reach MySQL. Start MySQL in the XAMPP Control Panel, then try again.';
    }
    return 'Something went wrong on the server, so that was not saved. Details are in C:\\xampp\\php\\logs\\php_error_log.';
}

/* Starts an API request: JSON errors, and writes only from this site's own pages. */
function api_start(): array
{
    header('X-Content-Type-Options: nosniff');
    set_exception_handler(function (Throwable $e) {
        error_log('Clover Library: ' . $e);
        reply(['ok' => false, 'error' => trouble_message($e)], 500);
    });
    if ($_SERVER['REQUEST_METHOD'] === 'GET') return $_GET;
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Use GET or POST.', null, 405);
    /* A page on another site cannot add this header without the browser asking first, and
       this server never says yes. That keeps other sites from making changes as you. */
    if (($_SERVER['HTTP_X_FOLIO'] ?? '') !== '1') fail('Missing the X-Folio header.', null, 400);
    $data = json_decode((string) file_get_contents('php://input'), true);
    return is_array($data) ? $data : [];
}

function str_in(array $in, string $key, int $max = 1000): string
{
    $v = $in[$key] ?? '';
    if (!is_string($v) && !is_int($v)) return '';
    $v = (string) $v;
    return mb_substr($v, 0, $max);
}

/* ---------- Sessions ---------- */

function cookie_path(): string
{
    $dir = str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/'));
    if (substr($dir, -4) === '/api') $dir = substr($dir, 0, -4);
    return rtrim($dir, '/') . '/';
}

function is_https(): bool
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['SERVER_PORT'] ?? '') === '443');
}

function set_session_cookie(string $value, int $expires): void
{
    setcookie(FOLIO_COOKIE, $value, [
        'expires' => $expires, 'path' => cookie_path(), 'httponly' => true, 'samesite' => 'Lax', 'secure' => is_https(),
    ]);
}

/* The signed-in member's id, or null. */
function current_user_id(?int $set = null, bool $clear = false): ?int
{
    static $uid = false;
    if ($set !== null || $clear) { $uid = $set; return $uid; }
    if ($uid !== false) return $uid;
    $uid = null;
    $token = $_COOKIE[FOLIO_COOKIE] ?? '';
    if (is_string($token) && preg_match('/^[a-f0-9]{64}$/', $token)) {
        $r = row('SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > UTC_TIMESTAMP()', [hash('sha256', $token)]);
        if ($r) $uid = (int) $r['user_id'];
    }
    return $uid;
}

function start_session(int $uid, bool $remember): void
{
    $token = bin2hex(random_bytes(32));
    $days = $remember ? FOLIO_REMEMBER_DAYS : FOLIO_SESSION_DAYS;
    q('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, UTC_TIMESTAMP() + INTERVAL ? DAY)', [hash('sha256', $token), $uid, $days]);
    q('DELETE FROM sessions WHERE expires_at < UTC_TIMESTAMP()');
    set_session_cookie($token, $remember ? time() + $days * 86400 : 0);
    current_user_id($uid);
}

function end_session(): void
{
    $token = $_COOKIE[FOLIO_COOKIE] ?? '';
    if (is_string($token) && preg_match('/^[a-f0-9]{64}$/', $token)) {
        q('DELETE FROM sessions WHERE token_hash = ?', [hash('sha256', $token)]);
    }
    set_session_cookie('', time() - 3600);
    current_user_id(null, true);
}

function require_user(): int
{
    $uid = current_user_id();
    if (!$uid) reply(['ok' => false, 'auth' => false, 'error' => 'You were logged out. Log in again to keep going.'], 401);
    return $uid;
}

/* ---------- What the page needs ---------- */

/* "Juan Dela Cruz" becomes "Juan D." on other people's screens. */
function short_name(string $name): string
{
    $parts = preg_split('/\s+/u', trim($name)) ?: [];
    if (count($parts) < 2) return $parts[0] ?? 'A reader';
    return $parts[0] . ' ' . mb_strtoupper(mb_substr($parts[1], 0, 1)) . '.';
}

/* Everything one member has saved, shaped the way js/store.js keeps it. */
function user_state(int $uid): ?array
{
    $u = row('SELECT id, username, email, name, goal, prefs, is_demo, ' . ms_sql('created_at') . ' AS created FROM users WHERE id = ?', [$uid]);
    if (!$u) return null;

    $books = [];
    $entries = rows(
        'SELECT b.api_id AS slug, s.status, s.progress, ' . ms_sql('s.added_at') . ' AS added, ' . ms_sql('s.started_at') . ' AS started, '
        . ms_sql('s.finished_at') . ' AS finished, ' . ms_sql('s.stopped_at') . ' AS stopped, r.rating, ' . ms_sql('r.rated_at') . ' AS rated, '
        . 'r.review, ' . ms_sql('r.reviewed_at') . ' AS reviewed '
        . 'FROM books b LEFT JOIN shelves s ON s.book_id = b.id AND s.user_id = ? LEFT JOIN reviews r ON r.book_id = b.id AND r.user_id = ? '
        . 'WHERE s.id IS NOT NULL OR r.id IS NOT NULL',
        [$uid, $uid]
    );
    foreach ($entries as $e) {
        $books[$e['slug']] = [
            'status' => $e['status'] ?: null,
            'rating' => (int) ($e['rating'] ?? 0),
            'ratedAt' => int_or_null($e['rated']),
            'page' => (int) ($e['progress'] ?? 0),
            'addedAt' => int_or_null($e['added']),
            'startedAt' => int_or_null($e['started']),
            'finishedAt' => int_or_null($e['finished']),
            'stoppedAt' => int_or_null($e['stopped']),
            'review' => $e['review'] !== null ? ['text' => $e['review'], 'at' => int_or_null($e['reviewed'])] : null,
        ];
    }

    $days = [];
    foreach (rows('SELECT day FROM reading_days WHERE user_id = ?', [$uid]) as $d) $days[$d['day']] = 1;

    $helpful = [];
    foreach (rows('SELECT review_id FROM review_helpful WHERE user_id = ?', [$uid]) as $h) $helpful[(string) $h['review_id']] = 1;

    $lists = [];
    $byId = [];
    foreach (rows('SELECT id, uid, name, description, ' . ms_sql('created_at') . ' AS created FROM lists WHERE user_id = ? ORDER BY created_at DESC, id DESC', [$uid]) as $l) {
        $byId[$l['id']] = count($lists);
        $lists[] = ['id' => $l['uid'], 'name' => $l['name'], 'desc' => $l['description'], 'createdAt' => (int) $l['created'], 'books' => []];
    }
    foreach (rows('SELECT lb.list_id, b.api_id AS slug FROM list_books lb JOIN lists l ON l.id = lb.list_id JOIN books b ON b.id = lb.book_id WHERE l.user_id = ? ORDER BY lb.list_id, lb.position', [$uid]) as $lb) {
        $lists[$byId[$lb['list_id']]]['books'][] = $lb['slug'];
    }

    $notes = [];
    foreach (rows('SELECT id, text, href, ' . ms_sql('created_at') . ' AS at, is_read FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 50', [$uid]) as $n) {
        $notes[] = ['id' => 'n' . $n['id'], 'text' => $n['text'], 'href' => $n['href'], 'at' => (int) $n['at'], 'read' => (bool) $n['is_read']];
    }

    $prefs = json_decode((string) $u['prefs'], true);
    return [
        'id' => 'u' . $u['id'], 'username' => $u['username'], 'email' => $u['email'], 'name' => $u['name'],
        'createdAt' => (int) $u['created'], 'demo' => (bool) $u['is_demo'], 'goal' => (int) $u['goal'],
        'prefs' => is_array($prefs) ? $prefs : ['reduceMotion' => null],
        'books' => (object) $books, 'days' => (object) $days, 'helpful' => (object) $helpful, 'lists' => $lists, 'notes' => $notes,
    ];
}

/*
 * The library's numbers for each book, keyed by book id ("pride-and-prejudice"):
 *   n, sum   how many members rated it and the total of their stars (average = sum / n)
 *   d        how many gave 5, 4, 3, 2 and 1 stars
 *   wn, wsum the same two numbers counting only ratings at least a week old (for "▲ 2 this week")
 *   rv       how many reviews it has
 *   read, reading  how many members have it on those shelves
 */
function book_stats(?int $bookId = null): array
{
    $where = $bookId ? 'WHERE b.id = ?' : '';
    $params = $bookId ? [$bookId] : [];
    $out = [];
    $ratings = rows(
        'SELECT b.api_id AS slug, COUNT(r.id) AS n, COALESCE(SUM(r.rating), 0) AS sum, '
        . 'COALESCE(SUM(r.rating = 5), 0) AS d5, COALESCE(SUM(r.rating = 4), 0) AS d4, COALESCE(SUM(r.rating = 3), 0) AS d3, '
        . 'COALESCE(SUM(r.rating = 2), 0) AS d2, COALESCE(SUM(r.rating = 1), 0) AS d1, '
        . 'COALESCE(SUM(r.rated_at <= UTC_TIMESTAMP() - INTERVAL 7 DAY), 0) AS wn, '
        . 'COALESCE(SUM(IF(r.rated_at <= UTC_TIMESTAMP() - INTERVAL 7 DAY, r.rating, 0)), 0) AS wsum, '
        . '(SELECT COUNT(*) FROM reviews v WHERE v.book_id = b.id AND v.review IS NOT NULL) AS rv, '
        . "(SELECT COUNT(*) FROM shelves s WHERE s.book_id = b.id AND s.status = 'read') AS rd, "
        . "(SELECT COUNT(*) FROM shelves s WHERE s.book_id = b.id AND s.status = 'reading') AS rg "
        . "FROM books b LEFT JOIN reviews r ON r.book_id = b.id AND r.rating > 0 $where GROUP BY b.id",
        $params
    );
    foreach ($ratings as $r) {
        $out[$r['slug']] = [
            'n' => (int) $r['n'], 'sum' => (int) $r['sum'],
            'd' => [(int) $r['d5'], (int) $r['d4'], (int) $r['d3'], (int) $r['d2'], (int) $r['d1']],
            'wn' => (int) $r['wn'], 'wsum' => (int) $r['wsum'], 'rv' => (int) $r['rv'],
            'read' => (int) $r['rd'], 'reading' => (int) $r['rg'],
        ];
    }
    return $out;
}

/* The demo account's current username, for the "Use the demo account" shortcut. */
function demo_username(): string
{
    require_once __DIR__ . '/schema.php';
    $r = row('SELECT username FROM users WHERE is_demo = 1 ORDER BY id LIMIT 1');
    return $r ? $r['username'] : DEMO_USERNAME;
}

/* Everything the page needs to start, in one object. index.php puts it in the page. */
function boot_data(): array
{
    $uid = current_user_id();
    $user = $uid ? user_state($uid) : null;
    return ['user' => $user, 'stats' => (object) book_stats(), 'demoUsername' => demo_username()];
}

function book_id(string $slug): ?array
{
    return row('SELECT id, api_id AS slug, title, pages FROM books WHERE api_id = ?', [$slug]);
}

function notify(int $uid, string $text, string $href): void
{
    q('INSERT INTO notifications (user_id, text, href) VALUES (?, ?, ?)', [$uid, mb_substr($text, 0, 255), mb_substr($href, 0, 120)]);
}
