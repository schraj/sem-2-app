import * as pw from '@playwright/test';
export class D {
  private readonly page: pw.Page;
  constructor(page: pw.Page) { this.page = page; }
  async openSeminarList() { await this.page.goto('/'); await pw.expect(this.page).toHaveTitle(/Seminars/); }
}
