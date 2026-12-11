<?php
/*
 * Clover Library: the MySQL tables, the copy of the book list in MySQL, and the demo member.
 *
 * api/lib.php runs folio_migrate() and folio_sync_books() by itself whenever this file's
 * FOLIO_SCHEMA number (in lib.php) or js/data.books.js changes, so there is nothing to
 * import by hand. Everything here can run again safely: it only adds what is missing.
 *
 * users, books, reviews and shelves keep the columns they were first made with
 * (books.api_id holds the book's id, such as "pride-and-prejudice"; shelves.progress
 * holds the page reached). Ratings and reviews share the reviews table: rating 0 means
 * "not rated", review NULL means "no review written".
 */
declare(strict_types=1);
// Only for including: asked for directly (where .htaccess does not apply, as with php -S), it is not found.
if (PHP_SAPI !== 'cli' && realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

const DEMO_USERNAME = 'juan.reads';
const DEMO_EMAIL = 'juan@cloverlibrary.example';
const DEMO_PASSWORD = 'password';
const DEMO_NAME = 'Juan Dela Cruz';

const FOLIO_T = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci';

function folio_migrate(mysqli $db): void
{
    $db->query('CREATE TABLE IF NOT EXISTS folio_meta (k VARCHAR(40) NOT NULL PRIMARY KEY, v VARCHAR(255) NOT NULL) ' . FOLIO_T);

    $db->query('CREATE TABLE IF NOT EXISTS users (
        id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
        username VARCHAR(50) NOT NULL,
        email VARCHAR(120) NOT NULL,
        password VARCHAR(255) NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY username (username),
        UNIQUE KEY email (email)) ' . FOLIO_T);
    add_col('users', 'name', "VARCHAR(60) NOT NULL DEFAULT '' AFTER email");
    add_col('users', 'goal', 'INT NOT NULL DEFAULT 12');
    add_col('users', 'prefs', 'TEXT NULL');
    add_col('users', 'is_demo', 'TINYINT(1) NOT NULL DEFAULT 0');
    $db->query('ALTER TABLE users MODIFY email VARCHAR(120) NOT NULL');

    $db->query('CREATE TABLE IF NOT EXISTS books (
        id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
        api_id VARCHAR(100) DEFAULT NULL,
        title VARCHAR(255) NOT NULL,
        author VARCHAR(255) DEFAULT NULL,
        cover_url TEXT DEFAULT NULL,
        description TEXT DEFAULT NULL,
        published_year VARCHAR(10) DEFAULT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY api_id (api_id)) ' . FOLIO_T);
    add_col('books', 'pages', 'INT NOT NULL DEFAULT 0');
    add_col('books', 'position', 'INT NOT NULL DEFAULT 0');

    $db->query('CREATE TABLE IF NOT EXISTS reviews (
        id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        book_id INT NOT NULL,
        rating INT NOT NULL DEFAULT 0,
        review TEXT DEFAULT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY user_id (user_id, book_id),
        KEY book_id (book_id)) ' . FOLIO_T);
    add_col('reviews', 'rated_at', 'DATETIME(3) NULL');
    add_col('reviews', 'reviewed_at', 'DATETIME(3) NULL');
    $db->query('ALTER TABLE reviews MODIFY rating INT NOT NULL DEFAULT 0');
    cascade_fk('reviews', 'reviews_ibfk_1', 'user_id', 'users');
    cascade_fk('reviews', 'reviews_ibfk_2', 'book_id', 'books');

    $db->query("CREATE TABLE IF NOT EXISTS shelves (
        id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        book_id INT NOT NULL,
        status VARCHAR(30) DEFAULT 'want',
        progress INT DEFAULT 0,
        UNIQUE KEY user_id (user_id, book_id),
        KEY book_id (book_id)) " . FOLIO_T);
    /* status is one of want, reading, read, dnf. */
    $db->query("ALTER TABLE shelves MODIFY status VARCHAR(30) NOT NULL DEFAULT 'want'");
    $db->query('ALTER TABLE shelves MODIFY progress INT NOT NULL DEFAULT 0');
    add_col('shelves', 'added_at', 'DATETIME(3) NULL');
    add_col('shelves', 'started_at', 'DATETIME(3) NULL');
    add_col('shelves', 'finished_at', 'DATETIME(3) NULL');
    add_col('shelves', 'stopped_at', 'DATETIME(3) NULL');
    cascade_fk('shelves', 'shelves_ibfk_1', 'user_id', 'users');
    cascade_fk('shelves', 'shelves_ibfk_2', 'book_id', 'books');

    $db->query('CREATE TABLE IF NOT EXISTS sessions (
        token_hash CHAR(64) NOT NULL PRIMARY KEY,
        user_id INT NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        expires_at DATETIME NOT NULL,
        KEY user_id (user_id),
        CONSTRAINT sessions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE) ' . FOLIO_T);

    $db->query('CREATE TABLE IF NOT EXISTS review_helpful (
        user_id INT NOT NULL,
        review_id INT NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (user_id, review_id),
        KEY review_id (review_id),
        CONSTRAINT helpful_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
        CONSTRAINT helpful_review FOREIGN KEY (review_id) REFERENCES reviews (id) ON DELETE CASCADE) ' . FOLIO_T);

    $db->query("CREATE TABLE IF NOT EXISTS lists (
        id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        uid VARCHAR(40) NOT NULL,
        name VARCHAR(60) NOT NULL,
        description VARCHAR(200) NOT NULL DEFAULT '',
        created_at DATETIME(3) NOT NULL,
        UNIQUE KEY user_uid (user_id, uid),
        CONSTRAINT lists_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE) " . FOLIO_T);

    $db->query('CREATE TABLE IF NOT EXISTS list_books (
        list_id INT NOT NULL,
        book_id INT NOT NULL,
        position INT NOT NULL DEFAULT 0,
        PRIMARY KEY (list_id, book_id),
        KEY book_id (book_id),
        CONSTRAINT list_books_list FOREIGN KEY (list_id) REFERENCES lists (id) ON DELETE CASCADE,
        CONSTRAINT list_books_book FOREIGN KEY (book_id) REFERENCES books (id) ON DELETE CASCADE) ' . FOLIO_T);

    $db->query('CREATE TABLE IF NOT EXISTS notifications (
        id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        text VARCHAR(255) NOT NULL,
        href VARCHAR(120) NOT NULL DEFAULT \'\',
        is_read TINYINT(1) NOT NULL DEFAULT 0,
        created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        KEY user_id (user_id),
        CONSTRAINT notifications_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE) ' . FOLIO_T);

    /* The days a member read something, for the reading streak. Dates are the member's own calendar days. */
    $db->query('CREATE TABLE IF NOT EXISTS reading_days (
        user_id INT NOT NULL,
        day DATE NOT NULL,
        PRIMARY KEY (user_id, day),
        CONSTRAINT reading_days_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE) ' . FOLIO_T);
}

function add_col(string $table, string $col, string $def): void
{
    $have = row('SELECT 1 AS x FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?', [$table, $col]);
    if (!$have) db()->query("ALTER TABLE `$table` ADD COLUMN `$col` $def");
}

/* Deleting an account (or a book) takes its ratings and shelves with it. */
function cascade_fk(string $table, string $name, string $col, string $ref): void
{
    $r = row('SELECT DELETE_RULE FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = ? AND CONSTRAINT_NAME = ?', [$table, $name]);
    if ($r && $r['DELETE_RULE'] === 'CASCADE') return;
    if ($r) db()->query("ALTER TABLE `$table` DROP FOREIGN KEY `$name`");
    db()->query("ALTER TABLE `$table` ADD CONSTRAINT `$name` FOREIGN KEY (`$col`) REFERENCES `$ref` (id) ON DELETE CASCADE");
}

/* ---------- The book list ---------- */

/* Reads the books out of js/data.books.js, the one place the catalogue is written down. */
function folio_catalog(): array
{
    $src = (string) file_get_contents(FOLIO_ROOT . '/js/data.books.js');
    $chunks = preg_split('/\{\s*id:\s*"/', $src);
    array_shift($chunks);
    $str = function (string $chunk, string $key): ?string {
        if (!preg_match('/\b' . $key . ':\s*"((?:[^"\\\\]|\\\\.)*)"/', $chunk, $m)) return null;
        $v = json_decode('"' . $m[1] . '"');
        return is_string($v) ? $v : stripslashes($m[1]);
    };
    $num = function (string $chunk, string $key): ?int {
        return preg_match('/\b' . $key . ':\s*(-?\d+)/', $chunk, $m) ? (int) $m[1] : null;
    };
    $books = [];
    foreach ($chunks as $i => $c) {
        if (!preg_match('/^([a-z0-9-]+)"/', $c, $id)) throw new RuntimeException('js/data.books.js: book ' . ($i + 1) . ' has an id this server cannot read.');
        $b = [
            'slug' => $id[1], 'title' => $str($c, 'title'), 'author' => $str($c, 'author'), 'year' => $num($c, 'year'),
            'pages' => $num($c, 'pages'), 'synopsis' => $str($c, 'synopsis'), 'position' => $i + 1,
        ];
        if (!$b['title'] || !$b['pages']) throw new RuntimeException('js/data.books.js: "' . $b['slug'] . '" needs a title and a number of pages.');
        $books[] = $b;
    }
    if (!$books) throw new RuntimeException('js/data.books.js: no books found.');
    return $books;
}

/* Adds new books and updates changed ones. A book taken out of the file stays in MySQL, so
   nobody's ratings of it are lost; the page simply stops showing it. */
function folio_sync_books(mysqli $db): void
{
    $st = $db->prepare('INSERT INTO books (api_id, title, author, published_year, description, pages, position, cover_url)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE title = VALUES(title), author = VALUES(author), published_year = VALUES(published_year),
        description = VALUES(description), pages = VALUES(pages), position = VALUES(position), cover_url = VALUES(cover_url)');
    foreach (folio_catalog() as $b) {
        $year = $b['year'] === null ? null : (string) $b['year'];
        $cover = 'assets/covers/l/' . $b['slug'] . '.jpg';
        $st->bind_param('sssssiis', $b['slug'], $b['title'], $b['author'], $year, $b['synopsis'], $b['pages'], $b['position'], $cover);
        $st->execute();
    }
    /* Progress can never be past the last page, even if a book's page count went down. */
    $db->query('UPDATE shelves s JOIN books b ON b.id = s.book_id SET s.progress = b.pages WHERE s.progress > b.pages');
}

/* ---------- The demo member ---------- */

/* Makes the demo account the first time someone uses "Use the demo account". */
function folio_create_demo(int $tz): ?int
{
    $taken = row('SELECT id FROM users WHERE username = ? OR email = ?', [DEMO_USERNAME, DEMO_EMAIL]);
    if ($taken) return null;
    q('INSERT INTO users (username, email, password, name, is_demo, prefs) VALUES (?, ?, ?, ?, 1, ?)',
        [DEMO_USERNAME, DEMO_EMAIL, password_hash(DEMO_PASSWORD, PASSWORD_DEFAULT), DEMO_NAME, '{"reduceMotion":null}']);
    $uid = (int) db()->insert_id;
    folio_fill_demo($uid, $tz);
    return $uid;
}

/*
 * Fills (or refills) the demo shelves, with dates relative to now so they always look recent.
 * $tz is the browser's getTimezoneOffset(), so "the last 12 days" are the member's own days.
 */
function folio_fill_demo(int $uid, int $tz): void
{
    $db = db();
    $db->begin_transaction();
    try {
        foreach (['shelves', 'reviews', 'lists', 'notifications', 'reading_days', 'review_helpful'] as $t) q("DELETE FROM $t WHERE user_id = ?", [$uid]);
        $DAY = 86400000;
        $now = (int) floor(microtime(true) * 1000);
        $local = $now - $tz * 60000;                                   /* the member's wall clock, as if it were UTC */
        $noon = intdiv($local, $DAY) * $DAY + 12 * 3600000 + $tz * 60000;
        $yearStart = gmmktime(9, 0, 0, 1, 1, (int) gmdate('Y', intdiv($local, 1000))) * 1000 + $tz * 60000;
        $at = fn(int $days): int => $noon - $days * $DAY - ($days % 5) * 600000;
        $thisYear = fn(int $days): int => max($yearStart, $at($days));
        $ids = [];
        foreach (rows('SELECT id, api_id, pages FROM books') as $b) $ids[$b['api_id']] = ['id' => (int) $b['id'], 'pages' => (int) $b['pages']];
        $shelf = function (string $slug, string $status, int $page, ?int $added, ?int $started, ?int $finished, ?int $stopped) use ($uid, $ids) {
            if (!isset($ids[$slug])) return;
            q('INSERT INTO shelves (user_id, book_id, status, progress, added_at, started_at, finished_at, stopped_at) VALUES (?, ?, ?, ?, '
                . FROM_MS . ', ' . FROM_MS . ', ' . FROM_MS . ', ' . FROM_MS . ')',
                [$uid, $ids[$slug]['id'], $status, $page, $added, $started, $finished, $stopped]);
        };
        $review = function (string $slug, int $rating, ?int $ratedAt, ?string $text, ?int $reviewedAt) use ($uid, $ids) {
            if (!isset($ids[$slug])) return;
            q('INSERT INTO reviews (user_id, book_id, rating, rated_at, review, reviewed_at) VALUES (?, ?, ?, ' . FROM_MS . ', ?, ' . FROM_MS . ')',
                [$uid, $ids[$slug]['id'], $rating, $ratedAt, $text, $reviewedAt]);
        };

        $read = [
            ['pride-and-prejudice', 18, 5, 'Elizabeth Bennet is still the sharpest person in any room. I laughed more than I expected, and the slow thaw between her and Darcy earns every page.'],
            ['frankenstein', 40, 4, null],
            ['time-machine', 128, 4, 'A hundred pages and it still out-thinks most modern sci-fi. The Morlocks are properly unsettling; the frame story drags a little.'],
            ['jane-eyre', 161, 5, 'Jane refuses to be small for anyone, and I loved her for it. The Thornfield chapters kept me up way past midnight.'],
            ['sherlock-holmes', 196, 5, 'Twelve cases, zero duds. Perfect one-per-night reading, and Watson is a better narrator than he gets credit for.'],
            ['little-women', 233, 5, null],
            ['jekyll-and-hyde', 284, 4, null],
            ['treasure-island', 311, 4, null],
            ['christmas-carol', 338, 4, 'Read it in one sitting on a rainy night. Shorter and funnier than the films make it seem.'],
        ];
        foreach ($read as [$slug, $days, $rating, $text]) {
            if (!isset($ids[$slug])) continue;
            $shelf($slug, 'read', $ids[$slug]['pages'], $at($days + 30), $at($days + 11), $thisYear($days), null);
            $review($slug, $rating, $thisYear($days), $text, $text ? $thisYear(max(0, $days - 1)) : null);
        }
        /* Part-way through two books (page 203 of 254, page 181 of 488), and one given up on. */
        $page = fn(string $slug, float $share): int => isset($ids[$slug]) ? max(1, (int) round($ids[$slug]['pages'] * $share)) : 1;
        $shelf('dorian-gray', 'reading', $page('dorian-gray', .8), $at(30), $at(9), null, null);
        $shelf('dracula', 'reading', $page('dracula', .37), $at(52), $at(23), null, null);
        $shelf('moby-dick', 'dnf', $page('moby-dick', .304), $at(150), $at(121), null, $at(88));
        $review('moby-dick', 2, $at(88), null, null);

        $want = ['great-gatsby' => 3, 'crime-and-punishment' => 8, 'count-of-monte-cristo' => 14, 'anna-karenina' => 21, 'wuthering-heights' => 27,
            'hound-of-the-baskervilles' => 35, 'emma' => 44, 'secret-garden' => 58, 'les-miserables' => 66, 'war-of-the-worlds' => 79,
            'anne-of-green-gables' => 93, 'tale-of-two-cities' => 104, 'wizard-of-oz' => 117, 'persuasion' => 140];
        foreach ($want as $slug => $days) $shelf($slug, 'want', 0, $at($days), null, null, null);

        for ($d = 1; $d <= 12; $d++) q('INSERT INTO reading_days (user_id, day) VALUES (?, ?)', [$uid, gmdate('Y-m-d', intdiv($local - $d * $DAY, 1000))]);

        $lists = [
            ['l_gothic', 'Gothic October', 'Candles, castles and very bad ideas. One a week until Halloween.', 70,
                ['dracula', 'frankenstein', 'dorian-gray', 'jekyll-and-hyde', 'carmilla', 'phantom-of-the-opera']],
            ['l_weekend', 'Weekend reads', 'Short enough to finish between Friday night and Sunday coffee.', 41,
                ['christmas-carol', 'time-machine', 'metamorphosis', 'call-of-the-wild', 'importance-of-being-earnest']],
            ['l_mom', 'Gifts for Mom', 'Things she would love and has somehow not read yet.', 12,
                ['little-women', 'anne-of-green-gables', 'secret-garden', 'emma']],
        ];
        foreach ($lists as [$lid, $name, $desc, $days, $books]) {
            q('INSERT INTO lists (user_id, uid, name, description, created_at) VALUES (?, ?, ?, ?, ' . FROM_MS . ')', [$uid, $lid, $name, $desc, $at($days)]);
            $listId = (int) db()->insert_id;
            foreach ($books as $pos => $slug) {
                if (isset($ids[$slug])) q('INSERT INTO list_books (list_id, book_id, position) VALUES (?, ?, ?)', [$listId, $ids[$slug]['id'], $pos]);
            }
        }
        q('UPDATE users SET goal = 12, created_at = ' . FROM_MS . ' WHERE id = ?', [$at(420), $uid]);
        notify($uid, 'Welcome to Clover Library! This is the demo account, so anyone can sign in to it. Rate a few books on Top Charts to see how it works.', '#/charts');
        $db->commit();
    } catch (Throwable $e) {
        $db->rollback();
        throw $e;
    }
}
