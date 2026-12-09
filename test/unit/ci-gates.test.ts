import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
// @ts-expect-error: a plain JavaScript module of the pipeline, without type declarations
import { e2ePlan, legacyPlan } from "../../ci/e2e-plan.mjs";

// This project's changes to the shipped pipeline (.claude/PROCESS-CHANGES.md): the whole legacy suite on every pull
// request and push to main, the hourly schedule only when main has moved, and the legacy job's verdict.
describe("ci/e2e-plan.mjs: when the legacy suite runs", () => {
  it("runs the whole legacy suite on every pull request and push with LEGACY_EVERY_PR", () => {
    expect(legacyPlan({ event: "pull_request", everyPr: true })).toEqual({ legacy: "all", specs: [] });
    expect(legacyPlan({ event: "push", everyPr: true })).toEqual({ legacy: "all", specs: [] });
    expect(legacyPlan({ event: "pull_request", changed: ["app/x.ts"] })).toEqual({ legacy: "none", specs: [] });
  });
  it("a scheduled run when main has not moved since the last passing one starts nothing", () => {
    const p = e2ePlan({ tiers: "on", event: "schedule", ref: "refs/heads/main", mainUnchanged: true, everyPr: true });
    expect(p).toMatchObject({ full: false, smoke: false, mainRed: false, legacy: "none", unchanged: true });
    const moved = e2ePlan({ tiers: "on", event: "schedule", ref: "refs/heads/main", mainUnchanged: false, everyPr: true });
    expect(moved).toMatchObject({ full: true, legacy: "all" });
  });
  it("the tiers still govern the new suite on a pull request", () => {
    expect(e2ePlan({ tiers: "on", event: "pull_request", everyPr: true, shards: 1, legacyShards: 1 })).toMatchObject({
      smoke: true,
      full: false,
      legacy: "all",
    });
  });
});

describe("ci/legacy-verdict.py: a legacy failure passes only as an approved difference", { timeout: 60_000 }, () => {
  // Each case starts `uv run`, which resolves the script's dependencies on a cold runner first (11.8 s once in CI):
  // the time limit is for that, not a retry.
  const run = (args: string[]) => {
    try {
      return { code: 0, out: execFileSync("uv", ["run", "--quiet", "ci/legacy-verdict.py", ...args], { encoding: "utf8", stdio: "pipe" }) };
    } catch (e) {
      const err = e as { status: number; stdout: string; stderr: string };
      return { code: err.status, out: err.stdout + err.stderr };
    }
  };
  it("fails on a failure with no exception, and on one excused by a kind that does not expect legacy to fail", () => {
    const r = run(["test/fixtures/legacy-verdict/junit-mixed.xml", "test/fixtures/legacy-verdict/exceptions.yaml"]);
    expect(r.code).toBe(1);
    expect(r.out).toContain("not excused: failed: a.spec.ts :: [S-1] Story › fails with no exception");
    expect(r.out).toContain("fails, excused only as legacy-only (exception kind legacy-only does not excuse a legacy failure)");
    expect(r.out).not.toContain("fails as a legacy bug");
    expect(r.out).not.toContain("fails as an approved change");
  });
  it("passes when every failure is one an approved exception expects", () => {
    const r = run(["test/fixtures/legacy-verdict/junit-excused.xml", "test/fixtures/legacy-verdict/exceptions.yaml"]);
    expect(r.code).toBe(0);
    expect(r.out).toContain("1 passed, 1 failed as an approved exception expects");
  });
  it("fails on a report with no test", () => {
    const r = run(["test/fixtures/legacy-verdict/junit-empty.xml"]);
    expect(r.code).toBe(1);
    expect(r.out).toContain("the report holds no test");
  });
  it("fails on a report whose tests were all skipped", () => {
    const r = run(["test/fixtures/legacy-verdict/junit-skipped.xml"]);
    expect(r.code).toBe(1);
    expect(r.out).toContain("not excused: skipped: a.spec.ts :: [S-1] Story › skipped one");
    expect(r.out).toContain("no test ran");
  });
  it("fails on a missing report", () => {
    const r = run(["test/fixtures/legacy-verdict/no-such-report.xml"]);
    expect(r.code).toBe(1);
    expect(r.out).toContain("no report at");
  });
});
