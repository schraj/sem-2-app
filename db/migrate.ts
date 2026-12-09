// Applies every migration in db/migrations/ that the database has not had yet, in order, then stops.
//   OWNER_DATABASE_URL=... node db/migrate.ts
import { promises as fs } from "node:fs";
import path from "node:path";
import { FileMigrationProvider, Migrator } from "kysely/migration";
import { ownerDb } from "./owner.ts";

const db = ownerDb();
const migrator = new Migrator({
  db,
  provider: new FileMigrationProvider({ fs, path, migrationFolder: path.join(import.meta.dirname, "migrations") }),
});
const { error, results } = await migrator.migrateToLatest();
for (const r of results ?? []) console.log(`${r.status === "Success" ? "applied" : r.status}: ${r.migrationName}`);
if (!results?.length && !error) console.log("the database is up to date");
await db.destroy();
if (error) {
  console.error("migration failed:", error);
  process.exit(1);
}
