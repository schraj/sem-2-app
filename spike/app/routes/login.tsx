import { data, Form, redirect } from "react-router";
import type { Route } from "./+types/login";
import {
  assertCsrf,
  commitSession,
  destroySession,
  ensureCsrfToken,
  getSession,
  sessionFrom,
} from "../session.server";

// Spike only: a single fixed account, no hashing. The real app checks a users table.
const SPIKE_USER = { email: "anna.berg@example.org", password: "bergen22", name: "Anna Berg" };

export async function loader({ request }: Route.LoaderArgs) {
  const session = await sessionFrom(request);
  if (session.get("user")) throw redirect("/");
  const { token, created } = ensureCsrfToken(session);
  return data(
    { csrf: token },
    created ? { headers: { "Set-Cookie": await commitSession(session) } } : undefined,
  );
}

export async function action({ request }: Route.ActionArgs) {
  const session = await sessionFrom(request);
  const form = await request.formData();
  assertCsrf(session, form);
  if (form.get("email") !== SPIKE_USER.email || form.get("password") !== SPIKE_USER.password) {
    return data({ error: "Wrong e-mail address or password." }, { status: 400 });
  }
  // Rotate the session id on sign-in (no fixation): delete the anonymous row, start a new one.
  await destroySession(session);
  const fresh = await getSession();
  fresh.set("user", SPIKE_USER.name);
  ensureCsrfToken(fresh);
  return redirect("/", { headers: { "Set-Cookie": await commitSession(fresh) } });
}

export default function Login({ loaderData, actionData }: Route.ComponentProps) {
  return (
    <main>
      <h1>Sign in</h1>
      {actionData?.error && <p role="alert" className="error">{actionData.error}</p>}
      <Form method="post">
        <input type="hidden" name="csrf" value={loaderData.csrf} />
        <p>
          <label htmlFor="email">E-mail</label>{" "}
          <input id="email" name="email" type="email" autoComplete="username" required />
        </p>
        <p>
          <label htmlFor="password">Password</label>{" "}
          <input id="password" name="password" type="password" autoComplete="current-password" required />
        </p>
        <button type="submit">Sign in</button>
      </Form>
    </main>
  );
}
