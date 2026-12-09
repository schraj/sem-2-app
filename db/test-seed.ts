// The test seed (DR-15): empties the database and loads the same people, seminars and bookings as legacy's
// setup/reset.php, with seminar dates around today in the site's time zone. For test copies only: it refuses to run
// unless APP_ENV=test and SITE_URL is a loopback address (A14).
//   APP_ENV=test SITE_URL=http://localhost:3000 OWNER_DATABASE_URL=... node db/test-seed.ts
import { createHash, randomBytes } from "node:crypto";
import { sql } from "kysely";
import { isLoopback } from "../app/config.ts";
import type { Database } from "../app/db/index.ts";
import { ownerDb } from "./owner.ts";
import { createReferenceData } from "./reference-data.ts";

/** Why the seed may not run here, or null when it may. */
export function seedRefusal(env: Record<string, string | undefined>): string | null {
  if (env.APP_ENV !== "test") return "the test seed runs only with APP_ENV=test";
  let site: URL;
  try {
    site = new URL(env.SITE_URL ?? "");
  } catch {
    return "the test seed needs SITE_URL, a loopback address";
  }
  if (!isLoopback(site)) return "the test seed runs only when SITE_URL is a loopback address";
  return null;
}

// email, password, name, department, active: legacy's sample people (setup/reset.php), all test data.
export const SEED_ACCOUNTS: [string, string, string, string, boolean][] = [
  ["anna.berg@example.org", "bergen22", "Anna Berg", "Finance", true],
  ["tom.okafor@example.org", "Lagos1984", "Tom Okafor", "Estates", true],
  ["priya.shah@example.org", "bookworm", "Priya Shah", "Library", true],
  ["david.mills@example.org", "password1", "David Mills", "IT Services", true],
  ["helen.cho@example.org", "tulip5", "Helen Cho", "Research Office", true],
  ["marek.nowak@example.org", "krakow99", "Marek Nowak", "Chemistry", true],
  ["sarah.jones@example.org", "Spring2019", "Sarah Jones", "Human Resources", true],
  ["li.wei@example.org", "quantum7", "Li Wei", "Physics", true],
  ["fiona.grant@example.org", "fgrant01", "Fiona Grant", "Student Services", true],
  ["jamal.reid@example.org", "reid1966", "Jamal Reid", "History", true],
  ["ruth.evans@example.org", "evans123", "Ruth Evans", "Admissions", false],
  ["oliver.brown@example.org", "maps4ever", "Oliver Brown", "Geography", true],
];

// title, days from today, start time, room, capacity, description
export const SEED_SEMINARS: [string, number, string, string, number, string][] = [
  ["Statistics Refresher", 14, "10:00", "Maths Building 1.05", 20, "A gentle run through the basics for anyone who has to read or present figures."],
  ["Writing Grant Proposals", -14, "14:00", "Library Seminar Room", 15, ""],
  ["Ethics in Fieldwork", 7, "13:30", "Arts Tower 4.12", 4, "Small group discussion. Please bring a case from your own work if you have one."],
  ["Introduction to Research Data Management", 0, "09:30", "Library Seminar Room", 25, "Storing, sharing and archiving research data."],
  ["Spreadsheet Basics", -2, "10:00", "IT Training Room", 12, ""],
  ["Presenting with Confidence", 1, "14:00", "Main Hall Room 2", 16, "Practical session, you will give a short talk."],
  ["Copyright for Teaching", 7, "15:00", "Library Seminar Room", 30, "What you can and cannot put on the course pages."],
  ["Open Access Publishing", 30, "11:00", "Library Seminar Room", 25, ""],
];

// seminar number, account number (1-based, in the order above), dietary, cancelled
export const SEED_BOOKINGS: [number, number, string, boolean][] = [
  [5, 2, "", false],
  [5, 6, "", true],
  [2, 9, "Vegetarian", false],
  [3, 1, "", false],
  [3, 2, "No nuts please", false],
  [3, 3, "", false],
  [3, 4, "Vegan", false],
  [4, 7, "", false],
  [4, 8, "Gluten free", false],
  [1, 1, "", false],
  [1, 5, "", false],
  [8, 3, "", false],
];

const SEED_ZONE = "Europe/London";

export async function loadTestSeed(db: Database, now: Temporal.Instant): Promise<void> {
  await db.transaction().execute(async (trx) => {
    await sql`TRUNCATE bookings, seminars, accounts, sessions, signin_client_limit, settings RESTART IDENTITY`.execute(trx);
    await createReferenceData(trx);

    const created = now.subtract({ hours: 400 * 24 });
    for (const [email, password, name, department, active] of SEED_ACCOUNTS) {
      // The team's statement for a password (DR-08, docs/team-guide.md), so the seed stores what the team would.
      await sql`
        INSERT INTO accounts (email, password_hash, name, department, active, created_at)
        VALUES (${email}, crypt(encode(digest(${password}, 'sha256'), 'hex'), gen_salt('bf', 12)), ${name},
                ${department}, ${active}, ${created.toString()})`.execute(trx);
    }

    const today = now.toZonedDateTimeISO(SEED_ZONE).toPlainDate();
    await trx
      .insertInto("seminars")
      .values(
        SEED_SEMINARS.map(([title, days, start_time, room, capacity, description]) => ({
          title,
          seminar_date: today.add({ days }).toString(),
          start_time,
          room,
          capacity,
          description,
        })),
      )
      .execute();

    const booked = now.subtract({ hours: 20 * 24 });
    await trx
      .insertInto("bookings")
      .values(
        SEED_BOOKINGS.map(([seminar_id, account_id, dietary, cancelled]) => ({
          seminar_id,
          account_id,
          name: SEED_ACCOUNTS[account_id - 1]![2],
          dietary,
          // Nobody holds these keys: legacy's sample bookings have no mail either.
          cancel_key_hash: createHash("sha256").update(randomBytes(32)).digest(),
          created_at: booked.toString(),
          cancelled_at: cancelled ? booked.add({ hours: 24 }).toString() : null,
        })),
      )
      .execute();
  });
}

if (import.meta.main) {
  const refusal = seedRefusal(process.env);
  if (refusal) {
    console.error(`test seed refused: ${refusal}`);
    process.exit(2);
  }
  const db = ownerDb();
  await loadTestSeed(db, Temporal.Now.instant());
  console.log("test seed loaded");
  await db.destroy();
}
