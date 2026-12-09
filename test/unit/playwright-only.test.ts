import { describe, expect, it } from "vitest";

// Review finding #144, a neighbouring route the reviewer found: one spec with Playwright's `.only` (written so that
// lint misses it, `test['only']`) narrows the whole run to itself and passes. In CI both Playwright runs refuse it.

/** The config file's forbidOnly when it is loaded with CI set. */
async function forbidOnlyInCi(file: string): Promise<boolean | undefined> {
  const before = process.env.CI;
  process.env.CI = "true";
  try {
    return ((await import(`../../${file}?ci=${Date.now()}`)).default as { forbidOnly?: boolean }).forbidOnly;
  } finally {
    if (before === undefined) delete process.env.CI;
    else process.env.CI = before;
  }
}

describe("Playwright refuses a focused test in CI", () => {
  it("playwright.config.ts: forbidOnly is on when CI is set", async () => {
    expect(await forbidOnlyInCi("playwright.config.ts")).toBe(true);
  });

  it("playwright.checks.config.ts: forbidOnly is on when CI is set", async () => {
    expect(await forbidOnlyInCi("playwright.checks.config.ts")).toBe(true);
  });
});
