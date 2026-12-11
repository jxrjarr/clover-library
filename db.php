<?php
/*
 * A plain mysqli connection, $conn, for your own scripts. It uses the settings in
 * api/config.php, so the connection details live in one place.
 * The app itself connects through api/lib.php, which also creates the tables.
 */
$c = require __DIR__ . '/api/config.php';

/* PHP 8.1 and later throw on a failed connection by default; this keeps the check below working. */
mysqli_report(MYSQLI_REPORT_OFF);
$conn = new mysqli($c['host'], $c['user'], $c['pass'], $c['name'], (int) $c['port']);

if ($conn->connect_error) {
    die('Database connection failed: ' . htmlspecialchars($conn->connect_error));
}

$conn->set_charset('utf8mb4');
