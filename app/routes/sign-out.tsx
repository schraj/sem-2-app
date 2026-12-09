import { redirect } from "react-router";
import type { Route } from "./+types/sign-out";
import { requestContext, servicesContext } from "../context.ts";
import { LIST_PATH } from "../domain/return-address.ts";

// Signing out (S-01.02.01): only the form's POST ends the session (A10); opening the address changes nothing.

export function loader() {
  return redirect(LIST_PATH);
}

export async function action({ context }: Route.ActionArgs) {
  const { session, account } = context.get(requestContext);
  if (account === null) return redirect(LIST_PATH, 303);
  const clear = await context.get(servicesContext).sessions.end(session);
  return redirect(LIST_PATH, { status: 303, headers: { "Set-Cookie": clear } });
}
