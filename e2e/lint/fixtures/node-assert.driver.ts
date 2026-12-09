import assert from 'node:assert';
import type { Page } from '@playwright/test';
export class D {
  private readonly page: Page;
  constructor(page: Page) { this.page = page; }
  async openSeminarList() { await this.page.goto('/'); assert.ok(await this.page.title()); }
}
