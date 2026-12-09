import { describe, expect, it } from "vitest";
import { judgeAttempt, type FailureRecord } from "../../app/domain/sign-in.ts";

// A3: the sign-in rule over plain values, with legacy's figures (5 wrong passwords, 15 minutes) unless a test says
// otherwise.
const limits = { maxFailures: 5, lockMinutes: 15 };
const now = Temporal.Instant.from("2026-12-08T12:00:00Z");
const ago = (minutes: number, seconds = 0) => now.subtract({ minutes, seconds });
const record = (failedCount: number, lastFailedAt: Temporal.Instant | null): FailureRecord => ({ failedCount, lastFailedAt });

describe("A3: the sign-in judgement", () => {
  it("A3: an account with no wrong passwords is checked, and a wrong password would count 1", () => {
    expect(judgeAttempt(record(0, null), now, limits)).toEqual({
      kind: "check",
      ifWrong: { failedCount: 1, lastFailedAt: now },
      ifRight: { failedCount: 0, lastFailedAt: null },
    });
  });

  it("A3: below the limit, a wrong password within the window adds one to the count", () => {
    const j = judgeAttempt(record(4, ago(1)), now, limits);
    expect(j).toEqual({ kind: "check", ifWrong: { failedCount: 5, lastFailedAt: now }, ifRight: { failedCount: 0, lastFailedAt: ago(1) } });
  });

  it("A3: QR-01: at the limit, a last wrong password 14:59 old locks the account: refused without a check", () => {
    expect(judgeAttempt(record(5, ago(14, 59)), now, limits)).toEqual({ kind: "locked" });
  });

  it("A3: QR-01: at the limit, a last wrong password 15:00 old no longer locks: the password is checked", () => {
    expect(judgeAttempt(record(5, ago(15)), now, limits).kind).toBe("check");
  });

  it("A3: QR-01: one nanosecond before 15:00 the account is still locked", () => {
    expect(judgeAttempt(record(5, now.subtract({ minutes: 15 }).add({ nanoseconds: 1 })), now, limits)).toEqual({ kind: "locked" });
  });

  it("A3: a wrong password older than the window starts the count again at 1", () => {
    const j = judgeAttempt(record(7, ago(15)), now, limits);
    expect(j.kind === "check" && j.ifWrong).toEqual({ failedCount: 1, lastFailedAt: now });
    const k = judgeAttempt(record(3, ago(60 * 24 * 3)), now, limits);
    expect(k.kind === "check" && k.ifWrong).toEqual({ failedCount: 1, lastFailedAt: now });
  });

  it("A3: a right password sets the count to 0 and keeps the moment of the last wrong password", () => {
    const j = judgeAttempt(record(3, ago(2)), now, limits);
    expect(j.kind === "check" && j.ifRight).toEqual({ failedCount: 0, lastFailedAt: ago(2) });
  });

  it("A3: above the limit within the window the account stays locked", () => {
    expect(judgeAttempt(record(9, ago(0, 1)), now, limits)).toEqual({ kind: "locked" });
  });

  it("A3: the figures are the configured ones, not fixed in the rule", () => {
    const strict = { maxFailures: 2, lockMinutes: 1 };
    expect(judgeAttempt(record(2, ago(0, 59)), now, strict)).toEqual({ kind: "locked" });
    expect(judgeAttempt(record(2, ago(1)), now, strict).kind).toBe("check");
    expect(judgeAttempt(record(1, ago(0, 1)), now, strict).kind).toBe("check");
  });

  it("A3: a count at the limit with no moment recorded does not lock", () => {
    expect(judgeAttempt(record(5, null), now, limits).kind).toBe("check");
  });
});
