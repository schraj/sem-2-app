import { describe, expect, it } from "vitest";
import { HEALTH_PROBE } from "../../app/config.ts";
import { createHealth, healthAnswer } from "../../app/services/health.ts";

// A13: the health check's probe, with stand-in round trips and clock.

const ok = () => Promise.resolve();
const fails = () => Promise.reject(new Error("refused"));
const never = () => new Promise<void>(() => {});

describe("A13: the health check's answer", () => {
  it("A13: 200 ok only when both round trips succeeded; otherwise 503 naming each failure and nothing more", () => {
    expect(healthAnswer({ database: true, mailRelay: true })).toEqual({ status: 200, body: "ok" });
    expect(healthAnswer({ database: false, mailRelay: true })).toEqual({ status: 503, body: "unavailable: database" });
    expect(healthAnswer({ database: true, mailRelay: false })).toEqual({ status: 503, body: "unavailable: mail relay" });
    expect(healthAnswer({ database: false, mailRelay: false })).toEqual({ status: 503, body: "unavailable: database, mail relay" });
  });

  it("A13: the figures are fixed in the code's configuration: a few seconds at most", () => {
    expect(HEALTH_PROBE.timeLimitMs).toBeGreaterThan(0);
    expect(HEALTH_PROBE.timeLimitMs).toBeLessThanOrEqual(10_000);
    expect(HEALTH_PROBE.reuseMs).toBeGreaterThan(0);
    expect(HEALTH_PROBE.reuseMs).toBeLessThanOrEqual(10_000);
    // Nothing at run time can change them.
    expect(Object.isFrozen(HEALTH_PROBE)).toBe(true);
  });
});

describe("A13: the probe", () => {
  it("A13: a failing or late round trip counts as failed, each on its own", async () => {
    const figures = { timeLimitMs: 50, reuseMs: 0 };
    expect(await createHealth({ database: ok, mailRelay: ok }, figures).check()).toEqual({ database: true, mailRelay: true });
    expect(await createHealth({ database: fails, mailRelay: ok }, figures).check()).toEqual({ database: false, mailRelay: true });
    expect(await createHealth({ database: ok, mailRelay: never }, figures).check()).toEqual({ database: true, mailRelay: false });
    const thrower = () => {
      throw new Error("thrown at once");
    };
    expect(await createHealth({ database: thrower, mailRelay: thrower }, figures).check()).toEqual({ database: false, mailRelay: false });
  });

  it("A13: a probe that never ends is given up at the time limit", async () => {
    const began = performance.now();
    await createHealth({ database: never, mailRelay: never }, { timeLimitMs: 80, reuseMs: 0 }).check();
    const took = performance.now() - began;
    expect(took).toBeGreaterThanOrEqual(70);
    expect(took).toBeLessThan(1_000);
  });

  it("A13: callers that arrive while a probe runs share it: one probe at a time", async () => {
    let runs = 0;
    let finish!: () => void;
    const slow = () => {
      runs++;
      return new Promise<void>((r) => (finish = r));
    };
    const h = createHealth({ database: ok, mailRelay: slow }, { timeLimitMs: 1_000, reuseMs: 0 });
    const all = Promise.all(Array.from({ length: 10 }, () => h.check()));
    await new Promise((r) => setTimeout(r, 10));
    expect(runs).toBe(1);
    finish();
    expect((await all).every((r) => r.mailRelay)).toBe(true);
    expect(runs).toBe(1);
  });

  it("A13: the result is reused until the reuse time has passed, then a new probe runs", async () => {
    let now = 0;
    let runs = 0;
    const counted = () => {
      runs++;
      return Promise.resolve();
    };
    const h = createHealth({ database: counted, mailRelay: ok }, { timeLimitMs: 1_000, reuseMs: 5_000 }, () => now);
    await h.check();
    now = 4_999;
    await h.check();
    expect(runs).toBe(1);
    now = 5_000;
    await h.check();
    expect(runs).toBe(2);
  });

  it("A13: a failed result is reused the same way, so a failing relay is not called more often", async () => {
    let now = 0;
    let runs = 0;
    const failing = () => {
      runs++;
      return Promise.reject(new Error("down"));
    };
    const h = createHealth({ database: ok, mailRelay: failing }, { timeLimitMs: 1_000, reuseMs: 5_000 }, () => now);
    expect((await h.check()).mailRelay).toBe(false);
    now = 1_000;
    expect((await h.check()).mailRelay).toBe(false);
    expect(runs).toBe(1);
  });
});
