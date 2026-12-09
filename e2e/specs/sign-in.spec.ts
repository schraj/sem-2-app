import { test, expect, accounts, uniq } from '../fixtures';

// F-01.01 Sign in. The accounts each test uses, and the wrong passwords it types, are in e2e/seed.ts.

const REFUSED = 'Sorry, that email address and password do not match our records.';
const LIST_TITLE = 'Seminars - Staff Development Seminars';

test.describe('[S-01.01.01] Sign in with email address and password', () => {
  test('S-01.01.01 #1a: the right address and password sign the member of staff in and show the seminar list @smoke', async ({ driver }) => {
    await driver.signIn(accounts.annaBerg.address, accounts.annaBerg.password);
    const frame = await driver.readPageFrame();
    expect(frame.signedIn).toBe('Signed in as Anna Berg');
    expect(frame.title).toBe(LIST_TITLE);
    expect(await driver.readMessages()).toEqual([]);
  });

  test('S-01.01.01 #2, #3: the password must match exactly, and a sign-in sets the count of wrong passwords back to 0', async ({ driver }) => {
    const { address, password, name } = accounts.jamalReid;
    // #3: other capitals, or a space before or after, are wrong passwords (four of them: one short of a lockout).
    for (const wrong of [password.toUpperCase(), password.charAt(0).toUpperCase() + password.slice(1), ` ${password}`, `${password} `]) {
      await driver.signIn(address, wrong);
      expect(await driver.readMessages(), `password ${JSON.stringify(wrong)}`).toEqual([REFUSED]);
      expect((await driver.readPageFrame()).signedIn, `password ${JSON.stringify(wrong)}`).toBe('');
    }
    await driver.signIn(address, password);
    expect((await driver.readPageFrame()).signedIn).toBe(`Signed in as ${name}`);
    await driver.signOut();
    // #2: had the count stayed at 4, this fifth wrong password would lock the account and refuse the next sign-in.
    await driver.signIn(address, `${password}0`);
    expect(await driver.readMessages()).toEqual([REFUSED]);
    await driver.signIn(address, password);
    expect((await driver.readPageFrame()).signedIn).toBe(`Signed in as ${name}`);
  });
});

test.describe('[S-01.01.02] Email address matched without surrounding spaces or capitals', () => {
  test('S-01.01.02 #1: spaces before and after the typed address are ignored', async ({ driver }) => {
    const { address, password, name } = accounts.priyaShah;
    await driver.signIn(`   ${address}  `, password);
    expect((await driver.readPageFrame()).signedIn).toBe(`Signed in as ${name}`);
  });

  test('S-01.01.02 #2: an address typed with capitals reaches the account', async ({ driver }) => {
    const { password, name } = accounts.priyaShah;
    await driver.signIn('Priya.Shah@EXAMPLE.org', password);
    expect((await driver.readPageFrame()).signedIn).toBe(`Signed in as ${name}`);
  });
});

test.describe('[S-01.01.03] Told when sign-in is refused', () => {
  test('S-01.01.03 #1, #2: an unknown address, a wrong password and a locked-out account are all refused with the same message', async ({ driver }) => {
    const { address, password } = accounts.oliverBrown;
    // No account has this address.
    await driver.signIn(`${uniq('e01-nobody')}@example.org`, password);
    expect(await driver.readMessages()).toEqual([REFUSED]);
    expect((await driver.readPageFrame()).signedIn).toBe('');
    // Wrong passwords, the fifth of which locks the account.
    for (let i = 1; i <= 5; i++) {
      await driver.signIn(address, `${password}${i}`);
      expect(await driver.readMessages(), `wrong password ${i}`).toEqual([REFUSED]);
    }
    // Locked out: the right password is refused, and the message does not say why.
    await driver.signIn(address, password);
    expect(await driver.readMessages()).toEqual([REFUSED]);
    expect((await driver.readPageFrame()).signedIn).toBe('');
  });
});

test.describe('[S-01.01.04] Locked out after five wrong passwords', () => {
  test('S-01.01.04 #2: after five wrong passwords even the right password is refused: the per-account limit of QR-14a', async ({ driver }) => {
    const { address, password } = accounts.marekNowak;
    for (let i = 1; i <= 5; i++) await driver.signIn(address, `${password}-${i}`);
    await driver.signIn(address, password);
    expect(await driver.readMessages()).toEqual([REFUSED]);
    expect((await driver.readPageFrame()).signedIn).toBe('');
  });
});

// The owner's decision on #163 (decision 1): an approved change from legacy, where the mark had no effect. Legacy fails
// this test; the exception names it (e2e/parity-exceptions.yaml, docs/differences.md).
test.describe('[S-01.01.07] An account marked inactive is refused at sign-in', () => {
  test('S-01.01.07 #2, #3, S-04.01.03 #2: an account marked inactive is refused with the usual words and is not signed in, so it cannot book', async ({ driver }) => {
    const { address, password } = accounts.ruthEvans;
    await driver.signIn(address, password);
    expect(await driver.readMessages()).toEqual([REFUSED]);
    expect((await driver.readPageFrame()).signedIn).toBe('');
  });
});
