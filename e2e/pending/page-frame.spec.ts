import { test, expect, seminars } from '../fixtures';

// F-01.03 Page frame shown on every page. S-01.03.01 #3 (the site name) is in e2e/specs/frame/site-name.spec.ts.
// The account and seminar used are in e2e/seed.ts.

const CONTACT_LINE = 'Questions about a seminar? Contact staffdev@example.org';

test.describe('[S-01.03.02] See who is signed in', () => {
  test('S-01.03.02 #1a: every page says "Signed in as" with the account\'s name and offers "Sign out", which signs out', async ({ driver }) => {
    await driver.loginAs('Member of staff');
    const pages: [string, () => Promise<void>][] = [
      ['the seminar list', () => driver.openSeminarList()],
      ['booking', () => driver.openBooking(seminars.copyrightForTeaching)],
      ['sign-in', () => driver.openSignIn()],
    ];
    for (const [name, open] of pages) {
      await open();
      const frame = await driver.readPageFrame();
      expect(frame.signedIn, name).toBe('Signed in as Anna Berg');
      expect(frame.accountActions, name).toContain('Sign out');
    }
    await driver.signOut();
    const frame = await driver.readPageFrame();
    expect(frame.signedIn).toBe('');
    expect(frame.accountActions).not.toContain('Sign out');
  });
});

test.describe('[S-01.03.03] Contact address in the footer', () => {
  test('S-01.03.03 #1: every page ends with the contact line and the seed\'s contact address', async ({ driver }) => {
    await driver.openSeminarList();
    expect((await driver.readPageFrame()).footer, 'the seminar list').toBe(CONTACT_LINE);
    await driver.openSignIn();
    expect((await driver.readPageFrame()).footer, 'sign-in').toBe(CONTACT_LINE);
    await driver.loginAs('Member of staff');
    await driver.openBooking(seminars.copyrightForTeaching);
    expect((await driver.readPageFrame()).footer, 'booking').toBe(CONTACT_LINE);
  });
});

test.describe('[S-01.03.04] Help for a forgotten password', () => {
  test('S-01.03.04 #1: sign-in says to email the contact address about a forgotten password', async ({ driver }) => {
    await driver.openSignIn();
    expect(await driver.readSignInRequest()).toEqual({
      forgottenPasswordHelp: 'Forgotten your password? Please email staffdev@example.org.',
    });
  });
});
