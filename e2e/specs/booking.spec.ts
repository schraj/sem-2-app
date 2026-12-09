import { test, expect, accounts, seminarFacts, isoDate, uniq } from '../fixtures';

// F-02.02 Book a place. The accounts and seminars each test uses are in e2e/seed.ts.

const s = seminarFacts;
const CLOSED = 'Sign-up for this seminar has closed.';
const ALREADY_BOOKED = 'You already have a place on this seminar.';
const FULL = 'Sorry, this seminar is full.';
const booked = (address: string) => `Thank you, your place is booked. A confirmation has been sent to ${address}.`;

/** The number in "<n> left" (NaN when the places are not shown that way). */
const placesLeft = (places: string | undefined) => Number(/^(\d+) left$/.exec(places ?? '')?.[1]);

test.describe('[S-02.02.01] Booking needs sign-in, and an existing seminar', () => {
  test('S-02.02.01 #1a: a visitor who asks to book is asked to sign in and no booking is made, while a signed-in member of staff is offered the booking', async ({ driver }) => {
    const seminar = s.copyrightForTeaching.title;
    const places = async () => {
      await driver.openSeminarList();
      return placesLeft((await driver.readSeminarList()).find((row) => row.title === seminar)?.places);
    };
    const before = await places();
    expect(before).toBeGreaterThan(0);

    await driver.openBooking(seminar);
    expect(await driver.readSignInRequest()).not.toBeNull();
    expect(await places()).toBe(before);

    await driver.loginAs('Member of staff');
    await driver.openBooking(seminar);
    expect(await driver.readSignInRequest()).toBeNull();
    const booking = await driver.readBookingPage();
    expect(booking.title).toBe(seminar);
    expect(booking.offersBooking).toBe(true);
  });
});

test.describe('[S-02.02.02] See the seminar and who is booking before booking', () => {
  test('S-02.02.02 #1a, #3, #4, #5: before booking, the page shows the seminar, when and where, who the booking is for, the dietary field and the deadline', async ({ driver }) => {
    const seminar = s.copyrightForTeaching;
    await driver.loginAs('Member of staff');
    await driver.openBooking(seminar.title);
    const booking = await driver.readBookingPage();
    expect(booking.title).toBe(seminar.title);
    expect({ date: booking.date, time: booking.time, room: booking.room }).toEqual({
      date: isoDate(seminar),
      time: seminar.startTime,
      room: seminar.room,
    });
    // #3: the booking is for the person signed in, and no field lets anyone change who it is for.
    expect(booking.bookingFor).toBe(`Name: ${accounts.annaBerg.name}`);
    // #4: the only thing to fill in is the optional dietary text.
    expect(booking.fields).toEqual(['Dietary needs (optional)']);
    expect(booking.deadline).toBe('Sign-up closes at 17:00 the day before.');
    expect(booking.offersBooking).toBe(true);
  });

  test('S-02.02.02 #2: the description is shown as typed, and nothing is shown for a seminar without one', async ({ driver }) => {
    await driver.loginAs('Member of staff');
    await driver.openBooking(s.copyrightForTeaching.title);
    expect((await driver.readBookingPage()).description).toBe(s.copyrightForTeaching.description);
    await driver.openBooking(s.openAccessPublishing.title);
    expect(s.openAccessPublishing.description).toBe('');
    expect((await driver.readBookingPage()).description).toBe('');
  });
});

test.describe('[S-02.02.03] The booking deadline', () => {
  test('S-02.02.03 #2, #3: booking a seminar dated today is closed: the person is told so and offered no way to book', async ({ driver }) => {
    const seminar = s.researchDataManagement.title;
    await driver.loginAs('Member of staff');
    await driver.bookPlace(seminar, uniq('e02-closed'));
    expect(await driver.readMessages()).toEqual([CLOSED]);
    const booking = await driver.readBookingPage();
    expect(booking.title).toBe(seminar);
    expect(booking.offersBooking).toBe(false);
    expect(booking.fields).toEqual([]);
  });
});

test.describe('[S-02.02.04] One place per person', () => {
  test('S-02.02.04 #1a, #3: an account that holds a place is refused a second one and no second booking is made, while another account can still book', async ({ driver }) => {
    const seminar = s.statisticsRefresher.title;
    const places = async () => {
      await driver.openSeminarList();
      return placesLeft((await driver.readSeminarList()).find((row) => row.title === seminar)?.places);
    };
    const before = await places();
    expect(before).toBeGreaterThan(0);

    // Anna Berg holds a seed booking on it.
    await driver.loginAs('Member of staff');
    await driver.bookPlace(seminar, uniq('e02-twice'));
    expect(await driver.readMessages()).toEqual([ALREADY_BOOKED]);
    // No second booking was made: the place count is unchanged.
    expect(await places()).toBe(before);
    await driver.signOut();

    const other = accounts.davidMills;
    await driver.signIn(other.address, other.password);
    await driver.bookPlace(seminar, uniq('e02-other'));
    expect(await driver.readMessages()).toEqual([booked(other.address)]);
  });

  test('S-02.02.04 #2, S-03.01.03 #5: after cancelling, the same seminar can be booked again, which makes a new booking', async ({ driver }) => {
    const seminar = s.copyrightForTeaching.title;
    const { address, password } = accounts.sarahJones;
    await driver.signIn(address, password);
    await driver.bookPlace(seminar, uniq('e02-again'));
    expect(await driver.readMessages()).toEqual([booked(address)]);
    const first = (await driver.readMail(seminar, address)).map((mail) => mail.link);
    expect(first).toHaveLength(1);
    expect(first[0], 'the cancel link in the first confirmation mail').toBeTruthy();
    await driver.cancelBooking(first[0] ?? '');

    await driver.bookPlace(seminar, uniq('e02-again'));
    expect(await driver.readMessages()).toEqual([booked(address)]);
    // A new booking: a confirmation of its own, with a cancel link of its own.
    const second = (await driver.readMail(seminar, address)).map((mail) => mail.link);
    expect(second).toHaveLength(1);
    expect(second[0]).toBeTruthy();
    expect(second[0]).not.toBe(first[0]);
  });
});

test.describe('[S-02.02.05] A seminar\'s capacity', () => {
  // B-09 (docs/differences.md row 5): legacy takes one booking more than the capacity, and fails this test while the
  // seminar's live bookings equal its capacity; its entry in e2e/parity-exceptions.yaml says so. It must be the first
  // test in the run to touch Ethics in Fieldwork: on legacy it then books Li Wei's place, which leaves the seminar over
  // its capacity as givenSeminarOverCapacity would (e2e/seed.ts). This file sorts before every other file that uses
  // the seminar, and no earlier test in it does.
  test('S-02.02.05 #1b, #2: a seminar the list shows "Full" refuses a booking as full, and nothing is booked', async ({ driver }) => {
    const seminar = s.ethicsInFieldwork.title;
    await driver.openSeminarList();
    expect((await driver.readSeminarList()).find((row) => row.title === seminar)?.places).toBe('Full');

    const { address, password } = accounts.liWei;
    await driver.signIn(address, password);
    await driver.bookPlace(seminar, uniq('e02-b09'));
    expect(await driver.readMessages()).toEqual([FULL]);
    // Nothing was booked: a second try is refused as full again, not as already booked.
    await driver.bookPlace(seminar, uniq('e02-b09'));
    expect(await driver.readMessages()).toEqual([FULL]);
    await driver.signOut();
  });

  test('S-02.02.05 #1a, #3: on a seminar over its capacity a booking is refused as full and nothing is booked, and someone already booked on it is told that first', async ({ driver }) => {
    const seminar = s.ethicsInFieldwork.title;
    await driver.givenSeminarOverCapacity(seminar, accounts.helenCho);

    // Fiona Grant holds no place on it.
    const { address, password } = accounts.fionaGrant;
    await driver.signIn(address, password);
    await driver.bookPlace(seminar, uniq('e02-full'));
    expect(await driver.readMessages()).toEqual([FULL]);
    // Nothing was booked: a second try is refused as full again, not as already booked.
    await driver.bookPlace(seminar, uniq('e02-full'));
    expect(await driver.readMessages()).toEqual([FULL]);
    await driver.signOut();

    // #3: Anna Berg holds a seed booking on it.
    await driver.loginAs('Member of staff');
    await driver.bookPlace(seminar, uniq('e02-full-booked'));
    expect(await driver.readMessages()).toEqual([ALREADY_BOOKED]);
  });
});

test.describe('[S-02.02.06] Waiting list when the setting is on', () => {
  test('S-02.02.06 #5: with the shipped setting, a booking on a seminar over its capacity is refused as full, as in the capacity story', async ({ driver }) => {
    const seminar = s.ethicsInFieldwork.title;
    await driver.givenSeminarOverCapacity(seminar, accounts.helenCho);

    // Fiona Grant holds no place on it; the refusal above books nothing, so she may be used again.
    const { address, password } = accounts.fionaGrant;
    await driver.signIn(address, password);
    await driver.bookPlace(seminar, uniq('e02-waitlist'));
    expect(await driver.readMessages()).toEqual([FULL]);
    // Nothing was stored: a second try is refused as full again, not as already booked.
    await driver.bookPlace(seminar, uniq('e02-waitlist'));
    expect(await driver.readMessages()).toEqual([FULL]);
  });
});

test.describe('[S-02.02.08] A booking is made', () => {
  test('S-02.02.08 #2, #4: after booking, the person is told the place is booked and where the confirmation went, and the place counts at once @smoke', async ({ driver }) => {
    const seminar = s.statisticsRefresher.title;
    const places = async () => {
      await driver.openSeminarList();
      return placesLeft((await driver.readSeminarList()).find((row) => row.title === seminar)?.places);
    };
    const before = await places();
    expect(before).toBeGreaterThan(0);

    const { address, password } = accounts.tomOkafor;
    await driver.signIn(address, password);
    await driver.bookPlace(seminar, uniq('e02-book'));
    expect(await driver.readMessages()).toEqual([booked(address)]);
    expect(await places()).toBe(before - 1);
  });
});
