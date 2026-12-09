import { sql } from "kysely";
import type { Transporter } from "nodemailer";
import { HEALTH_PROBE } from "../config.ts";
import type { Database } from "../db/index.ts";

// The health check (A13, QR-12): a real round trip to the database and one to the mail relay, each within a time
// limit. One probe runs at a time: a caller that arrives while one runs waits for it, and its result is given to every
// caller for a short time afterwards, so calling the check often cannot load the relay. The figures are HEALTH_PROBE
// (app/config.ts); nothing in a request changes them.

/** Which dependency answered: true when its round trip succeeded within the time limit. */
export type HealthResult = { database: boolean; mailRelay: boolean };

export type Health = { check(): Promise<HealthResult> };

type Probe = () => Promise<unknown>;

/** True when `probe` succeeds within `ms`; false when it fails or takes longer. */
async function within(probe: Probe, ms: number): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), ms);
  });
  try {
    return await Promise.race([
      Promise.resolve()
        .then(probe)
        .then(
          () => true,
          () => false,
        ),
      late,
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export function createHealth(
  probes: { database: Probe; mailRelay: Probe },
  figures: { timeLimitMs: number; reuseMs: number } = HEALTH_PROBE,
  clock: () => number = () => performance.now(),
): Health {
  let last: { at: number; result: HealthResult } | null = null;
  let running: Promise<HealthResult> | null = null;
  return {
    check() {
      if (last !== null && clock() - last.at < figures.reuseMs) return Promise.resolve(last.result);
      if (running !== null) return running;
      running = (async () => {
        const [database, mailRelay] = await Promise.all([
          within(probes.database, figures.timeLimitMs),
          within(probes.mailRelay, figures.timeLimitMs),
        ]);
        const result = { database, mailRelay };
        last = { at: clock(), result };
        return result;
      })().finally(() => {
        running = null;
      });
      return running;
    },
  };
}

/** The probes of this server's own database pool and mail relay. */
export function serverProbes(db: Database, relay: Transporter) {
  return {
    database: () => sql`SELECT 1`.execute(db),
    mailRelay: () => relay.verify(),
  };
}

/** The health check's answer: 200 "ok", or 503 naming each dependency that failed and nothing more. */
export function healthAnswer(result: HealthResult): { status: number; body: string } {
  const failed = [...(result.database ? [] : ["database"]), ...(result.mailRelay ? [] : ["mail relay"])];
  return failed.length === 0 ? { status: 200, body: "ok" } : { status: 503, body: `unavailable: ${failed.join(", ")}` };
}
