import type { Page } from '@playwright/test';
const BOOKINGS = '/__test/bookings';
export class D {
  private readonly page: Page;
  constructor(page: Page) { this.page = page; }
  async readBookings() { return (await this.page.request.get(BOOKINGS)).json(); }
}
