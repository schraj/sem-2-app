import type { Page } from '@playwright/test';
import type { Driver } from '../drivers/driver';

/**
 * Every page of the build scope, for the accessibility scan (accessibility.spec.ts). Add a page here in the pull
 * request that builds it. A page that shows different content in different states (an empty list, a form with
 * errors, a dialog open) is listed once per state, with `open` bringing it to that state.
 */
export type ScannedPage = {
  name: string;                                          // unique; it is the test's title
  path?: string;                                         // where to go, when a plain visit shows the page
  as?: string;                                           // the role to sign in as first (driver.loginAs)
  open?: (page: Page, driver: Driver) => Promise<void>;  // instead of `path`, when getting there takes steps
};

/** Fills in the sign-in form of the page now shown and submits it. */
async function submitSignIn(page: Page, address: string, password: string): Promise<void> {
  await page.getByLabel('Email address').fill(address);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForLoadState('load');
}

export const pages: ScannedPage[] = [
  { name: 'seminar list', path: '/' },
  { name: 'sign-in', path: '/sign-in' },
  {
    name: 'sign-in, refused',
    open: async (page) => {
      await page.goto('/sign-in');
      // An address no account has: the refusal changes no account.
      await submitSignIn(page, 'sem-2-checks-nobody@example.org', 'not-a-password');
    },
  },
  {
    name: 'seminar list, signed in',
    open: async (page, driver) => {
      const password = process.env.STAFF_PASSWORD;
      if (!password) throw new Error('setup: set STAFF_PASSWORD, the seeded member of staff\'s password');
      await page.goto('/sign-in');
      await submitSignIn(page, 'anna.berg@example.org', password);
      await driver.openSeminarList();
    },
  },
];
