import { chromium } from '@playwright/test';
import { test } from '../../fixtures';
test.describe('[S-01.03.01] Site name and page title', () => {
  test('S-01.03.01 #3: shows the name', async ({ driver }) => {
    const b = await chromium.launch();
    await driver.openSeminarList();
    await b.close();
  });
});
