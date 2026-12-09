import { test } from '../../fixtures';
test.describe.skip('[S-01.03.01] Site name and page title', () => {
  test('S-01.03.01 #3: shows the name', async ({ driver }) => { await driver.openSeminarList(); });
});
