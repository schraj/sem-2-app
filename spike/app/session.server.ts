import { randomBytes, timingSafeEqual } from "node:crypto";
import { createSessionStorage, type Session } from "react-router";
import { db } from "./db.server";

const storage = createSessionStorage({
  cookie: {
    name: "__session",
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.COOKIE_SECURE === "true",
    maxAge: 60 * 60 * 8,
    secrets: [process.env.SESSION_SECRET ?? "spike-only-secret"],
  },
  async createData(data, expires) {
    const id = randomBytes(32).toString("base64url");
    await db
      .insertInto("sessions")
      .values({ id, data: JSON.stringify(data), expires_at: expires ?? null })
      .execute();
    return id;
  },
  async readData(id) {
    const row = await db
      .selectFrom("sessions")
      .select(["data", "expires_at"])
      .where("id", "=", id)
      .executeTakeFirst();
    if (!row) return null;
    if (row.expires_at && row.expires_at.getTime() < Date.now()) {
      await db.deleteFrom("sessions").where("id", "=", id).execute();
      return null;
    }
    return row.data;
  },
  async updateData(id, data, expires) {
    // Upsert: an id that was deleted meanwhile is recreated rather than lost.
    await db
      .insertInto("sessions")
      .values({ id, data: JSON.stringify(data), expires_at: expires ?? null })
      .onConflict((oc) =>
        oc.column("id").doUpdateSet({ data: JSON.stringify(data), expires_at: expires ?? null }),
      )
      .execute();
  },
  async deleteData(id) {
    await db.deleteFrom("sessions").where("id", "=", id).execute();
  },
});

export const { getSession, commitSession, destroySession } = storage;

export function sessionFrom(request: Request) {
  return getSession(request.headers.get("Cookie"));
}

/** Returns the session's CSRF token, creating one if needed (caller must commit if `created`). */
export function ensureCsrfToken(session: Session) {
  let token = session.get("csrf") as string | undefined;
  const created = !token;
  if (!token) {
    token = randomBytes(32).toString("base64url");
    session.set("csrf", token);
  }
  return { token, created };
}

/** Synchronizer-token check; throws a 403 response when the token is missing or wrong. */
export function assertCsrf(session: Session, form: FormData) {
  const expected = session.get("csrf") as string | undefined;
  const got = form.get("csrf");
  if (
    !expected ||
    typeof got !== "string" ||
    got.length !== expected.length ||
    !timingSafeEqual(Buffer.from(got), Buffer.from(expected))
  ) {
    throw new Response("Forbidden: missing or invalid form token", { status: 403 });
  }
}
