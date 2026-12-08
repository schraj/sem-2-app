import { redirect } from "react-router";
import type { Route } from "./+types/logout";
import { assertCsrf, destroySession, sessionFrom } from "../session.server";

export async function action({ request }: Route.ActionArgs) {
  const session = await sessionFrom(request);
  assertCsrf(session, await request.formData());
  return redirect("/login", { headers: { "Set-Cookie": await destroySession(session) } });
}

export function loader() {
  // Sign-out is POST only; a GET does nothing.
  throw redirect("/");
}
