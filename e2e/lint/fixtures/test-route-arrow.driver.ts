import type { Page } from '@playwright/test';
export class D {
  private readonly page: Page;
  constructor(page: Page) { this.page = page; }
  readBookings = async () => (await this.page.request.get('/__test/bookings')).json();
}
