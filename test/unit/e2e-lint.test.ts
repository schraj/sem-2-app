import { readdirSync, readFileSync } from "node:fs";
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

// The suite's lint check (e2e/lint/README.md): each fixture breaks one rule and is linted as the file it stands for.
const eslint = new ESLint({ overrideConfigFile: "e2e/lint/eslint.config.js" });
async function messages(fixture: string, asPath: string): Promise<string[]> {
  const code = readFileSync(`e2e/lint/fixtures/${fixture}`, "utf8");
  const [r] = await eslint.lintText(code, { filePath: asPath });
  return (r?.messages ?? []).map((m) => m.message);
}

it.each([
  ["retries.spec.ts", "e2e/specs/x/retries.spec.ts", "E2E-1"],
  ["to-pass.spec.ts", "e2e/specs/x/to-pass.spec.ts", "E2E-1"],
  ["poll.spec.ts", "e2e/pending/x/poll.spec.ts", "E2E-1"],
  ["route.driver.ts", "e2e/drivers/route.ts", "E2E-2"],
  ["test-route-read.driver.ts", "e2e/drivers/read.ts", "E2E-3"],
  ["timeout.driver.ts", "e2e/drivers/timeout.ts", "E2E-5"],
  ["expect.driver.ts", "e2e/drivers/expect.ts", "E2E-6"],
  ["describe-name.spec.ts", "e2e/specs/x/describe-name.spec.ts", "E2E-4"],
  ["test-name.spec.ts", "e2e/specs/x/test-name.spec.ts", "E2E-4"],
  ["page.spec.ts", "e2e/specs/x/page.spec.ts", "E2E-7"],
  ["branch.spec.ts", "e2e/specs/x/branch.spec.ts", "E2E-8"],
  ["skip.spec.ts", "e2e/pending/x/skip.spec.ts", "E2E-9"],
  ["test-route-const.driver.ts", "e2e/drivers/const.ts", "E2E-3"],
  ["test-route-arrow.driver.ts", "e2e/drivers/arrow.ts", "E2E-3"],
  ["test-route-function.driver.ts", "e2e/drivers/function.ts", "E2E-3"],
  ["test-route-concat.driver.ts", "e2e/drivers/concat.ts", "E2E-3"],
  ["sleep-promise.spec.ts", "e2e/specs/x/sleep-promise.spec.ts", "E2E-5"],
  ["sleep-timers.driver.ts", "e2e/drivers/sleep.ts", "E2E-5"],
  ["describe-skip.spec.ts", "e2e/specs/x/describe-skip.spec.ts", "E2E-9"],
  ["describe-only.spec.ts", "e2e/specs/x/describe-only.spec.ts", "E2E-9"],
  ["testinfo-skip.spec.ts", "e2e/specs/x/testinfo-skip.spec.ts", "E2E-9"],
  ["info-skip.spec.ts", "e2e/specs/x/info-skip.spec.ts", "E2E-9"],
  ["describe-serial-name.spec.ts", "e2e/specs/x/describe-serial-name.spec.ts", "E2E-4"],
  ["playwright-import.spec.ts", "e2e/specs/x/playwright-import.spec.ts", "E2E-7"],
  ["fixture-arg.spec.ts", "e2e/specs/x/fixture-arg.spec.ts", "E2E-7"],
  ["fixture-rest.spec.ts", "e2e/specs/x/fixture-rest.spec.ts", "E2E-7"],
  ["info-project.spec.ts", "e2e/specs/x/info-project.spec.ts", "E2E-8"],
  ["process-env.spec.ts", "e2e/specs/x/process-env.spec.ts", "E2E-8"],
  ["expect-namespace.driver.ts", "e2e/drivers/expect-namespace.ts", "E2E-6"],
  ["node-assert.driver.ts", "e2e/drivers/node-assert.ts", "E2E-6"],
])("e2e lint fails a fixture[%s]", async (fixture, asPath, rule) => {
  const found = await messages(fixture, asPath);
  expect(found.some((m) => m.includes(`(${rule})`)), `${fixture}: ${found.join(" | ")}`).toBe(true);
});

describe("the suite's lint check (e2e/lint)", () => {
  it("passes a conforming spec and a setup action that uses a test-only route", async () => {
    expect(await messages("good.spec.ts", "e2e/specs/x/good.spec.ts")).toEqual([]);
    expect(await messages("test-route-given.driver.ts", "e2e/drivers/given.ts")).toEqual([]);
  });
  it("allows the one shared quiet window in settle.ts, and nowhere else", async () => {
    const code = readFileSync("e2e/drivers/settle.ts", "utf8");
    const [inSettle] = await eslint.lintText(code, { filePath: "e2e/drivers/settle.ts" });
    expect(inSettle?.messages ?? []).toEqual([]);
    const [elsewhere] = await eslint.lintText(code, { filePath: "e2e/drivers/other.ts" });
    expect((elsewhere?.messages ?? []).map((m) => m.message).some((m) => m.includes("(E2E-5)"))).toBe(true);
  });
  it("lints the suite as it is, with nothing to report", async () => {
    const results = await eslint.lintFiles(["e2e/**/*.ts", "playwright*.config.ts"]);
    const found = results.flatMap((r) => r.messages.map((m) => `${r.filePath}:${m.line} ${m.message}`));
    expect(found).toEqual([]);
  });
  it("finds no --retries flag in the package scripts or the workflows", () => {
    const files = ["package.json", ...readdirSync(".github/workflows").map((f) => `.github/workflows/${f}`)];
    const flagged = files.filter((f) => /--retries(?:[= ]+)(?!0\b)/.test(readFileSync(f, "utf8")));
    expect(flagged).toEqual([]);
    expect(/--retries(?:[= ]+)(?!0\b)/.test('"e2e": "playwright test --retries=2"')).toBe(true);
  });
  it("fails the shipped retry setting when it is not zero", async () => {
    const code = readFileSync("playwright.config.ts", "utf8").replace("retries: 0,", "retries: 1,");
    const [r] = await eslint.lintText(code, { filePath: "playwright.config.ts" });
    expect((r?.messages ?? []).map((m) => m.message).some((m) => m.includes("(E2E-1)"))).toBe(true);
  });
});
