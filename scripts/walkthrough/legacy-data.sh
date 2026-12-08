#!/bin/sh
# Creates the walkthrough's own accounts and seminars on a running legacy copy
# (container seminars-app from schraj/seminars-legacy-env). Legacy has no page that
# creates an account or a seminar, so this writes to its database directly, as the
# staff development team would (README.txt of the legacy code, "Adding a seminar").
#
#   WALK_PASSWORD='<a password you choose>' sh scripts/walkthrough/legacy-data.sh
#
# Safe to run again: it first removes the records it made before (everything named
# "sem-2-walk…"); it never touches the seeded people, seminars or bookings, and the
# comparison specs never use these records. Creates 2 accounts, 2 seminars, 1 booking.
set -eu
: "${WALK_PASSWORD:?set WALK_PASSWORD to the password the walkthrough accounts should have}"
APP_CONTAINER="${APP_CONTAINER:-seminars-app}"

docker exec -u www-data -e WALK_PASSWORD="$WALK_PASSWORD" "$APP_CONTAINER" php -r '
require "/var/www/html/config.php";
$db = new PDO("sqlite:" . $config["db_file"]);
$db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$tz = $db->query("SELECT value FROM settings WHERE name = '"'"'timezone'"'"'")->fetchColumn();
date_default_timezone_set($tz ?: "Europe/London");
$pw = getenv("WALK_PASSWORD");
$db->beginTransaction();
$db->exec("DELETE FROM signups WHERE seminar_id IN (SELECT id FROM seminars WHERE title LIKE '"'"'sem-2-walk%'"'"') OR account_id IN (SELECT id FROM accounts WHERE email LIKE '"'"'sem-2-walk-%'"'"')");
$db->exec("DELETE FROM seminars WHERE title LIKE '"'"'sem-2-walk%'"'"'");
$db->exec("DELETE FROM accounts WHERE email LIKE '"'"'sem-2-walk-%'"'"'");
$acc = $db->prepare("INSERT INTO accounts (email, password, name, department, active, created_at) VALUES (?, ?, ?, ?, 1, ?)");
$acc->execute(array("sem-2-walk-robin@example.org", $pw, "Robin Walker", "Walkthrough", time()));
$robin = $db->lastInsertId();
$acc->execute(array("sem-2-walk-alex@example.org", $pw, "Alex Walker", "Walkthrough", time()));
$alex = $db->lastInsertId();
$day = date("Y-m-d", strtotime("today +10 days"));
$sem = $db->prepare("INSERT INTO seminars (title, description, seminar_date, start_time, room, capacity) VALUES (?, ?, ?, ?, ?, ?)");
$sem->execute(array("sem-2-walk Minute Taking", "How to take clear minutes. Bring a recent agenda.", $day, "10:00", "Walkthrough Room A", 12));
$sem->execute(array("sem-2-walk One-to-One Coaching", "A single place.", $day, "14:00", "Walkthrough Room B", 1));
$coach = $db->lastInsertId();
$db->prepare("INSERT INTO signups (seminar_id, account_id, name, dietary, created_at) VALUES (?, ?, ?, ?, ?)")
   ->execute(array($coach, $alex, "Alex Walker", "", time()));
$db->commit();
echo "Walkthrough data ready: sem-2-walk-robin@example.org and sem-2-walk-alex@example.org; seminars on $day.\n";
'
