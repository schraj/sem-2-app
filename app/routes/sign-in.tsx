import { data, redirect } from "react-router";
import { titleMeta } from "../ui/page-meta.ts";
import type { Route } from "./+types/sign-in";
import { clientAddressContext, requestContext, servicesContext } from "../context.ts";
import { clientKey } from "../domain/client-key.ts";
import { returnAddress } from "../domain/return-address.ts";
import { CLIENT_LIMIT_REACHED, forgottenPasswordLine, PAGE_TITLES, SIGN_IN_REFUSED } from "../domain/wording.ts";
import { signInFromClient } from "../services/accounts.ts";
import { Message } from "../ui/Message.tsx";
import { PostForm } from "../ui/PostForm.tsx";

// Sign-in (S-01.01, S-01.03.04). The return address travels as `?next=`; the form posts to the page's own address,
// so it is kept across refused attempts (S-01.01.06 #3).

export const meta: Route.MetaFunction = ({ matches }) => titleMeta(matches, PAGE_TITLES.signIn);

export function loader({ context }: Route.LoaderArgs) {
  const { settings, formToken } = context.get(requestContext);
  return { contactEmail: settings.contactEmail, formToken };
}

export async function action({ request, context }: Route.ActionArgs) {
  const services = context.get(servicesContext);
  const { now, session } = context.get(requestContext);
  const form = await request.formData();
  const result = await signInFromClient(
    services.clientLimit,
    clientKey(context.get(clientAddressContext)),
    services.db,
    { maxFailures: services.config.signinMaxFailures, lockMinutes: services.config.signinLockMinutes },
    services.passwords,
    { address: form.get("email"), password: form.get("password") },
    now,
  );
  if (!result.signedIn) {
    // A client over its limit is told so, with the status for too many requests (A12).
    if ("clientLimited" in result) return data({ refusedAddress: result.address, clientLimited: true as const }, { status: 429 });
    return data({ refusedAddress: result.address });
  }
  // A new session and a new form token: neither identifier from before sign-in is honoured after it (A8, A10, DR-18).
  const headers = new Headers();
  headers.append("Set-Cookie", await services.sessions.start(result.account.id, session));
  headers.append("Set-Cookie", (await services.formTokens.issue()).setCookie);
  const next = new URL(request.url).searchParams.get("next");
  return redirect(returnAddress(next, services.config.siteUrl), { status: 303, headers });
}

export default function SignIn({ loaderData, actionData }: Pick<Route.ComponentProps, "loaderData" | "actionData">) {
  return (
    <>
      <h1>{PAGE_TITLES.signIn}</h1>
      {actionData && <Message kind="error">{"clientLimited" in actionData ? CLIENT_LIMIT_REACHED : SIGN_IN_REFUSED}</Message>}
      <PostForm formToken={loaderData.formToken}>
        <label>
          Email address
          <input type="email" name="email" autoComplete="username" required defaultValue={actionData?.refusedAddress ?? ""} />
        </label>
        <label>
          Password
          <input type="password" name="password" autoComplete="current-password" required />
        </label>
        <button type="submit">Sign in</button>
      </PostForm>
      <p>{forgottenPasswordLine(loaderData.contactEmail)}</p>
    </>
  );
}
