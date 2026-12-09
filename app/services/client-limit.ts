import type pg from "pg";
import type { Logger } from "pino";
import { RateLimiterPostgres, RateLimiterRes } from "rate-limiter-flexible";

// The per-client limit on failed sign-ins (A12, DR-12), kept in PostgreSQL by rate-limiter-flexible in the table
// signin_client_limit (made by the first migration, so the library does not create it). A point is taken before an
// attempt is judged and given back when the attempt signs in, so only failures stay counted. The window is fixed:
// it starts at the first point a client is counted and refusals do not lengthen it.
//
// Old rows are cleared by the library's own timer (clearExpiredByTimeout): every five minutes it deletes the rows
// whose window ended more than an hour before. The timer does not keep the process alive.

export type ClientLimitFigures = {
  /** How many failed sign-ins a client may make within the window (CLIENT_MAX_FAILURES). */
  maxFailures: number;
  /** The window, in seconds (CLIENT_WINDOW_MINUTES × 60). */
  windowSeconds: number;
};

export type ClientLimit = {
  /** Takes one point for `client`; false when the client has reached the limit, and the attempt must be refused. */
  take(client: string): Promise<boolean>;
  /** Gives back the point an attempt took, when that attempt signed in; a failure is logged, not thrown. */
  giveBack(client: string): Promise<void>;
};

export const CLIENT_LIMIT_TABLE = "signin_client_limit";
const KEY_PREFIX = "signin";

export function createClientLimit(pool: pg.Pool, figures: ClientLimitFigures, log: Logger): ClientLimit {
  const limiter = new RateLimiterPostgres({
    storeClient: pool,
    tableName: CLIENT_LIMIT_TABLE,
    tableCreated: true,
    clearExpiredByTimeout: true,
    keyPrefix: KEY_PREFIX,
    points: figures.maxFailures,
    duration: figures.windowSeconds,
  });
  return {
    async take(client) {
      try {
        await limiter.consume(client, 1);
        return true;
      } catch (refusal) {
        // The library refuses with a RateLimiterRes; anything else is a failure of the store, and is not a refusal.
        // A failure of the store is thrown on, so the attempt ends on the generic error page: it is never taken as a
        // pass. A refusal is not logged: nothing about sign-in attempts is recorded beyond the account's own fields
        // (QR-08b).
        if (!(refusal instanceof RateLimiterRes)) throw refusal;
        return false;
      }
    },
    async giveBack(client) {
      // The sign-in is already recorded when this runs: a failure here costs the client one counted attempt, so it is
      // logged as an error and the sign-in goes on (A15).
      try {
        await limiter.reward(client, 1);
      } catch (e) {
        const { message, code } = e as { message?: string; code?: string };
        log.error({ error: message, code }, "the per-client sign-in limit could not give back a point after a sign-in");
      }
    },
  };
}
