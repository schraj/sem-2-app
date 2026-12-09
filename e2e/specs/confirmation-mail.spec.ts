import { test, expect, accounts, seminarFacts, fullDate, uniq } from '../fixtures';

// F-02.03 Booking confirmation mail. The accounts and seminars each test uses are in e2e/seed.ts. The cancel link's
// form differs between the applications (docs/differences.md rows 10 and 18), so no test here asserts it.

const s = seminarFacts;

test.describe('[S-02.03.01] A confirmation mail is sent for each booking', () => {
  test("S-02.03.01 #1, #2, #3, S-04.03.02 #1: a booking sends exactly one mail, to the account's address only, from the configured sender, with the seminar in the subject", async ({ driver }) => {
    const seminar = s.statisticsRefresher.title;
    const { address, password } = accounts.priyaShah;
    await driver.signIn(address, password);
    await driver.bookPlace(seminar, uniq('e02-mail'));

    // Every mail sent after the booking began, to anyone: exactly one, to the account's address.
    const mails = await driver.readAnyMail();
    expect(mails.map((mail) => mail.to)).toEqual([[address]]);
    expect(mails[0]?.from).toBe('Staff Development <staffdev@example.org>');
    expect(mails[0]?.subject).toBe(`Your place at: ${seminar}`);
  });

  test('S-02.03.01 #5: no mail is sent when a booking is refused, as already booked or as full', async ({ driver }) => {
    // Already booked: Anna Berg holds a seed booking on it.
    const booked = s.statisticsRefresher.title;
    await driver.loginAs('Member of staff');
    await driver.bookPlace(booked, uniq('e02-nomail'));
    expect(await driver.readMessages()).toEqual(['You already have a place on this seminar.']);
    // No mail at all, to anyone and whatever it names.
    expect(await driver.readAnyMail()).toEqual([]);
    await driver.signOut();

    // Full: more places taken than the capacity, and Fiona Grant holds none of them.
    const full = s.ethicsInFieldwork.title;
    await driver.givenSeminarOverCapacity(full, accounts.helenCho);
    await driver.signIn(accounts.fionaGrant.address, accounts.fionaGrant.password);
    await driver.bookPlace(full, uniq('e02-nomail'));
    expect(await driver.readMessages()).toEqual(['Sorry, this seminar is full.']);
    expect(await driver.readAnyMail()).toEqual([]);
  });
});

test.describe('[S-02.03.02] What the confirmation mail says', () => {
  test('S-02.03.02 #1, #2, #3, #4: the body greets the person by name, names the seminar, its full date, start time and room, gives the cancel link and closes with "Staff Development"', async ({ driver }) => {
    const seminar = s.openAccessPublishing;
    const { address, password, name } = accounts.helenCho;
    await driver.signIn(address, password);
    await driver.bookPlace(seminar.title, uniq('e02-body'));

    const mails = await driver.readMail(seminar.title, address);
    expect(mails).toHaveLength(1);
    const { body, link } = mails[0] ?? { body: '', link: '' };
    const lines = body.split('\n');
    expect(lines.slice(0, 9)).toEqual([
      `Dear ${name},`,
      '',
      'Thank you for signing up. Your place is booked:',
      '',
      `  ${seminar.title}`,
      `  ${fullDate(seminar)} at ${seminar.startTime}`,
      `  ${seminar.room}`,
      '',
      'If you can no longer come, please cancel so that someone else can have the place:',
    ]);
    // The cancel link is a line of its own; its form is not compared (docs/differences.md rows 10 and 18).
    expect(link).toBeTruthy();
    expect(lines[9]).toBe(link);
    expect(lines.slice(10)).toEqual(['', 'Staff Development']);
  });
});

test.describe('[S-02.03.03] The cancel link in the mail', () => {
  test('S-02.03.03 #4: following the link opens the cancellation of that booking without signing in', async ({ driver }) => {
    const seminar = s.openAccessPublishing.title;
    const { address, password, name } = accounts.sarahJones;
    await driver.signIn(address, password);
    await driver.bookPlace(seminar, uniq('e02-link'));
    const links = (await driver.readMail(seminar, address)).map((mail) => mail.link);
    expect(links).toHaveLength(1);
    expect(links[0], 'the cancel link in the confirmation mail').toBeTruthy();
    await driver.signOut();

    await driver.openCancellation(links[0] ?? '');
    expect(await driver.readSignInRequest()).toBeNull();
    expect((await driver.readPageFrame()).signedIn).toBe('');
    const cancellation = await driver.readCancellation();
    expect(cancellation.offersCancel).toBe(true);
    // The booking it opens is this one: the person's name and the seminar.
    expect(cancellation.question).toContain(name);
    expect(cancellation.question).toContain(seminar);
  });
});
