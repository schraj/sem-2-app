import type { Page } from '@playwright/test';
import { password, type Driver, type PageFrame, type SignInRequest, type TargetInfo } from './driver';
import { settleFromNow } from './settle';

/** The legacy application (PHP pages). */
export class LegacyDriver implements Driver {
  private readonly page: Page;
  private readonly target: TargetInfo;

  constructor(page: Page, target: TargetInfo) {
    this.page = page;
    this.target = target;
  }

  async loginAs(role: string): Promise<void> {
    const account = this.target.accounts[role];
    if (!account) throw new Error(`setup: no account for the role "${role}" in e2e/targets.json`);
    await this.signIn(account.username, password(account));
    if ((await this.readPageFrame()).signedIn === '') {
      throw new Error(`setup: signing in as ${account.username} (${role}) did not sign in`);
    }
  }

  async signIn(address: string, pass: string): Promise<void> {
    await this.openSignIn();
    await this.page.getByLabel('Email address').fill(address);
    await this.page.getByLabel('Password').fill(pass);
    await this.page.getByRole('button', { name: 'Sign in' }).click();
    await settleFromNow(this.page);
  }

  async signOut(): Promise<void> {
    const control = this.page.locator('#top').getByRole('link', { name: 'Sign out', exact: true });
    if ((await control.count()) === 0) throw new Error('signOut: the page frame offers no "Sign out"');
    await control.click();
    await settleFromNow(this.page);
  }

  async openSignIn(): Promise<void> {
    await this.page.goto('/login.php');
    await settleFromNow(this.page);
  }

  async openSeminarList(): Promise<void> {
    await this.page.goto('/index.php');
    await settleFromNow(this.page);
  }

  async openBooking(seminarTitle: string): Promise<void> {
    await this.openSeminarList();
    const link = this.page
      .getByRole('row')
      .filter({ has: this.page.getByRole('cell', { name: seminarTitle, exact: true }) })
      .getByRole('link', { name: 'Sign up', exact: true });
    if ((await link.count()) !== 1) throw new Error(`openBooking: the seminar list offers no booking for "${seminarTitle}"`);
    await link.click();
    await settleFromNow(this.page);
  }

  /** When the booking page offers no form (booking has closed), nothing is submitted: the page says why. */
  async bookPlace(seminarTitle: string, dietaryNeeds = ''): Promise<void> {
    await this.openBooking(seminarTitle);
    const dietary = this.page.getByLabel('Dietary needs (optional)');
    if ((await dietary.count()) === 0) return;
    await dietary.fill(dietaryNeeds);
    await this.page.getByRole('button', { name: 'Sign up', exact: true }).click();
    await settleFromNow(this.page);
  }

  async readPageFrame(): Promise<PageFrame> {
    return this.page.evaluate(() => {
      const box = document.querySelector('#top .userbox');
      const links = Array.from(box?.querySelectorAll('a') ?? []);
      // The words beside the controls: the box's text without its links and the "|" that separates them.
      const words = Array.from(box?.childNodes ?? [])
        .filter((n) => n.nodeType === Node.TEXT_NODE)
        .map((n) => n.textContent ?? '')
        .join(' ')
        .replace(/\|/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      return {
        siteName: document.querySelector('#top a.sitename')?.textContent?.trim() ?? '',
        title: document.title.trim(),
        footer: (document.querySelector('#footer')?.textContent ?? '').replace(/\s+/g, ' ').trim(),
        signedIn: words,
        accountActions: links.map((a) => (a.textContent ?? '').trim()),
      };
    });
  }

  async readMessages(): Promise<string[]> {
    return this.page.evaluate(() =>
      Array.from(document.querySelectorAll('#main p.error, #main p.ok')).map((p) =>
        (p.textContent ?? '').replace(/\s+/g, ' ').trim(),
      ),
    );
  }

  async readSignInRequest(): Promise<SignInRequest | null> {
    return this.page.evaluate(() => {
      if (!document.querySelector('#main form input[type=password]')) return null;
      return {
        forgottenPasswordHelp: (document.querySelector('#main form ~ p.small')?.textContent ?? '').replace(/\s+/g, ' ').trim(),
      };
    });
  }
}
