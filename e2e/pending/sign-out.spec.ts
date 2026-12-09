import { test, expect, seminars } from '../fixtures';

// F-01.02 Sign out. The account and seminar used are in e2e/seed.ts.

test.describe('[S-01.02.01] Sign out', () => {
  test('S-01.02.01 #1: after signing out no page treats the person as signed in, and booking asks for sign-in again', async ({ driver }) => {
    await driver.loginAs('Member of staff');
    await driver.signOut();
    const afterSignOut = await driver.readPageFrame();
    expect(afterSignOut.signedIn).toBe('');
    expect(afterSignOut.accountActions).not.toContain('Sign out');

    await driver.openSeminarList();
    expect((await driver.readPageFrame()).signedIn).toBe('');

    await driver.openBooking(seminars.copyrightForTeaching);
    expect(await driver.readSignInRequest()).not.toBeNull();
    expect((await driver.readPageFrame()).signedIn).toBe('');
  });
});
