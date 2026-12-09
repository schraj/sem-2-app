import type { Driver } from '../drivers/driver';
import { test, expect, accounts, seminarFacts, fullDate, uniq, type SeedAccount, type SeedSeminar } from '../fixtures';

// F-03.01 Cancel by the link in the mail. The accounts and seminars each test uses are in e2e/seed.ts.
//
// Every test follows the cancel link its own confirmation mail gives and never builds one: the link's form differs
// between the applications (docs/differences.md rows 10 and 18). No test cancels after the seminar's date: the new
// application refuses that and legacy allows it (row 1), so S-03.01.05 is held by the work item, not here.

const s = seminarFacts;
const NOT_FOUND = 'This booking could not be found, or it has already been cancelled.';
const cancelled = (seminar: string) => `Your place at ${seminar} has been cancelled. Thank you for letting us know.`;

/** The number in "<n> left" (NaN when the places are not shown that way). */
const placesLeft = (places: string | undefined) => Number(/^(\d+) left$/.exec(places ?? '')?.[1]);

test.describe('[S-03.01.01] Who may cancel a booking', () => {
  test('S-03.01.01 #1: whoever opens the cancel link can cancel the booking without signing in', async ({ driver }) => {
    const seminar = s.copyrightForTeaching.title;
    const link = await bookAndReadLink(driver, accounts.fionaGrant, seminar, 'e03-anyone');
    await driver.signOut();

    await driver.openCancellation(link);
    expect(await driver.readSignInRequest()).toBeNull();
    expect((await driver.readPageFrame()).signedIn).toBe('');
    await driver.cancelBooking(link);
    expect(await driver.readMessages()).toEqual([cancelled(seminar)]);
  });

  test('S-03.01.01 #2: a member of staff signed in as someone else can cancel another person\'s booking', async ({ driver }) => {
    const seminar = s.openAccessPublishing.title;
    const link = await bookAndReadLink(driver, accounts.tomOkafor, seminar, 'e03-other');
    await driver.signOut();

    await driver.loginAs('Member of staff');
    await driver.cancelBooking(link);
    expect((await driver.readPageFrame()).signedIn).toBe(`Signed in as ${accounts.annaBerg.name}`);
    expect(await driver.readMessages()).toEqual([cancelled(seminar)]);
  });
});

test.describe('[S-03.01.02] Confirm before cancelling', () => {
  test('S-03.01.02 #1, #2, #3: opening the link asks about the booking by the booked name, the full date and the start time, and cancels nothing until "Yes, cancel my place" is used @smoke', async ({ driver }) => {
    const seminar = s.openAccessPublishing;
    const person = accounts.davidMills;
    const link = await bookAndReadLink(driver, person, seminar.title, 'e03-confirm');
    const before = await places(driver, seminar);

    await driver.openCancellation(link);
    const cancellation = await driver.readCancellation();
    expect(cancellation.question).toBe(
      `Cancel the place for ${person.name} at ${seminar.title} on ${fullDate(seminar)} at ${seminar.startTime}?`,
    );
    expect(cancellation.cancelControl).toBe('Yes, cancel my place');
    expect(await driver.readMessages()).toEqual([]);

    // Opening the link, even twice, cancelled nothing: the place still counts, and the link still asks.
    expect(await places(driver, seminar)).toBe(before);
    await driver.openCancellation(link);
    expect((await driver.readCancellation()).offersCancel).toBe(true);

    await driver.confirmCancellation();
    expect(await driver.readMessages()).toEqual([cancelled(seminar.title)]);
    expect(await places(driver, seminar)).toBe(before + 1);
  });
});

test.describe('[S-03.01.03] The booking is cancelled', () => {
  test('S-03.01.03 #2, #3, #4a: on confirming, the person is told the place is cancelled, no mail is sent, and the place stops counting at once @smoke', async ({ driver }) => {
    const seminar = s.openAccessPublishing;
    const link = await bookAndReadLink(driver, accounts.liWei, seminar.title, 'e03-cancel');
    const before = await places(driver, seminar);

    await driver.cancelBooking(link);
    expect(await driver.readMessages()).toEqual([cancelled(seminar.title)]);
    expect(await driver.readAnyMail()).toEqual([]);
    expect(await places(driver, seminar)).toBe(before + 1);
  });
});

test.describe('[S-03.01.04] Unknown or already cancelled booking', () => {
  test('S-03.01.04 #2, #3: a cancelled booking\'s link, opened again or confirmed a second time, gets the one message that does not say which case applies, and changes nothing', async ({ driver }) => {
    const seminar = s.copyrightForTeaching;
    const link = await bookAndReadLink(driver, accounts.priyaShah, seminar.title, 'e03-twice');
    const before = await places(driver, seminar);

    // Confirming a second time: the link was opened here while the booking was live, then cancelled in another tab.
    await driver.openCancellation(link);
    expect((await driver.readCancellation()).offersCancel).toBe(true);
    await driver.cancelBookingInAnotherTab(link);
    await driver.confirmCancellation();
    expect(await driver.readMessages()).toEqual([NOT_FOUND]);

    // Opening the link again.
    await driver.openCancellation(link);
    expect(await driver.readMessages()).toEqual([NOT_FOUND]);
    expect(await driver.readCancellation()).toEqual({ question: '', offersCancel: false, cancelControl: '' });

    // The booking was cancelled once: one place came free, and the second confirmation freed no other.
    expect(await places(driver, seminar)).toBe(before + 1);
  });
});

test.describe('[QR-13] Cancelling is idempotent', () => {
  test('QR-13: a second cancellation of a booking already cancelled changes nothing and shows "This booking could not be found, or it has already been cancelled."', async ({ driver }) => {
    const seminar = s.copyrightForTeaching;
    const link = await bookAndReadLink(driver, accounts.helenCho, seminar.title, 'e03-qr13');
    const before = await places(driver, seminar);

    await driver.cancelBooking(link);
    expect(await driver.readMessages()).toEqual([cancelled(seminar.title)]);
    expect(await places(driver, seminar)).toBe(before + 1);

    // Later, the same link again: nothing to confirm, the message, and no further place comes free.
    await driver.cancelBooking(link);
    expect(await driver.readMessages()).toEqual([NOT_FOUND]);
    expect(await places(driver, seminar)).toBe(before + 1);
  });
});

test.describe('[QR-23] A booking\'s cancel link', () => {
  test('QR-23: whoever holds the cancel link may cancel the booking without signing in', async ({ driver }) => {
    const seminar = s.copyrightForTeaching;
    const link = await bookAndReadLink(driver, accounts.davidMills, seminar.title, 'e03-qr23');
    const before = await places(driver, seminar);
    await driver.signOut();

    await driver.cancelBooking(link);
    expect(await driver.readSignInRequest()).toBeNull();
    expect((await driver.readPageFrame()).signedIn).toBe('');
    expect(await driver.readMessages()).toEqual([cancelled(seminar.title)]);
    expect(await places(driver, seminar)).toBe(before + 1);
  });
});

/** Signs in as the person, books a place on the seminar and returns the cancel link of the mail that confirms it. */
async function bookAndReadLink(driver: Driver, person: SeedAccount, seminar: string, prefix: string): Promise<string> {
  await driver.signIn(person.address, person.password);
  await driver.bookPlace(seminar, uniq(prefix));
  const links = (await driver.readMail(seminar, person.address)).map((mail) => mail.link);
  expect(links, 'one confirmation mail for the booking').toHaveLength(1);
  expect(links[0], 'the cancel link in the confirmation mail').toBeTruthy();
  return links[0] ?? '';
}

/** The places left on the seminar, as the list shows them now. */
async function places(driver: Driver, seminar: SeedSeminar): Promise<number> {
  await driver.openSeminarList();
  return placesLeft((await driver.readSeminarList()).find((row) => row.title === seminar.title)?.places);
}
