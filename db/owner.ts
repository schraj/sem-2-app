import { createDb, type Database } from "../app/db/index.ts";

/**
 * A connection as the database's owner, for the commands in db/ (migrations, reference data, the test seed). The
 * application itself connects with DATABASE_URL as a role that cannot delete records.
 */
export function ownerDb(): Database {
  const url = process.env.OWNER_DATABASE_URL;
  if (!url) {
    console.error("OWNER_DATABASE_URL is required: the address of the database as its owner (see README.md).");
    process.exit(2);
  }
  return createDb(url, { max: 2 });
}
