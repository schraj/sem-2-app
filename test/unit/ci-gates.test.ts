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

// Review findings #144 and #147: what decides what the checks prove (the tests, the settings and scripts that run
// them, the E2E fixtures and drivers) is judged by the reviewer, not only by the author of the change.
describe("ci/merge-check.mjs rule 5: a change that could weaken the checks needs the reviewer's approval", async () => {
  // @ts-expect-error: a plain JavaScript module of the pipeline, without type declarations
  const { needsReviewerApproval, changesOf } = await import("../../ci/merge-check.mjs");
  const changed = (filename: string, status = "modified") => ({ filename, status });

  it("the gates and the two reviewed lists, as before", () => {
    for (const f of [".github/workflows/ci.yml", "ci/merge-check.mjs", ".agentic/VERSION", "e2e/lint/rules.ts", "e2e/parity-exceptions.yaml", "e2e/pending-allowed.yaml"]) {
      expect(needsReviewerApproval([changed(f)]), f).toBe(true);
    }
  });

  it("the settings and scripts that choose and run the tests, whatever the change", () => {
    for (const f of ["package.json", "package-lock.json", "vitest.config.ts", "playwright.config.ts", "playwright.checks.config.ts", "eslint.config.js", "tsconfig.json", "e2e/fixtures.ts", "e2e/targets.json", "e2e/drivers/new.ts", "e2e/checks/pages.ts"]) {
      expect(needsReviewerApproval([changed(f)]), f).toBe(true);
      expect(needsReviewerApproval([changed(f, "added")]), `${f} added`).toBe(true);
    }
  });

  it("a test that exists is changed, renamed or removed", () => {
    for (const status of ["modified", "renamed", "removed", "changed"]) {
      for (const f of ["test/integration/sign-in.test.ts", "test/routes/book.test.tsx", "e2e/specs/sign-in.spec.ts", "e2e/pending/x.spec.ts"]) {
        expect(needsReviewerApproval([changed("app/routes/book.tsx"), changed(f, status)]), `${f} ${status}`).toBe(true);
      }
    }
  });

  it("a new file under e2e/: one new spec with Playwright's .only would narrow the whole run to itself", () => {
    for (const status of ["added", "copied"]) {
      for (const f of ["e2e/specs/new.spec.ts", "e2e/pending/new.spec.ts", "e2e/new-helper.ts"]) {
        expect(needsReviewerApproval([changed(f, status)]), `${f} ${status}`).toBe(true);
      }
    }
  });

  it("a test moved out of the tests' folders counts as removed", () => {
    const moved = changesOf([{ filename: "docs/old.test.ts", status: "renamed", previous_filename: "test/unit/old.test.ts" }]);
    expect(needsReviewerApproval(moved)).toBe(true);
    expect(needsReviewerApproval(changesOf([{ filename: "docs/b.md", status: "renamed", previous_filename: "docs/a.md" }]))).toBe(false);
  });

  it("not for a new test file under test/, or for application code and documents alone", () => {
    expect(needsReviewerApproval([changed("test/unit/new-rule.test.ts", "added"), changed("test/integration/new.test.ts", "copied")])).toBe(false);
    expect(needsReviewerApproval([changed("app/routes/book.tsx"), changed("docs/trace.md"), changed("db/migrations/0002_x.ts", "added")])).toBe(false);
  });
});
