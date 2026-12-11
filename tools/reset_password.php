<?php
/*
 * Sets a new password for a member who forgot theirs. Run it from the XAMPP folder:
 *
 *     php\php.exe htdocs\arolds-library\tools\reset_password.php juan.reads
 *
 * It asks for the new password (or takes it as a second argument), and signs the
 * account out everywhere so the old password stops working at once.
 * It only runs from the command line, never from a web page.
 */
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
require __DIR__ . '/../api/lib.php';

$who = $argv[1] ?? '';
if ($who === '') {
    fwrite(STDERR, "Usage: php tools/reset_password.php <username or email> [new password]\n");
    exit(1);
}
$user = row('SELECT id, username FROM users WHERE username = ? OR email = ? LIMIT 1', [$who, $who]);
if (!$user) {
    fwrite(STDERR, "No account uses \"$who\".\n");
    exit(1);
}
$password = $argv[2] ?? '';
if ($password === '') {
    echo 'New password for @' . $user['username'] . ' (at least 6 characters): ';
    $password = rtrim((string) fgets(STDIN), "\r\n");
}
if (mb_strlen($password) < 6) {
    fwrite(STDERR, "Use a password of at least 6 characters.\n");
    exit(1);
}
q('UPDATE users SET password = ? WHERE id = ?', [password_hash($password, PASSWORD_DEFAULT), (int) $user['id']]);
q('DELETE FROM sessions WHERE user_id = ?', [(int) $user['id']]);
echo 'Done. @' . $user['username'] . " can log in with the new password.\n";
