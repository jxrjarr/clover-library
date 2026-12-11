<?php
/*
 * Checks the MySQL connection and shows what is in the database.
 * Open http://localhost/arolds-library/test_db.php
 *
 * (An earlier version of this file connected and then printed nothing, so a working
 * connection looked like a blank white page.)
 */
require __DIR__ . '/db.php';

$tables = [];
$res = $conn->query('SHOW TABLES');
while ($row = $res->fetch_row()) {
    $name = $row[0];
    $count = $conn->query('SELECT COUNT(*) FROM `' . $conn->real_escape_string($name) . '`')->fetch_row()[0];
    $tables[$name] = (int) $count;
}
?>
<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>Database check · Clover Library</title></head>
<body style="font:16px/1.5 system-ui,'Segoe UI',sans-serif;color:#10301B;max-width:560px;margin:40px auto;padding:0 20px">
<h1 style="font-size:22px">Connected to MySQL</h1>
<p>Server <?= htmlspecialchars($conn->server_info) ?> on <?= htmlspecialchars($conn->host_info) ?>, database <b><?= htmlspecialchars($c['name']) ?></b>.</p>
<?php if (!$tables): ?>
<p>The database has no tables yet. Open <a href="index.php">Clover Library</a> once and it creates them.</p>
<?php else: ?>
<table style="border-collapse:collapse">
<tr><th style="text-align:left;padding:4px 16px 4px 0">Table</th><th style="text-align:right;padding:4px 0">Rows</th></tr>
<?php foreach ($tables as $name => $count): ?>
<tr><td style="padding:4px 16px 4px 0"><?= htmlspecialchars($name) ?></td><td style="text-align:right;padding:4px 0"><?= $count ?></td></tr>
<?php endforeach; ?>
</table>
<?php endif; ?>
</body>
</html>
