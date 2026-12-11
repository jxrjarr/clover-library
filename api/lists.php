<?php
/*
 * Clover Library: your lists.
 *   POST {action: "save"}     list: {id, name, desc, createdAt, books: [book ids, in order]}
 *                             creates the list or replaces what it holds
 *   POST {action: "delete"}   id
 * List ids ("l_ab12cd34") are made by the page, so a new list can be used before the server answers.
 */
declare(strict_types=1);
require __DIR__ . '/lib.php';

$in = api_start();
$uid = require_user();
$action = str_in($in, 'action', 20);

if ($action === 'delete') {
    q('DELETE FROM lists WHERE user_id = ? AND uid = ?', [$uid, str_in($in, 'id', 40)]);
    reply(['ok' => true]);
}
if ($action !== 'save') fail('Unknown action.', null, 400);

$l = is_array($in['list'] ?? null) ? $in['list'] : [];
$listUid = is_string($l['id'] ?? null) ? $l['id'] : '';
if (!preg_match('/^l_[A-Za-z0-9_]{1,36}$/', $listUid)) fail('That list has an id this server cannot use.');
$name = trim(is_string($l['name'] ?? null) ? $l['name'] : '');
if ($name === '') fail('Give the list a name.', 'name');
$name = mb_substr($name, 0, 60);
$desc = mb_substr(trim(is_string($l['desc'] ?? null) ? $l['desc'] : ''), 0, 200);
$created = is_int($l['createdAt'] ?? null) && $l['createdAt'] > 946684800000 ? $l['createdAt'] : (int) floor(microtime(true) * 1000);
$slugs = array_values(array_unique(array_filter(is_array($l['books'] ?? null) ? $l['books'] : [], 'is_string')));

$db = db();
$db->begin_transaction();
try {
    q('INSERT INTO lists (user_id, uid, name, description, created_at) VALUES (?, ?, ?, ?, ' . FROM_MS . ')
        ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description), created_at = VALUES(created_at)',
        [$uid, $listUid, $name, $desc, $created]);
    $listId = (int) row('SELECT id FROM lists WHERE user_id = ? AND uid = ?', [$uid, $listUid])['id'];
    q('DELETE FROM list_books WHERE list_id = ?', [$listId]);
    $pos = 0;
    foreach (array_slice($slugs, 0, 500) as $slug) {
        $b = book_id($slug);
        if ($b) q('INSERT INTO list_books (list_id, book_id, position) VALUES (?, ?, ?)', [$listId, (int) $b['id'], $pos++]);
    }
    $db->commit();
} catch (Throwable $e) {
    $db->rollback();
    throw $e;
}
reply(['ok' => true]);
