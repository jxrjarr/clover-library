<?php
/*
 * Clover Library: other members' reviews.
 *   GET ?book=pride-and-prejudice   that book's reviews, most helpful first (your own is left out:
 *                                   the page already has it)
 *   POST {action: "helpful"}        review, on: mark or unmark a review as helpful
 * "helpful" counts leave out your own vote; the page adds it back when you have voted.
 */
declare(strict_types=1);
require __DIR__ . '/lib.php';

$in = api_start();

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $book = book_id(str_in($in, 'book', 100));
    if (!$book) fail('That book is not in the library.', null, 404);
    $me = current_user_id() ?? 0;
    $list = rows(
        'SELECT r.id, r.rating, r.review, ' . ms_sql('COALESCE(r.reviewed_at, r.created_at)') . ' AS at, u.name, '
        . '(SELECT COUNT(*) FROM review_helpful h WHERE h.review_id = r.id AND h.user_id <> ?) AS helpful '
        . 'FROM reviews r JOIN users u ON u.id = r.user_id '
        . 'WHERE r.book_id = ? AND r.review IS NOT NULL AND r.user_id <> ? '
        . 'ORDER BY helpful DESC, at DESC LIMIT 50',
        [$me, (int) $book['id'], $me]
    );
    $out = array_map(fn($r) => [
        'key' => (string) $r['id'], 'by' => short_name((string) $r['name']), 'stars' => (int) $r['rating'],
        'text' => $r['review'], 'helpful' => (int) $r['helpful'], 'at' => (int) $r['at'],
    ], $list);
    reply(['ok' => true, 'reviews' => $out]);
}

$uid = require_user();
if (str_in($in, 'action', 20) !== 'helpful') fail('Unknown action.', null, 400);

$reviewId = (int) ($in['review'] ?? 0);
$r = row('SELECT r.id, r.user_id, b.api_id AS slug, b.title FROM reviews r JOIN books b ON b.id = r.book_id WHERE r.id = ? AND r.review IS NOT NULL', [$reviewId]);
if (!$r) fail('That review has been taken down.');
if ((int) $r['user_id'] === $uid) fail('You cannot mark your own review as helpful.');

$on = ($in['on'] ?? false) === true;
if ($on) {
    $st = q('INSERT IGNORE INTO review_helpful (user_id, review_id) VALUES (?, ?)', [$uid, $reviewId]);
    if ($st->affected_rows === 1) {
        $me = row('SELECT name FROM users WHERE id = ?', [$uid]);
        notify((int) $r['user_id'], short_name((string) ($me['name'] ?? '')) . ' found your review of ' . $r['title'] . ' helpful.', '#/book/' . $r['slug']);
    }
} else {
    q('DELETE FROM review_helpful WHERE user_id = ? AND review_id = ?', [$uid, $reviewId]);
}
$count = row('SELECT COUNT(*) AS n FROM review_helpful WHERE review_id = ? AND user_id <> ?', [$reviewId, $uid]);
reply(['ok' => true, 'on' => $on, 'helpful' => (int) $count['n']]);
