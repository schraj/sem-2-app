import { defineConfig } from '@playwright/test';
import { readFileSync } from 'fs';
import { launchOptions } from './e2e/browser';

// Checks of the new application alone (e2e/checks/): they are not part of the comparison with the baseline, so they
// have their own configuration and write no report the comparison reads. Run: npx playwright test -c playwright.checks.config.ts
type Target = { baseURL: string; baseURLEnv?: string; mailURL?: string; mailURLEnv?: string; driver?: string; ignoreHTTPSErrors?: boolean; accounts?: Record<string, unknown> };
const cfg = JSON.parse(readFileSync('e2e/targets.json', 'utf8')) as { baseline: string; targets: Record<string, Target> };
const name = process.env.E2E_CHECKS_TARGET || 'new';
const t = cfg.targets[name];
if (!t) throw new Error(`no target "${name}" in e2e/targets.json (set E2E_CHECKS_TARGET)`);

export default defineConfig({
  testDir: 'e2e/checks',
  workers: 1,
  retries: 0,
  forbidOnly: !!process.env.CI,   // in CI a focused test (`.only`) fails the run instead of narrowing it to itself
  timeout: 60_000,
  use: { trace: 'retain-on-failure', screenshot: 'only-on-failure', launchOptions },
  projects: [{
    name,
    use: { baseURL: (t.baseURLEnv && process.env[t.baseURLEnv]) || t.baseURL, ignoreHTTPSErrors: !!t.ignoreHTTPSErrors },
    metadata: { driver: t.driver ?? name, accounts: t.accounts ?? {}, mailURL: (t.mailURLEnv && process.env[t.mailURLEnv]) || t.mailURL },
  }],
});
