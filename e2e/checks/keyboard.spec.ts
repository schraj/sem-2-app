import type { Locator, Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { accounts, seminars } from '../seed';
import { settleFromNow } from '../drivers/settle';

// QR-24: every control can be reached and used from the keyboard. These walks do the member of staff's work with the
// keyboard alone: Tab moves the focus, Enter follows a link or sends a form, Space presses a button. They run after
// the suite, on its data (the allocation table in e2e/seed.ts).

/** Presses Tab until the control has the focus; fails when it is never reached. */
async function tabTo(page: Page, control: Locator, what: string): Promise<void> {
  await expect(control, `${what} is on the page`).toHaveCount(1);
  for (let i = 0; i < 60; i += 1) {
    await page.keyboard.press('Tab');
    if (await control.evaluate((el) => el === document.activeElement)) return;
  }
  throw new Error(`${what} could not be reached with Tab`);
}

const main = (page: Page) => page.locator('main');

/** Presses a key that leads to another page (a link followed, a form sent) and waits for that page. */
async function pressToGo(page: Page, key: string): Promise<void> {
  const navigated = page.waitForEvent('framenavigated', { predicate: (frame) => frame === page.mainFrame() });
  await page.keyboard.press(key);
  await navigated;
  await settleFromNow(page);
}

test('QR-24: signing in, booking a place and signing out can be done from the keyboard alone', async ({ page, driver }) => {
  // Fiona Grant holds no live place on Copyright for Teaching after the suite, and no later check books it for her.
  const { address, password, name } = accounts.fionaGrant;
  await page.goto('/');
  await tabTo(page, page.locator('body > header').getByRole('link', { name: 'Sign in', exact: true }), 'the Sign in link');
  await pressToGo(page, 'Enter');
  await tabTo(page, page.getByLabel('Email address'), 'the address field');
  await page.keyboard.type(address);
  await tabTo(page, page.getByLabel('Password'), 'the password field');
  await page.keyboard.type(password);
  await pressToGo(page, 'Enter');
  expect((await driver.readPageFrame()).signedIn).toContain(name);

  const title = seminars.copyrightForTeaching;
  await tabTo(page, main(page).getByRole('link', { name: `Sign up for ${title}`, exact: true }), 'the seminar\'s sign-up link');
  await pressToGo(page, 'Enter');
  await tabTo(page, page.getByLabel('Dietary needs (optional)', { exact: true }), 'the dietary needs field');
  await page.keyboard.type('sem-2-checks-keys');
  await tabTo(page, main(page).getByRole('button', { name: 'Sign up', exact: true }), 'the Sign up button');
  await pressToGo(page, 'Space');
  expect((await driver.readMessages())[0] ?? '').toMatch(/^Thank you, your place is booked\./);

  await tabTo(page, page.locator('body > header').getByRole('button', { name: 'Sign out', exact: true }), 'the Sign out button');
  await pressToGo(page, 'Enter');
  expect((await driver.readPageFrame()).signedIn).toBe('');
});

test('QR-24: cancelling a booking by the link in its mail can be done from the keyboard alone', async ({ page, driver }) => {
  // Set-up through the pages: Jamal Reid books Copyright for Teaching (cancelled again by every check that books it).
  const link = await driver.givenBooking(accounts.jamalReid, seminars.copyrightForTeaching, 'sem-2-checks-keys');
  await page.goto(link);
  await tabTo(page, main(page).getByRole('button', { name: 'Yes, cancel my place', exact: true }), 'the cancel button');
  await pressToGo(page, 'Space');
  expect((await driver.readMessages())[0] ?? '').toContain('cancelled');
  expect((await driver.readCancellation()).offersCancel).toBe(false);
});
