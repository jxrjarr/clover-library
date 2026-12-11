<?php
/*
 * Clover Library: shelves, ratings, progress and your own review of a book.
 *   GET                        the library's numbers for every book (see book_stats in lib.php)
 *   POST {action: "entry"}     id, entry, days
 *     entry: where one book stands for you, or null to clear it:
 *            {status, rating, ratedAt, page, addedAt, startedAt, finishedAt, stoppedAt, review: {text, at} | null}
 *            (times are milliseconds since 1970, as the browser counts them)
 *     days:  {add: ["2026-12-11", ...], remove: [...]}, the reading days this change adds or takes away
 *   The reply carries the book's updated numbers, so the library rating on screen includes yours.
 */
declare(strict_types=1);
require __DIR__ . '/lib.php';

$in = api_start();
if ($_SERVER['REQUEST_METHOD'] === 'GET') reply(['ok' => true, 'stats' => (object) book_stats()]);

$uid = require_user();
if (str_in($in, 'action', 20) !== 'entry') fail('Unknown action.', null, 400);

$book = book_id(str_in($in, 'id', 100));
if (!$book) fail('That book is not in the library.');
$bookId = (int) $book['id'];
$pages = (int) $book['pages'];

/* A time from the browser, or null when it is missing or not believable. */
function ms_in($v): ?int
{
    if (!is_int($v) && !is_float($v)) return null;
    $v = (int) $v;
    $now = (int) floor(microtime(true) * 1000);
    return $v >= 946684800000 && $v <= $now + 2 * 86400000 ? $v : null;
}

$e = is_array($in['entry'] ?? null) ? $in['entry'] : [];
$status = $e['status'] ?? null;
if (!in_array($status, [null, 'want', 'reading', 'read', 'dnf'], true)) fail('That is not one of the shelves.');
$rating = $e['rating'] ?? 0;
if (!is_int($rating) || $rating < 0 || $rating > 5) fail('Ratings go from 1 to 5 stars.');
$page = is_int($e['page'] ?? null) ? max(0, min($pages, $e['page'])) : 0;
if ($status === 'read') $page = $pages;
$now = (int) floor(microtime(true) * 1000);
$added = ms_in($e['addedAt'] ?? null) ?? ($status ? $now : null);
$started = ms_in($e['startedAt'] ?? null);
$finished = ms_in($e['finishedAt'] ?? null);
$stopped = ms_in($e['stoppedAt'] ?? null);
$ratedAt = $rating ? (ms_in($e['ratedAt'] ?? null) ?? $now) : null;

$text = null;
$reviewedAt = null;
if (is_array($e['review'] ?? null) && is_string($e['review']['text'] ?? null)) {
    $text = trim($e['review']['text']);
    if ($text === '') $text = null;
    elseif (mb_strlen($text) < 10) fail('Write at least a sentence so other readers know what you thought.');
    elseif (mb_strlen($text) > 1200) fail('Reviews can be up to 1200 characters.');
    $reviewedAt = $text === null ? null : (ms_in($e['review']['at'] ?? null) ?? $now);
}

$days = is_array($in['days'] ?? null) ? $in['days'] : [];
$dayList = function (string $key) use ($days): array {
    $out = [];
    foreach (array_slice(is_array($days[$key] ?? null) ? $days[$key] : [], 0, 400) as $d) {
        if (is_string($d) && preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $d, $m) && checkdate((int) $m[2], (int) $m[3], (int) $m[1])) $out[] = $d;
    }
    return $out;
};

$db = db();
$db->begin_transaction();
try {
    if ($status) {
        q('INSERT INTO shelves (user_id, book_id, status, progress, added_at, started_at, finished_at, stopped_at)
            VALUES (?, ?, ?, ?, ' . FROM_MS . ', ' . FROM_MS . ', ' . FROM_MS . ', ' . FROM_MS . ')
            ON DUPLICATE KEY UPDATE status = VALUES(status), progress = VALUES(progress), added_at = VALUES(added_at),
            started_at = VALUES(started_at), finished_at = VALUES(finished_at), stopped_at = VALUES(stopped_at)',
            [$uid, $bookId, $status, $page, $added, $started, $finished, $stopped]);
    } else {
        q('DELETE FROM shelves WHERE user_id = ? AND book_id = ?', [$uid, $bookId]);
    }

    if ($rating || $text !== null) {
        $old = row('SELECT id, review FROM reviews WHERE user_id = ? AND book_id = ?', [$uid, $bookId]);
        q('INSERT INTO reviews (user_id, book_id, rating, rated_at, review, reviewed_at)
            VALUES (?, ?, ?, ' . FROM_MS . ', ?, ' . FROM_MS . ')
            ON DUPLICATE KEY UPDATE rating = VALUES(rating), rated_at = VALUES(rated_at), review = VALUES(review), reviewed_at = VALUES(reviewed_at)',
            [$uid, $bookId, $rating, $ratedAt, $text, $reviewedAt]);
        /* "Helpful" votes belong to the review text: when it is deleted, they go too. */
        if ($old && $old['review'] !== null && $text === null) q('DELETE FROM review_helpful WHERE review_id = ?', [(int) $old['id']]);
    } else {
        q('DELETE FROM reviews WHERE user_id = ? AND book_id = ?', [$uid, $bookId]);
    }

    foreach ($dayList('add') as $d) q('INSERT IGNORE INTO reading_days (user_id, day) VALUES (?, ?)', [$uid, $d]);
    foreach ($dayList('remove') as $d) q('DELETE FROM reading_days WHERE user_id = ? AND day = ?', [$uid, $d]);
    $db->commit();
} catch (Throwable $err) {
    $db->rollback();
    throw $err;
}

reply(['ok' => true, 'stats' => (object) book_stats($bookId)]);
