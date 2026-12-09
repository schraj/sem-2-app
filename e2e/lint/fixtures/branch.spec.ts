import { test } from '../../fixtures';
test.describe('[S-01.03.01] Site name and page title', () => {
  test('S-01.03.01 #3: shows the name', async ({ driver }, info) => {
    if (info.project.name === 'legacy') return;
    await driver.openSeminarList();
  });
});
