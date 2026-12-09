import { test, expect } from '../fixtures';
import { pages } from './pages';

// QR-26: no stylesheet or image request of a page fails. QR-18 / A11: every page carries the security headers.
for (const p of pages) {
  test(`QR-26: QR-18: stylesheets, images and headers[${p.name}]`, async ({ page, driver }) => {
    const failed: string[] = [];
    page.on('requestfailed', (r) => {
      if (['stylesheet', 'image', 'font'].includes(r.resourceType())) failed.push(`${r.url()}: ${r.failure()?.errorText}`);
    });
    page.on('response', (r) => {
      if (['stylesheet', 'image', 'font'].includes(r.request().resourceType()) && r.status() >= 400) failed.push(`${r.url()}: ${r.status()}`);
    });
    if (p.as) await driver.loginAs(p.as);
    const response = p.open ? (await p.open(page, driver), null) : await page.goto(p.path!);
    expect(failed, `failed stylesheet or image requests on ${p.name}`).toEqual([]);
    expect(await page.locator('link[rel="stylesheet"]').count(), `${p.name} has a stylesheet`).toBeGreaterThan(0);
    const headers = response ? response.headers() : (await page.request.get(page.url())).headers();
    expect(headers['content-security-policy'], 'content security policy').toContain("script-src 'none'");
    expect(headers['content-security-policy'], 'no framing (policy)').toContain("frame-ancestors 'none'");
    expect(headers['x-frame-options'], 'no framing (older browsers)').toBe('DENY');
    expect(headers['x-content-type-options'], 'no content sniffing').toBe('nosniff');
  });
}
