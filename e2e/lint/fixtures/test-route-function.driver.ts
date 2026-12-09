import type { Page } from '@playwright/test';
export async function readBookings(page: Page) { return (await page.request.get('/__test/bookings')).json(); }
