<?php
/*
 * Clover Library: accounts.
 *   GET                           the signed-in member's data (or null) and the library's numbers
 *   POST {action: "login"}        identifier, password, remember, tz
 *   POST {action: "signup"}       name, username, email, password, remember
 *   POST {action: "logout"}
 *   POST {action: "profile"}      name, username, email
 *   POST {action: "password"}     current, next
 *   POST {action: "goal"}         goal
 *   POST {action: "pref"}         key, value
 *   POST {action: "resetDemo"}    tz (the demo account only)
 *   POST {action: "delete"}
 */
declare(strict_types=1);
require __DIR__ . '/lib.php';
require_once __DIR__ . '/schema.php';

$in = api_start();
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $uid = current_user_id();
    reply(['ok' => true, 'user' => $uid ? user_state($uid) : null, 'stats' => (object) book_stats()]);
}

function find_user(string $identifier): ?array
{
    $id = trim($identifier);
    if ($id === '') return null;
    return row('SELECT id, username, email, password, is_demo FROM users WHERE username = ? OR email = ? LIMIT 1', [$id, $id]);
}

function tz_in(array $in): int
{
    $tz = $in['tz'] ?? 0;
    return is_int($tz) ? max(-840, min(840, $tz)) : 0;
}

/* The same rules the sign-up form shows. Returns [field, message] for the first problem, or null. */
function profile_problem(array $f, ?int $ignoreId): ?array
{
    $name = trim($f['name']);
    $username = trim($f['username']);
    $email = trim($f['email']);
    if (mb_strlen($name) < 2) return ['name', 'Tell us your name (at least 2 characters).'];
    if (mb_strlen($name) > 60) return ['name', 'Keep your name to 60 characters.'];
    if (!preg_match('/^[a-z0-9._]{3,20}$/i', $username)) return ['username', 'Usernames are 3 to 20 letters, numbers, dots or underscores.'];
    if (!preg_match('/^[^\s@]+@[^\s@]+\.[^\s@]+$/', $email) || strlen($email) > 120) return ['email', 'That email address does not look right.'];
    $ignore = $ignoreId ?? 0;
    if (row('SELECT id FROM users WHERE username = ? AND id <> ?', [$username, $ignore])) return ['username', 'That username is taken. Try another.'];
    if (row('SELECT id FROM users WHERE email = ? AND id <> ?', [$email, $ignore])) return ['email', 'An account already uses that email. Log in instead.'];
    /* The demo member's name and address stay reserved, so the demo can always be brought back. */
    $isDemo = $ignoreId && row('SELECT id FROM users WHERE id = ? AND is_demo = 1', [$ignoreId]);
    if (!$isDemo && strtolower($username) === DEMO_USERNAME) return ['username', 'That username is taken. Try another.'];
    if (!$isDemo && strtolower($email) === DEMO_EMAIL) return ['email', 'An account already uses that email. Log in instead.'];
    return null;
}

function signed_in(int $uid): never
{
    reply(['ok' => true, 'user' => user_state($uid), 'stats' => (object) book_stats()]);
}

$action = str_in($in, 'action', 20);

if ($action === 'login') {
    $identifier = trim(str_in($in, 'identifier', 120));
    $password = str_in($in, 'password', 200);
    $user = find_user($identifier);
    /* The demo shortcut always works: the demo member is made the first time it is used (or again
       after it was deleted), and its published password always opens it. It is public by design. */
    $demoLogin = $password === DEMO_PASSWORD && in_array(strtolower($identifier), [DEMO_USERNAME, DEMO_EMAIL], true);
    if (!$user && $demoLogin && !row('SELECT id FROM users WHERE is_demo = 1')) {
        folio_create_demo(tz_in($in));
        $user = find_user($identifier);
    }
    if ($user && $user['is_demo'] && $password === DEMO_PASSWORD && !password_verify($password, $user['password'])) {
        q('UPDATE users SET password = ? WHERE id = ?', [password_hash(DEMO_PASSWORD, PASSWORD_DEFAULT), $user['id']]);
        $user['password'] = password_hash(DEMO_PASSWORD, PASSWORD_DEFAULT);
    }
    if (!$user || !password_verify($password, $user['password'])) fail('That username and password do not match. Try again.');
    start_session((int) $user['id'], !empty($in['remember']));
    signed_in((int) $user['id']);
}

if ($action === 'signup') {
    $f = ['name' => str_in($in, 'name', 100), 'username' => str_in($in, 'username', 100), 'email' => str_in($in, 'email', 200)];
    $bad = profile_problem($f, null);
    if ($bad) fail($bad[1], $bad[0]);
    $password = str_in($in, 'password', 200);
    if (mb_strlen($password) < 6) fail('Use a password of at least 6 characters.', 'password');
    try {
        q('INSERT INTO users (username, email, password, name, prefs) VALUES (?, ?, ?, ?, ?)',
            [trim($f['username']), trim($f['email']), password_hash($password, PASSWORD_DEFAULT), trim($f['name']), '{"reduceMotion":null}']);
    } catch (mysqli_sql_exception $e) {
        if ($e->getCode() === 1062) fail('That username or email was just taken. Try another.', 'username');
        throw $e;
    }
    $uid = (int) db()->insert_id;
    notify($uid, 'Welcome to Clover Library! Rate a few books on Top Charts to get started.', '#/charts');
    start_session($uid, !empty($in['remember']));
    signed_in($uid);
}

if ($action === 'logout') {
    end_session();
    reply(['ok' => true]);
}

$uid = require_user();

if ($action === 'profile') {
    $f = ['name' => str_in($in, 'name', 100), 'username' => str_in($in, 'username', 100), 'email' => str_in($in, 'email', 200)];
    $bad = profile_problem($f, $uid);
    if ($bad) fail($bad[1], $bad[0]);
    q('UPDATE users SET name = ?, username = ?, email = ? WHERE id = ?', [trim($f['name']), trim($f['username']), trim($f['email']), $uid]);
    reply(['ok' => true, 'user' => ['name' => trim($f['name']), 'username' => trim($f['username']), 'email' => trim($f['email'])]]);
}

if ($action === 'password') {
    $u = row('SELECT password FROM users WHERE id = ?', [$uid]);
    if (!$u || !password_verify(str_in($in, 'current', 200), $u['password'])) fail('Your current password is not right.', 'current');
    $next = str_in($in, 'next', 200);
    if (mb_strlen($next) < 6) fail('Use a password of at least 6 characters.', 'next');
    q('UPDATE users SET password = ? WHERE id = ?', [password_hash($next, PASSWORD_DEFAULT), $uid]);
    /* Anywhere else this account was signed in now has to log in with the new password. */
    $token = $_COOKIE[FOLIO_COOKIE] ?? '';
    q('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?', [$uid, hash('sha256', is_string($token) ? $token : '')]);
    reply(['ok' => true]);
}

if ($action === 'goal') {
    $goal = $in['goal'] ?? null;
    if (!is_int($goal) || $goal < 1 || $goal > 200) fail('Pick a goal between 1 and 200 books.');
    q('UPDATE users SET goal = ? WHERE id = ?', [$goal, $uid]);
    reply(['ok' => true]);
}

if ($action === 'pref') {
    $u = row('SELECT prefs FROM users WHERE id = ?', [$uid]);
    $prefs = json_decode((string) ($u['prefs'] ?? ''), true);
    if (!is_array($prefs)) $prefs = [];
    $key = str_in($in, 'key', 40);
    if ($key !== 'reduceMotion') fail('Unknown setting.');
    $prefs[$key] = ($in['value'] ?? null) === true ? true : null;
    q('UPDATE users SET prefs = ? WHERE id = ?', [json_encode($prefs), $uid]);
    reply(['ok' => true]);
}

if ($action === 'resetDemo') {
    if (!row('SELECT id FROM users WHERE id = ? AND is_demo = 1', [$uid])) fail('Only the demo account can be reset.');
    q('UPDATE users SET username = ?, email = ?, name = ?, password = ?, prefs = ? WHERE id = ?',
        [DEMO_USERNAME, DEMO_EMAIL, DEMO_NAME, password_hash(DEMO_PASSWORD, PASSWORD_DEFAULT), '{"reduceMotion":null}', $uid]);
    folio_fill_demo($uid, tz_in($in));
    signed_in($uid);
}

if ($action === 'delete') {
    q('DELETE FROM users WHERE id = ?', [$uid]);
    end_session();
    reply(['ok' => true, 'stats' => (object) book_stats()]);
}

fail('Unknown action.', null, 400);
