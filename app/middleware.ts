import { data, redirect, type MiddlewareFunction } from "react-router";
import { requestContext, servicesContext } from "./context.ts";
import { isDatabaseUnreachable } from "./db/index.ts";
import { DEFAULT_ZONE, zoneFallsBack } from "./domain/dates.ts";
import { signInAddress } from "./domain/return-address.ts";
import { DATABASE_NOT_AVAILABLE } from "./domain/wording.ts";
import { findAccount } from "./services/accounts.ts";
import { tokensMatch } from "./services/form-tokens.ts";
import type { Services } from "./services/index.ts";
import { errorFields, requestFields } from "./services/log.ts";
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

const cookieName = (setCookie: string): string => setCookie.slice(0, setCookie.indexOf("=")).trim();

/**
 * Adds the checks' cookies to the page's response, but not one the page sets itself: the page's is the newer (signing
 * in from a browser whose session ended after the sign-in page was opened sets a new session where the checks cleared
 * the old one).
 */
const addCookies = (response: Response, cookies: string[]): Response => {
  const set = new Set(response.headers.getSetCookie().map(cookieName));
  return cookies.filter((c) => !set.has(cookieName(c))).reduce(appendCookie, response);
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
 *
 * Every request reads the database here first, so this is where its absence is found (A15, QR-11): a request that
 * cannot reach it is logged once and answered with status 503 and the message, and nothing runs.
 */
export function createRequestMiddleware(pagesNeedingAccount: readonly string[]): MiddlewareFunction<Response> {
  // The `timezone` values already warned about, so that a mistyped setting is logged once, not on every request.
  const zonesWarned = new Set<string>();
  return async (args, next) => {
    const { request, context } = args;
    const services = context.get(servicesContext);
    let checked: Checked;
    try {
      checked = await check(args, services, pagesNeedingAccount, zonesWarned);
    } catch (e) {
      if (!isDatabaseUnreachable(e)) throw e;
      services.log.error({ ...requestFields(request), error: errorFields(e) }, "database not available");
      throw data(DATABASE_NOT_AVAILABLE, { status: 503 });
    }
    if ("stop" in checked) return checked.stop;
    return addCookies(await next(), checked.cookies);
  };
}

/** What the checks found: a response that ends the request here, or the cookies to add to the page's response. */
type Checked = { stop: Response } | { cookies: string[] };

/** The checks before the page; when the request goes on, its state is set in the context. */
async function check(
  { request, context, pattern }: Parameters<MiddlewareFunction<Response>>[0],
  services: Services,
  pagesNeedingAccount: readonly string[],
  zonesWarned: Set<string>,
): Promise<Checked> {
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
    return { stop: cookies.reduce(appendCookie, redirect(signInAddress(here), 303)) };
  }

  // 3 and 4. Posts.
  let formToken = await services.formTokens.read(cookieHeader);
  if (request.method !== "GET" && request.method !== "HEAD") {
    const origin = request.headers.get("Origin");
    if (origin !== null && origin !== services.config.siteUrl.origin) {
      return { stop: cookies.reduce(appendCookie, new Response("Forbidden", { status: 403, headers: { "Content-Type": "text/plain" } })) };
    }
    let sent: unknown = null;
    try {
      sent = (await request.clone().formData()).get(FORM_TOKEN_FIELD);
    } catch {
      // Not a form: no token.
    }
    if (!tokensMatch(sent, formToken)) {
      const fresh = await services.formTokens.issue();
      return { stop: [...cookies, fresh.setCookie].reduce(appendCookie, redirect(here, 303)) };
    }
  }
  if (formToken === null) {
    const fresh = await services.formTokens.issue();
    formToken = fresh.token;
    cookies.push(fresh.setCookie);
  }

  const settings = await readSettings(services.db);
  if (zoneFallsBack(settings.timezone) && !zonesWarned.has(settings.timezone)) {
    // DR-09: a `timezone` setting that names no zone falls back to Europe/London, with a warning the team can see.
    zonesWarned.add(settings.timezone);
    services.log.warn({ timezone: settings.timezone, used: DEFAULT_ZONE }, "the timezone setting names no time zone; the default is used");
  }
  context.set(requestContext, {
    now: Temporal.Now.instant(),
    settings,
    account,
    session,
    formToken,
  });
  return { cookies };
}

export const requestMiddleware = createRequestMiddleware(PAGES_NEEDING_ACCOUNT);
