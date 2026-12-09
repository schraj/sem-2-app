import { test } from '../../fixtures';
test.describe('[S-01.03.01] Site name and page title', () => {
  test('S-01.03.01 #3: shows the name', async ({ driver, ...rest }) => {
    await driver.openSeminarList();
    await rest.page.reload();
  });
});
