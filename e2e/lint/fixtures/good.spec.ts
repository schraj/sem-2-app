import { test, expect } from '../../fixtures';
test.describe('[S-01.03.01] Site name and page title', () => {
  test('S-01.03.01 #3: shows the name @smoke', async ({ driver }) => {
    await driver.openSeminarList();
    expect((await driver.readPageFrame()).siteName).toBe('Staff Development Seminars');
  });
  test('S-01.03.01 #1a, #4: two criteria in one test', async ({ driver }) => {
    await driver.openSeminarList();
  });
  test('QR-18: a quality requirement', async ({ driver }) => {
    await driver.openSeminarList();
  });
});
