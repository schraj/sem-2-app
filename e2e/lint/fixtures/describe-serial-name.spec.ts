import { test } from '../../fixtures';
test.describe.configure({ mode: 'serial' });
test.describe.serial('the site name', () => {
  test('S-01.03.01 #3: shows the name', async ({ driver }) => { await driver.openSeminarList(); });
});
