import type { Page } from '@playwright/test';
export class D {
  private readonly page: Page;
  constructor(page: Page) { this.page = page; }
  async givenSeminar(title: string) { await this.page.request.post(`/__test/seminars`, { data: { title } }); }
}
