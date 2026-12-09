import { test, expect, accounts, seminars, uniq } from '../fixtures';

// F-02.02 Book a place: the capacity defect legacy has and the new application fixes (docs/differences.md row 5,
// B-09). Legacy fails this test while the seminar's live bookings equal its capacity: it takes one more. Its entry in
// e2e/parity-exceptions.yaml says so. The rest of F-02.02 is in booking.spec.ts.
//
// Uses Ethics in Fieldwork (capacity 4, 4 live bookings in the seed) and Li Wei, who holds no place on it. On legacy,
// when this test runs before any givenSeminarOverCapacity, it books Li Wei's place, which leaves the seminar over its
// capacity as that setup does; the tests that use the seminar afterwards expect it so (e2e/seed.ts).

const FULL = 'Sorry, this seminar is full.';

test.describe('[S-02.02.05] A seminar\'s capacity', () => {
  test('S-02.02.05 #1b, #2: a seminar the list shows "Full" refuses a booking as full, and nothing is booked', async ({ driver }) => {
    const seminar = seminars.ethicsInFieldwork;
    await driver.openSeminarList();
    expect((await driver.readSeminarList()).find((row) => row.title === seminar)?.places).toBe('Full');

    const { address, password } = accounts.liWei;
    await driver.signIn(address, password);
    await driver.bookPlace(seminar, uniq('e02-b09'));
    expect(await driver.readMessages()).toEqual([FULL]);
    // Nothing was booked: a second try is refused as full again, not as already booked.
    await driver.bookPlace(seminar, uniq('e02-b09'));
    expect(await driver.readMessages()).toEqual([FULL]);
  });
});
