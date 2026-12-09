import { test, expect } from '../../fixtures';

test.describe('[S-01.03.01] Site name and page title', () => {
  test('S-01.03.01 #3: with the seed data the site name is "Staff Development Seminars" and the list is titled "Seminars - Staff Development Seminars" @smoke', async ({ driver }) => {
    await driver.openSeminarList();
    const frame = await driver.readPageFrame();
    expect(frame.siteName).toBe('Staff Development Seminars');
    expect(frame.title).toBe('Seminars - Staff Development Seminars');
  });
});
