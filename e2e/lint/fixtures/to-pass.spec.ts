import { test, expect } from '../../fixtures';
test.describe('[S-01.03.01] Site name and page title', () => {
  test('S-01.03.01 #3: shows the name', async ({ driver }) => {
    await expect(async () => expect((await driver.readPageFrame()).siteName).toBe('x')).toPass();
  });
});
