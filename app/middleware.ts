import { redirect, type MiddlewareFunction } from "react-router";
import { requestContext, servicesContext } from "./context.ts";
import { signInAddress } from "./domain/return-address.ts";
import { findAccount } from "./services/accounts.ts";
import { tokensMatch } from "./services/form-tokens.ts";
import { readSettings } from "./services/settings.ts";
import { FORM_TOKEN_FIELD } from "./ui/PostForm.tsx";

/**
 * The pages that need an account (A9), as the route patterns of app/routes.ts written from the root, for example
 * "/seminars/:id/book". This is the one list: the request middleware applies it to every request, by the pattern of
 * the route the request matched (not by its address, which may be written in more than one way).
 */
export const PAGES_NEEDING_ACCOUNT: readonly string[] = ["/seminars/:id/book"];

const appendCookie = (response: Response, setCookie: string): Response => {
  response.headers.append("Set-Cookie", setCookie);
  return response;
};

/**
 * The checks every request passes, in this order, before any loader or action runs (A9, A10):
 *  1. the session: the live session the cookie names, and its account; a session whose account no longer exists is
 *     ended;
 *  2. a page that needs an account, without one: sent to sign in, with the page's path and query to come back to;
 *  3. a post whose Origin is not the configured site address's origin: refused;
 *  4. a post without the form token of the browser's token cookie: nothing runs, and the page is shown again with a
 *     fresh token.
 * Then the request's moment and settings are read once for every loader and action.
 */
export function createRequestMiddleware(pagesNeedingAccount: readonly string[]): MiddlewareFunction<Response> {
  return async ({ request, context, pattern }, next) => {
    const services = context.get(servicesContext);
    const cookieHeader = request.headers.get("Cookie");
    const url = new URL(request.url);
    const here = `${url.pathname}${url.search}`;
    const cookies: string[] = [];

    // 1. The session.
    const found = await services.sessions.read(cookieHeader);
    let account = found.accountId === null ? null : await findAccount(services.db, found.accountId);
    let session = found.session;
    if (found.presented && account === null) {
      // No live session, or one whose account is gone: the row (if any) is removed and the cookie cleared.
      cookies.push(await services.sessions.end(found.session));
      session = (await services.sessions.read(null)).session;
      account = null;
    }

    // 2. A page that needs an account.
    const matched = pattern.startsWith("/") ? pattern : `/${pattern}`;
    const needsAccount = pagesNeedingAccount.includes(matched);
    if (needsAccount && account === null) {
      return cookies.reduce(appendCookie, redirect(signInAddress(here), 303));
    }

    // 3 and 4. Posts.
    let formToken = await services.formTokens.read(cookieHeader);
    if (request.method !== "GET" && request.method !== "HEAD") {
      const origin = request.headers.get("Origin");
      if (origin !== null && origin !== services.config.siteUrl.origin) {
        return cookies.reduce(appendCookie, new Response("Forbidden", { status: 403, headers: { "Content-Type": "text/plain" } }));
      }
      let sent: unknown = null;
      try {
        sent = (await request.clone().formData()).get(FORM_TOKEN_FIELD);
      } catch {
        // Not a form: no token.
      }
      if (!tokensMatch(sent, formToken)) {
        const fresh = await services.formTokens.issue();
        return [...cookies, fresh.setCookie].reduce(appendCookie, redirect(here, 303));
      }
    }
    if (formToken === null) {
      const fresh = await services.formTokens.issue();
      formToken = fresh.token;
      cookies.push(fresh.setCookie);
    }

    context.set(requestContext, {
      now: Temporal.Now.instant(),
      settings: await readSettings(services.db),
      account,
      session,
      formToken,
    });
    const response = await next();
    return cookies.reduce(appendCookie, response);
  };
}

export const requestMiddleware = createRequestMiddleware(PAGES_NEEDING_ACCOUNT);
