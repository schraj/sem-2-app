import type { Page } from '@playwright/test';
import type { Driver, PageFrame, TargetInfo } from './driver';
import { settleFromNow } from './settle';

/** The legacy application (PHP pages). */
export class LegacyDriver implements Driver {
  private readonly page: Page;
  private readonly target: TargetInfo;

  constructor(page: Page, target: TargetInfo) {
    this.page = page;
    this.target = target;
  }

  async loginAs(role: string): Promise<void> {
    throw new Error(`setup: loginAs(${role}) is not implemented yet on legacy`);
  }

  async openSeminarList(): Promise<void> {
    await this.page.goto('/index.php');
    await settleFromNow(this.page);
  }

  async readPageFrame(): Promise<PageFrame> {
    return this.page.evaluate(() => ({
      siteName: document.querySelector('#top a.sitename')?.textContent?.trim() ?? '',
      title: document.title.trim(),
      footer: (document.querySelector('#footer')?.textContent ?? '').replace(/\s+/g, ' ').trim(),
    }));
  }
}
