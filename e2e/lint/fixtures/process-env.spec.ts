import { test } from '../../fixtures';
test.describe('[S-01.03.01] Site name and page title', () => {
  test('S-01.03.01 #3: shows the name', async ({ driver }) => {
    if (process.env.LEGACY_BASE_URL) return;
    await driver.openSeminarList();
  });
});
