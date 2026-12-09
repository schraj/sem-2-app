import { test, expect, accounts, seminarFacts, isoDate, uniq } from '../fixtures';

// F-02.01 See the coming seminars. The accounts and seminars each test uses are in e2e/seed.ts.

const s = seminarFacts;

/**
 * The seed's seminars dated today or later. The seminars 2 and 14 days ago are not listed. The order of two seminars on
 * the same day (S-02.01.01 #3b, `leave`) is not compared: only that the dates never go back.
 */
const COMING = [
  s.researchDataManagement,
  s.presentingWithConfidence,
  s.copyrightForTeaching,
  s.ethicsInFieldwork,
  s.statisticsRefresher,
  s.openAccessPublishing,
];

/** The number in "<n> left" (NaN when the places are not shown that way). */
const placesLeft = (places: string | undefined) => Number(/^(\d+) left$/.exec(places ?? '')?.[1]);

const byTitle = <T extends { title: string }>(rows: T[]) => [...rows].sort((a, b) => (a.title < b.title ? -1 : a.title > b.title ? 1 : 0));

test.describe('[S-02.01.01] Which seminars are listed, and in what order', () => {
  test('S-02.01.01 #1, #2, #3a, #4: every seminar from today on is listed, today\'s included, in date order, to visitors and members of staff alike @smoke', async ({ driver }) => {
    await driver.openSeminarList();
    const forVisitor = await driver.readSeminarList();
    expect(forVisitor.map((row) => row.title).sort()).toEqual(COMING.map((seminar) => seminar.title).sort());
    // #3a: the dates shown never go back (the order within one day is not compared).
    expect(forVisitor.map((row) => row.date)).toEqual(COMING.map(isoDate).sort());

    await driver.signIn(accounts.priyaShah.address, accounts.priyaShah.password);
    await driver.openSeminarList();
    expect((await driver.readPageFrame()).signedIn).toBe(`Signed in as ${accounts.priyaShah.name}`);
    expect(await driver.readSeminarList()).toEqual(forVisitor);
  });
});

test.describe('[S-02.01.02] Details of each seminar on the list', () => {
  test('S-02.01.02 #1a, #2: each seminar shows its date, its start time as stored, its title and its room', async ({ driver }) => {
    await driver.openSeminarList();
    const rows = (await driver.readSeminarList()).map(({ date, time, title, room }) => ({ date, time, title, room }));
    expect(byTitle(rows)).toEqual(
      byTitle(COMING.map((seminar) => ({ date: isoDate(seminar), time: seminar.startTime, title: seminar.title, room: seminar.room }))),
    );
  });
});

test.describe('[S-02.01.03] Places left or Full', () => {
  test('S-02.01.03 #2, #3: the places left are the capacity less the places taken, and "Full" once the places taken reach the capacity or pass it', async ({ driver }) => {
    const places = async (title: string) => {
      await driver.openSeminarList();
      return (await driver.readSeminarList()).find((row) => row.title === title)?.places;
    };
    // Seminars no test books on (e2e/seed.ts).
    const today = s.researchDataManagement;
    expect(await places(today.title)).toBe(`${today.capacity - today.liveBookings} left`);
    expect(await places(s.presentingWithConfidence.title)).toBe(`${s.presentingWithConfidence.capacity} left`);
    // As many places taken as the capacity, or one more when another test has already made it so.
    expect(await places(s.ethicsInFieldwork.title)).toBe('Full');
    // More places taken than the capacity: still "Full", never a negative number.
    await driver.givenSeminarOverCapacity(s.ethicsInFieldwork.title, accounts.helenCho);
    expect(await places(s.ethicsInFieldwork.title)).toBe('Full');
  });

  test('S-02.01.03 #1, #4a: only bookings that are not cancelled take a place, and a cancelled booking frees its place at once', async ({ driver }) => {
    const seminar = s.copyrightForTeaching.title;
    const { address, password } = accounts.liWei;
    const places = async () => {
      await driver.openSeminarList();
      return placesLeft((await driver.readSeminarList()).find((row) => row.title === seminar)?.places);
    };
    const before = await places();
    expect(before).toBeGreaterThan(0);

    await driver.signIn(address, password);
    await driver.bookPlace(seminar, uniq('e02-list-cancel'));
    expect(await places()).toBe(before - 1);

    const links = (await driver.readMail(seminar, address)).map((mail) => mail.link);
    expect(links).toHaveLength(1);
    expect(links[0], 'the cancel link in the confirmation mail').toBeTruthy();
    await driver.cancelBooking(links[0] ?? '');
    expect(await places()).toBe(before);
  });
});
