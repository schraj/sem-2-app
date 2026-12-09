// Creates the reference data every copy of the application needs: the five settings, with legacy's values
// (docs/system-design.md §5). A setting that already exists keeps its value. It creates nothing else: no account,
// no seminar (QR-17, A14).
//   OWNER_DATABASE_URL=... node db/reference-data.ts
import type { Database } from "../app/db/index.ts";
import { ownerDb } from "./owner.ts";

export const REFERENCE_SETTINGS: Record<string, string> = {
  site_name: "Staff Development Seminars",
  contact_email: "staffdev@example.org",
  mail_from: "Staff Development <staffdev@example.org>",
  timezone: "Europe/London",
  waitlist_enabled: "0",
};

export async function createReferenceData(db: Database): Promise<number> {
  const rows = Object.entries(REFERENCE_SETTINGS).map(([name, value]) => ({ name, value }));
  const result = await db
    .insertInto("settings")
    .values(rows)
    .onConflict((oc) => oc.column("name").doNothing())
    .executeTakeFirst();
  return Number(result.numInsertedOrUpdatedRows ?? 0);
}

if (import.meta.main) {
  const db = ownerDb();
  const added = await createReferenceData(db);
  console.log(`reference data: ${added} setting(s) added`);
  await db.destroy();
}
