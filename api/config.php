<?php
// Only for including: asked for directly (where .htaccess does not apply, as with php -S), it is not found.
if (PHP_SAPI !== 'cli' && realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }
/*
 * Clover Library: where MySQL is.
 *
 * These are XAMPP's defaults (user root, no password). Change them here if your
 * MySQL is set up differently; nothing else holds connection details.
 * The database is created on first use if it does not exist yet.
 *
 * The FOLIO_DB_HOST, FOLIO_DB_PORT, FOLIO_DB_USER, FOLIO_DB_PASS and FOLIO_DB_NAME
 * environment variables override these values. tools/check.py uses FOLIO_DB_NAME
 * to run against a separate test database.
 */
return [
    'host' => 'localhost',
    'port' => 3306,
    'user' => 'root',
    'pass' => '',
    'name' => 'arolds_library',
];
