import type { Page } from '@playwright/test';
export class D {
  private readonly page: Page;
  constructor(page: Page) { this.page = page; }
  async givenSeminar(title: string) { await this.page.request.post(`/__test/seminars`, { data: { title } }); }
}
export async function givenAccount(page: Page, email: string) { await page.request.post('/__test/accounts', { data: { email } }); }
export class E {
  private readonly page: Page;
  constructor(page: Page) { this.page = page; }
  givenBooking = async (title: string) => { await this.page.request.post('/__' + 'test/bookings', { data: { title } }); };
}
