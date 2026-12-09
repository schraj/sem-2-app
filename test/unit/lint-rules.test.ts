import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

// Each lint rule that holds a statement is shown to fail on a file that breaks it, and to pass on one that keeps it.
const eslint = new ESLint();
async function ruleIds(code: string, filePath: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? []).map((m) => `${m.ruleId}: ${m.message}`);
}

describe("A1: the domain's boundary and purity (lint)", () => {
  const domain = "app/domain/fixture.ts";
  it.each([
    ["a package", 'import { z } from "zod";\nexport const x = z;\n'],
    ["code outside the domain", 'import { createDb } from "../db/index.ts";\nexport const x = createDb;\n'],
    ["a platform module", 'import fs from "node:fs";\nexport const x = fs;\n'],
    ["the clock (Temporal.Now)", "export const now = () => Temporal.Now.instant();\n"],
    ["the clock (Date.now)", "export const now = () => Date.now();\n"],
    ["the clock (new Date)", "export const now = () => new Date();\n"],
    ["the environment", "export const x = () => process.env.X;\n"],
    ["the network", 'export const x = () => fetch("http://x");\n'],
    ["the console", 'export const x = () => console.log("x");\n'],
  ])("A1: domain code that uses %s fails the lint", async (_, code) => {
    expect(await ruleIds(code, domain)).not.toEqual([]);
  });
  it("A1: domain code that imports other domain code and takes the moment as a parameter passes", async () => {
    const code = 'import { pageTitle } from "./wording.ts";\nexport const f = (now: Temporal.Instant) => pageTitle(now.toString(), "x");\n';
    expect(await ruleIds(code, domain)).toEqual([]);
  });
  it("A1: the same imports outside the domain are allowed", async () => {
    expect(await ruleIds('import { z } from "zod";\nexport const x = z;\n', "app/services/fixture.ts")).toEqual([]);
  });
});

describe("A16: no date written from the platform's locale data (lint)", () => {
  it.each([
    ["toLocaleDateString", "export const f = (d: Date) => d.toLocaleDateString('en-GB');\n"],
    ["toLocaleString", "export const f = (d: Temporal.PlainDate) => d.toLocaleString('en-GB');\n"],
    ["Intl.DateTimeFormat", "export const f = () => new Intl.DateTimeFormat('en-GB');\n"],
  ])("A16: %s in the application fails the lint", async (_, code) => {
    expect(await ruleIds(code, "app/routes/fixture.tsx")).not.toEqual([]);
    expect(await ruleIds(code, "app/domain/fixture.ts")).not.toEqual([]);
  });
});
