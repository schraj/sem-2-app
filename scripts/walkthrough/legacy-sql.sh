#!/bin/sh
# Runs one SQL statement against the legacy copy's database, as the staff development team
# does with sqlite3 (README.txt of the legacy code), and prints the rows it returns.
#   sh scripts/walkthrough/legacy-sql.sh "SELECT name, dietary FROM signups"
set -eu
: "${1:?give one SQL statement}"
docker exec -u www-data -e SQL="$1" "${APP_CONTAINER:-seminars-app}" php -r '
require "/var/www/html/config.php";
$db = new PDO("sqlite:" . $config["db_file"]);
$db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$st = $db->query(getenv("SQL"));
$rows = $st->fetchAll(PDO::FETCH_ASSOC);
if (!$rows) { echo "(" . $st->rowCount() . " rows changed)\n"; exit; }
echo implode(" | ", array_keys($rows[0])), "\n";
foreach ($rows as $r) echo implode(" | ", array_map(function ($v) { return $v === null ? "NULL" : $v; }, $r)), "\n";
'
