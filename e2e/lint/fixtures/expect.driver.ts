import { expect, type Page } from '@playwright/test';
export class D {
  private readonly page: Page;
  constructor(page: Page) { this.page = page; }
  async openSeminarList() { await this.page.goto('/'); expect(this.page.url()).toContain('/'); }
}
