import { readFileSync } from "node:fs";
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
  it("fails the shipped retry setting when it is not zero", async () => {
    const code = readFileSync("playwright.config.ts", "utf8").replace("retries: 0,", "retries: 1,");
    const [r] = await eslint.lintText(code, { filePath: "playwright.config.ts" });
    expect((r?.messages ?? []).map((m) => m.message).some((m) => m.includes("(E2E-1)"))).toBe(true);
  });
});
