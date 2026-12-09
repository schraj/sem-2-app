// Creates the two database roles and the database, when they do not exist yet (docs/system-design.md §9). Run once per
// database server, with a superuser's address:
//   ADMIN_DATABASE_URL=postgres://postgres:...@host/postgres OWNER_DATABASE_URL=... DATABASE_URL=... node db/setup.ts
// The owner's and the application's role names, passwords and the database's name are taken from OWNER_DATABASE_URL
// and DATABASE_URL. The owner owns the database and runs migrations and the team's statements; the application's
// role (it must be seminars_app: the migrations grant to it) may read, add and change records but not delete them.
import pg from "pg";

function required(name: string): URL {
  const v = process.env[name];
  if (!v) {
    console.error(`${name} is required (see README.md)`);
    process.exit(2);
  }
  return new URL(v);
}

const admin = required("ADMIN_DATABASE_URL");
const owner = required("OWNER_DATABASE_URL");
const app = required("DATABASE_URL");
const database = decodeURIComponent(owner.pathname.slice(1));
const appRole = decodeURIComponent(app.username);
if (appRole !== "seminars_app") {
  console.error(`DATABASE_URL must sign in as seminars_app (the role the migrations grant to), not ${appRole}`);
  process.exit(2);
}
if (decodeURIComponent(app.pathname.slice(1)) !== database) {
  console.error("DATABASE_URL and OWNER_DATABASE_URL must name the same database");
  process.exit(2);
}

const client = new pg.Client({ connectionString: admin.toString() });
await client.connect();
const ident = (s: string) => client.escapeIdentifier(s);
const literal = (s: string) => client.escapeLiteral(s);
for (const url of [owner, app]) {
  const role = decodeURIComponent(url.username);
  const exists = await client.query("SELECT 1 FROM pg_roles WHERE rolname = $1", [role]);
  if (exists.rowCount === 0) {
    await client.query(`CREATE ROLE ${ident(role)} LOGIN PASSWORD ${literal(decodeURIComponent(url.password))}`);
    console.log(`role ${role} created`);
  }
}
// The team's statements run as the owner and begin by turning statement logging off for their session, so that a
// password typed into one never reaches the server's log (docs/team-guide.md, DR-08). Only a superuser may set these
// parameters unless it grants the right (PostgreSQL 15 or later); granting again changes nothing.
await client.query(
  `GRANT SET ON PARAMETER log_statement, log_min_duration_statement, log_min_error_statement TO ${ident(decodeURIComponent(owner.username))}`,
);
// DB_FRESH=1 drops the database first, for a test copy (ci/start-app.sh): only with APP_ENV=test.
if (process.env.DB_FRESH === "1") {
  if (process.env.APP_ENV !== "test") {
    console.error("DB_FRESH=1 drops the database: it is allowed only with APP_ENV=test");
    process.exit(2);
  }
  await client.query(`DROP DATABASE IF EXISTS ${ident(database)} WITH (FORCE)`);
}
const db = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [database]);
if (db.rowCount === 0) {
  await client.query(`CREATE DATABASE ${ident(database)} OWNER ${ident(decodeURIComponent(owner.username))}`);
  console.log(`database ${database} created`);
}
await client.end();
