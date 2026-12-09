import type { Page } from '@playwright/test';
export class D {
  private readonly page: Page;
  constructor(page: Page) { this.page = page; }
  async readBookings() { return (await this.page.request.get('/__test/bookings')).json(); }
}
