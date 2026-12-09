import type { Page } from '@playwright/test';
export class D {
  private readonly page: Page;
  constructor(page: Page) { this.page = page; }
  async openSeminarList() { await this.page.route('**/*', (r) => r.fulfill({ body: 'x' })); }
}
