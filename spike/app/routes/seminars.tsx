import { useEffect, useState } from "react";
import { data, Form, redirect } from "react-router";
import type { Route } from "./+types/seminars";
import { db } from "../db.server";
import { assertCsrf, commitSession, ensureCsrfToken, sessionFrom } from "../session.server";

const ZONE = "Europe/London";

function formatDate(isoDate: string) {
  // A `date` column is a calendar day: no zone conversion applies.
  return Temporal.PlainDate.from(isoDate).toLocaleString("en-GB", { dateStyle: "full" });
}
function formatInstant(d: Date) {
  return Temporal.Instant.fromEpochMilliseconds(d.getTime())
    .toZonedDateTimeISO(ZONE)
    // Intl refuses dateStyle/timeStyle together with timeZoneName, so name the fields.
    .toLocaleString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZoneName: "short",
    });
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = await sessionFrom(request);
  const user = session.get("user") as string | undefined;
  if (!user) throw redirect("/login");
  const { token, created } = ensureCsrfToken(session);
  const rows = await db
    .selectFrom("seminars")
    .leftJoin("bookings", "bookings.seminar_id", "seminars.id")
    .select((eb) => [
      "seminars.id",
      "seminars.title",
      "seminars.date",
      "seminars.created_at",
      eb.fn.count<string>("bookings.id").as("booked"),
    ])
    .groupBy("seminars.id")
    .orderBy("seminars.date")
    .execute();
  const seminars = rows.map((r) => ({
    id: r.id,
    title: r.title,
    date: formatDate(r.date),
    createdAt: formatInstant(r.created_at),
    booked: Number(r.booked),
  }));
  return data(
    { user, csrf: token, seminars },
    created ? { headers: { "Set-Cookie": await commitSession(session) } } : undefined,
  );
}

export async function action({ request }: Route.ActionArgs) {
  const session = await sessionFrom(request);
  const user = session.get("user") as string | undefined;
  if (!user) throw redirect("/login");
  const form = await request.formData();
  assertCsrf(session, form);
  const seminarId = Number(form.get("seminarId"));
  await db.insertInto("bookings").values({ seminar_id: seminarId, user_name: user }).execute();
  return { booked: seminarId };
}

export default function Seminars({ loaderData, actionData }: Route.ComponentProps) {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  return (
    <main data-hydrated={hydrated ? "yes" : "no"}>
      <h1>Seminars</h1>
      <p>Signed in as {loaderData.user}.</p>
      <Form method="post" action="/logout">
        <input type="hidden" name="csrf" value={loaderData.csrf} />
        <button type="submit">Sign out</button>
      </Form>
      {actionData?.booked && <p role="status">Booked seminar {actionData.booked}.</p>}
      <table>
        <thead>
          <tr><th>Title</th><th>Date</th><th>Created</th><th>Booked</th><th></th></tr>
        </thead>
        <tbody>
          {loaderData.seminars.map((s) => (
            <tr key={s.id}>
              <td>{s.title}</td>
              <td data-testid={`date-${s.id}`}>{s.date}</td>
              <td data-testid={`created-${s.id}`}>{s.createdAt}</td>
              <td data-testid={`booked-${s.id}`}>{s.booked}</td>
              <td>
                <Form method="post">
                  <input type="hidden" name="csrf" value={loaderData.csrf} />
                  <input type="hidden" name="seminarId" value={s.id} />
                  <button type="submit">Book {s.title}</button>
                </Form>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
