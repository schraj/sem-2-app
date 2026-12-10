import { randomBytes } from "node:crypto";
import { sql } from "kysely";
import { createSessionStorage, type Session } from "react-router";
import type { Database } from "../db/index.ts";

// Signed-in sessions (DR-06, A8): a row in `sessions`, found by a 256-bit random identifier carried in a cookie that
// scripts cannot read, that other sites' requests and form posts do not carry (SameSite=Lax), and that is Secure when
// the site address is HTTPS. Only signing in creates a row. A session ends after its idle time without a request, and
// at the latest its absolute limit after it was created (DR-18): every request that finds it moves its end to the
// idle time from now, but never past that limit. Expired rows are deleted whenever someone signs in.

/** The cookie that carries the session identifier. */
const SESSION_COOKIE = "session";

type SessionData = { accountId: number };

export type Sessions = {
  /** The session the request's cookie names, if it is live; `presented` is true when the request carried a cookie. */
  read(cookieHeader: string | null): Promise<{ session: Session<SessionData>; accountId: number | null; presented: boolean }>;
  /** Signs `accountId` in: removes the previous session, creates a new one, and returns its Set-Cookie value. */
  start(accountId: number, previous: Session<SessionData> | null): Promise<string>;
  /** Removes the session and returns the Set-Cookie value that clears the cookie. */
  end(session: Session<SessionData>): Promise<string>;
};

export function createSessions(
  db: Database,
  options: { secret: string; secure: boolean; idleMinutes: number; maxHours: number },
): Sessions {
  const idle = sql<Date>`make_interval(mins => ${options.idleMinutes}::int)`;
  const limit = sql<Date>`make_interval(hours => ${options.maxHours}::int)`;
  const storage = createSessionStorage<SessionData>({
    cookie: {
      name: SESSION_COOKIE,
      httpOnly: true,
      sameSite: "lax",
      secure: options.secure,
      path: "/",
      secrets: [options.secret],
      // No expiry on the cookie: it ends with the browser, or with the row (S-01.01.08 #1).
    },
    async createData(data) {
      await db.deleteFrom("sessions").where("expires_at", "<=", sql<Date>`now()`).execute();
      const id = randomBytes(32).toString("base64url");
      await db
        .insertInto("sessions")
        .values({ id, data: JSON.stringify(data), created_at: sql<Date>`now()`, expires_at: sql<Date>`now() + ${idle}` })
        .execute();
      return id;
    },
    async readData(id) {
      // Finding a live session moves its end on, never past its absolute limit; an expired one is not honoured.
      const row = await db
        .updateTable("sessions")
        .set({ expires_at: sql<Date>`least(now() + ${idle}, created_at + ${limit})` })
        .where("id", "=", id)
        .where("expires_at", ">", sql<Date>`now()`)
        .where(sql<boolean>`created_at + ${limit} > now()`)
        .returning("data")
        .executeTakeFirst();
      return (row?.data as SessionData | undefined) ?? null;
    },
    async updateData(id, data) {
      await db.updateTable("sessions").set({ data: JSON.stringify(data) }).where("id", "=", id).execute();
    },
    async deleteData(id) {
      await db.deleteFrom("sessions").where("id", "=", id).execute();
    },
  });

  return {
    async read(cookieHeader) {
      const session = await storage.getSession(cookieHeader);
      const accountId = session.get("accountId");
      return { session, accountId: typeof accountId === "number" ? accountId : null, presented: session.id !== "" };
    },
    async start(accountId, previous) {
      // A new identifier at every sign-in: the previous session's row goes, and only the new cookie is sent.
      if (previous?.id) await storage.destroySession(previous);
      const fresh = await storage.getSession();
      fresh.set("accountId", accountId);
      return storage.commitSession(fresh);
    },
    end(session) {
      return storage.destroySession(session);
    },
  };
}
