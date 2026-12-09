import type { Database } from "../db/index.ts";

/** The team's settings (the settings table), read for each request so that a change shows on the next page (A2). */
export type Settings = {
  siteName: string;
  contactEmail: string;
  mailFrom: string;
  timezone: string;
};

export async function readSettings(db: Database): Promise<Settings> {
  const rows = await db.selectFrom("settings").select(["name", "value"]).execute();
  const value = (name: string) => rows.find((r) => r.name === name)?.value ?? "";
  // A missing setting reads as empty text, never as an error (S-01.03.01 #4, S-01.03.03 #3).
  return {
    siteName: value("site_name"),
    contactEmail: value("contact_email"),
    mailFrom: value("mail_from"),
    timezone: value("timezone"),
  };
}
