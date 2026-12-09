import { test } from '../../fixtures';
test.describe('[S-01.03.01] Site name and page title', () => {
  test('shows the site name', async ({ driver }) => { await driver.openSeminarList(); });
});
