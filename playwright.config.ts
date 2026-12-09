import { defineConfig } from '@playwright/test';
import { readFileSync } from 'fs';
import { launchOptions } from './e2e/browser';

// One project per target in e2e/targets.json; every spec runs against each of them.
type Target = { baseURL: string; baseURLEnv?: string; mailURL?: string; mailURLEnv?: string; driver?: string; ignoreHTTPSErrors?: boolean; accounts?: Record<string, unknown> };
const cfg = JSON.parse(readFileSync('e2e/targets.json', 'utf8')) as { baseline: string; targets: Record<string, Target> };

// E2E_PENDING=1 also runs e2e/pending/ (specs proven on the baseline whose stories the new system doesn't implement yet).
const pending = !!process.env.E2E_PENDING;

export default defineConfig({
  // One test folder in both modes, so a test has the same full title ("specs/…" or "pending/…") in every run and the
  // comparison pairs the legacy and new results.
  testDir: 'e2e',
  testMatch: pending ? ['specs/**/*.spec.ts', 'pending/**/*.spec.ts'] : ['specs/**/*.spec.ts'],
  workers: 1,      // one worker per job; the suite is split across CI jobs (shards), each with its own app and data
  retries: 0,      // a retry would hide the flakiness that makes parity results meaningless
  forbidOnly: !!process.env.CI,   // in CI a focused test (`.only`) fails the run instead of narrowing it to itself
  timeout: 60_000,
  use: { trace: 'retain-on-failure', screenshot: 'only-on-failure', launchOptions },
  projects: Object.entries(cfg.targets).map(([name, t]) => ({
    name,
    // baseURLEnv: the same target can live at a different address per environment (a dev VM locally, the CI runner)
    use: { baseURL: (t.baseURLEnv && process.env[t.baseURLEnv]) || t.baseURL, ignoreHTTPSErrors: !!t.ignoreHTTPSErrors },
    metadata: { driver: t.driver ?? name, accounts: t.accounts ?? {}, mailURL: (t.mailURLEnv && process.env[t.mailURLEnv]) || t.mailURL },
  })),
});
