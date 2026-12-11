<?php
/*
 * Clover Library: notifications.
 *   POST {action: "read"}      id ("n12"): mark one as read
 *   POST {action: "readAll"}   mark them all as read
 */
declare(strict_types=1);
require __DIR__ . '/lib.php';

$in = api_start();
$uid = require_user();
$action = str_in($in, 'action', 20);

if ($action === 'read') {
    $id = (int) ltrim(str_in($in, 'id', 20), 'n');
    q('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?', [$id, $uid]);
    reply(['ok' => true]);
}
if ($action === 'readAll') {
    q('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [$uid]);
    reply(['ok' => true]);
}
fail('Unknown action.', null, 400);
