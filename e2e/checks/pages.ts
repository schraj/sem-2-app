import type { Page } from '@playwright/test';
import type { Driver } from '../drivers/driver';
import { accounts, seminars } from '../seed';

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

/** The seminars the member of staff holds no place on, for the booked state: one for each check that opens it. */
const toBook: string[] = [seminars.copyrightForTeaching, seminars.openAccessPublishing];

/**
 * The cancel page's states are reached by booking through the pages and following the confirmation mail's link
 * (driver.givenBooking), as Jamal Reid, whom no test of the suite books with (the allocation table in e2e/seed.ts). The
 * question leaves the booking live, so each check that opens it books a seminar of its own; cancelled and not found
 * cancel the booking they made, so they can book the same seminar each time.
 */
const toAsk: string[] = [seminars.statisticsRefresher, seminars.openAccessPublishing];
const cancelledHere = seminars.copyrightForTeaching;

/** Books a place as Jamal Reid and cancels it by the mail's link; the page then says it is cancelled. */
async function bookAndCancel(driver: Driver, dietary: string): Promise<string> {
  const link = await driver.givenBooking(accounts.jamalReid, cancelledHere, dietary);
  await driver.cancelBooking(link);
  const said = await driver.readMessages();
  if (!said[0]?.startsWith('Your place at ')) throw new Error(`setup: the cancelled state was not reached: ${JSON.stringify(said)}`);
  return link;
}

export const pages: ScannedPage[] = [
  // The list with seminars (the seed's). Its other state, no seminars, cannot be reached here: the seed always has
  // seminars to come, and no test-only route removes them; its markup (a heading and a paragraph) is rendered by
  // test/routes/list.test.tsx.
  { name: 'seminar list', path: '/' },
  { name: 'sign-in', path: '/sign-in' },
  {
    name: 'sign-in, refused',
    // An address no account has: the refusal changes no account.
    open: async (_page, driver) => driver.signIn('sem-2-checks-nobody@example.org', 'not-a-password'),
  },
  { name: 'seminar list, signed in', path: '/', as: 'Member of staff' },
  // The booking page in each of its states. These checks run after the suite, on its data; each state changes only
  // what the suite no longer reads.
  {
    name: 'booking, open',
    as: 'Member of staff',
    open: async (_page, driver) => driver.openBooking(seminars.copyrightForTeaching),
  },
  {
    name: 'booking, closed',
    as: 'Member of staff',
    // Dated today: always closed.
    open: async (_page, driver) => driver.openBooking(seminars.researchDataManagement),
  },
  {
    name: 'booking, full',
    // Another member of staff, who holds no place on it: the seed fills it to its capacity, so the booking is refused
    // and nothing is stored (Anna Berg holds a place on it and would be told so instead).
    open: async (_page, driver) => {
      await driver.signIn(accounts.fionaGrant.address, accounts.fionaGrant.password);
      await driver.bookPlace(seminars.ethicsInFieldwork, 'sem-2-checks-full');
    },
  },
  {
    name: 'booking, booked',
    as: 'Member of staff',
    // Each check that opens this state books a seminar of its own, so that each sees a booking made, not a refusal.
    open: async (_page, driver) => {
      await driver.bookPlace(toBook.shift() ?? seminars.statisticsRefresher, 'sem-2-checks-booked');
      const said = await driver.readMessages();
      if (!said[0]?.startsWith('Thank you, your place is booked.')) throw new Error(`setup: the booked state was not reached: ${JSON.stringify(said)}`);
    },
  },
  // The cancel page in each of its states (S-03.01), reached by the link of a booking's confirmation mail.
  {
    name: 'cancel, question',
    open: async (_page, driver) => {
      const seminar = toAsk.shift();
      if (!seminar) throw new Error('setup: no seminar left for the cancel question: add one to toAsk');
      const link = await driver.givenBooking(accounts.jamalReid, seminar, 'sem-2-checks-ask');
      await driver.openCancellation(link);
      if (!(await driver.readCancellation()).offersCancel) throw new Error('setup: the cancel question was not reached');
    },
  },
  {
    name: 'cancel, cancelled',
    open: async (_page, driver) => {
      await bookAndCancel(driver, 'sem-2-checks-cancelled');
    },
  },
  {
    name: 'cancel, not found',
    // The link of a booking already cancelled.
    open: async (_page, driver) => {
      const link = await bookAndCancel(driver, 'sem-2-checks-not-found');
      await driver.openCancellation(link);
      const said = await driver.readMessages();
      if (said.length !== 1 || (await driver.readCancellation()).offersCancel) {
        throw new Error(`setup: the not-found state was not reached: ${JSON.stringify(said)}`);
      }
    },
  },
  // The not-found page (status 404): the scans do not check the status, so a plain visit shows it.
  { name: 'not found', path: '/no-such-page' },
  // Legacy's old cancel address: the not-found page with the words for a booking that cannot be found (DR-13).
  { name: 'old cancel address', path: '/cancel.php?id=1' },
];
