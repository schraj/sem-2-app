import { createContext, type Session } from "react-router";
import type { Account } from "./services/accounts.ts";
import type { Services } from "./services/index.ts";
import type { Settings } from "./services/settings.ts";

/**
 * What every route reaches through its `context`: the services, made once when the server starts (server.ts puts
 * them in each request's context). The server takes this key from the build, so that it is the same object the
 * routes use.
 */
export const servicesContext = createContext<Services>();

/**
 * The client's address as the server resolved it for this request, through the configured number of proxy hops
 * (TRUST_PROXY, A12); empty when the connection has none. server.ts puts it in each request's context; it has no
 * default, so a route that needs it fails loudly where it is missing rather than counting every client as one.
 */
export const clientAddressContext = createContext<string>();

/** What the request middleware (app/middleware.ts) finds out once for each request, before any loader or action. */
export type RequestState = {
  /** The moment of the request, read once (A2). */
  now: Temporal.Instant;
  /** The team's settings, read for this request (A2). */
  settings: Settings;
  /** The signed-in person, or null. */
  account: Account | null;
  /** The live session (an empty one when nobody is signed in). */
  session: Session;
  /** The form token every form on the page carries (A10). */
  formToken: string;
};

export const requestContext = createContext<RequestState>();

/**
 * Why the not-found page is shown, when the old-address handler (app/old-addresses.ts) has said: "booking not found"
 * for legacy's old cancel address; otherwise null, the plain not-found page.
 */
export const notFoundContext = createContext<"booking not found" | null>(null);
