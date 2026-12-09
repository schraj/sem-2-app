import { test as base, expect } from '@playwright/test';
import type { Account, Driver, TargetInfo } from './drivers/driver';
import { drivers } from './drivers';
import { isOutsideHost } from './browser';

type Meta = { driver: string; accounts: Record<string, Account>; mailURL?: string };

export const test = base.extend<{ driver: Driver; outsideHostCheck: void }>({
  // Fails the test when its page asked for an address on another host (the launch rule blocks it; this says so).
  outsideHostCheck: [
    async ({ context }, use) => {
      const outside: string[] = [];
      context.on('request', (r) => {
        if (isOutsideHost(r.url())) outside.push(r.url());
      });
      await use();
      expect(outside, 'requests to hosts other than this machine').toEqual([]);
    },
    { auto: true },
  ],
  // `driver` is the current target's implementation of the shared Driver interface.
  driver: async ({ page }, use, testInfo) => {
    const meta = testInfo.project.metadata as Meta;
    const Impl = drivers[meta.driver];
    if (!Impl) throw new Error(`no driver "${meta.driver}" in e2e/drivers/index.ts`);
    const target: TargetInfo = { accounts: meta.accounts, mailURL: meta.mailURL };
    await use(new Impl(page, target));
  },
});
export { expect };
// The seed both targets restore (e2e/seed.ts): specs name accounts and seminars only through these.
export { accounts, seminars, seminarFacts, shortDate, fullDate, type SeedAccount, type SeedSeminar } from './seed';

let n = 0;
/**
 * A name no other test, worker, shard or run uses, for data a test creates. The random part matters: the time and a
 * counter alone repeat across workers and shards started in the same millisecond. Every name starts with `sem-2-`,
 * the prefix of this suite's data on a shared legacy copy.
 */
export const uniq = (prefix: string) =>
  `sem-2-${prefix}-${Date.now().toString(36)}${(n++).toString(36)}${Math.random().toString(36).slice(2, 7)}`;
