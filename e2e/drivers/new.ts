import type { Page } from '@playwright/test';
import type { BookingPage, Cancellation, Driver, ListedSeminar, Mail, PageFrame, SignInRequest, TargetInfo } from './driver';
import { password } from './driver';
import { settleFromNow } from './settle';

/** The new application. */
export class NewDriver implements Driver {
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
    await this.completeSignIn(address, pass);
  }

  async signOut(): Promise<void> {
    const control = this.page.locator('body > header').getByRole('button', { name: 'Sign out', exact: true });
    if ((await control.count()) === 0) throw new Error('signOut: the page frame offers no "Sign out"');
    await control.click();
    await settleFromNow(this.page);
  }

  async openSignIn(): Promise<void> {
    await this.page.goto('/sign-in');
    await settleFromNow(this.page);
  }

  async openSeminarList(): Promise<void> {
    await this.page.goto('/');
    await settleFromNow(this.page);
  }

  async openBooking(): Promise<void> {
    throw new Error('not built yet: openBooking');
  }

  async bookPlace(): Promise<void> {
    throw new Error('not built yet: bookPlace');
  }

  async readPageFrame(): Promise<PageFrame> {
    return this.page.evaluate(() => {
      const header = document.querySelector('body > header');
      const site = header?.querySelector('nav a');
      // Everything in the header but the site name: the words saying who is signed in, and the controls beside them.
      const controls = Array.from(header?.querySelectorAll('a, button') ?? []).filter((c) => c !== site);
      const rest = header?.cloneNode(true) as HTMLElement | undefined;
      rest?.querySelectorAll('a, button').forEach((c) => c.remove());
      return {
        siteName: site?.textContent?.trim() ?? '',
        title: document.title.trim(),
        footer: (document.querySelector('body > footer')?.textContent ?? '').replace(/\s+/g, ' ').trim(),
        signedIn: (rest?.textContent ?? '').replace(/\|/g, ' ').replace(/\s+/g, ' ').trim(),
        accountActions: controls.map((c) => (c.textContent ?? '').trim()),
      };
    });
  }

  // The message's own words. The label shown before them ("Error:", "Success:") belongs to the new look, which says in
  // words what legacy said by colour (docs/differences.md row 3); it is not part of the message.
  async readMessages(): Promise<string[]> {
    return this.page.evaluate(() =>
      Array.from(document.querySelectorAll('main [data-message-text]')).map((m) =>
        (m.textContent ?? '').replace(/\s+/g, ' ').trim(),
      ),
    );
  }

  async readSignInRequest(): Promise<SignInRequest | null> {
    return this.page.evaluate(() => {
      if (!document.querySelector('main form input[type=password]')) return null;
      return {
        forgottenPasswordHelp: (document.querySelector('main form ~ p')?.textContent ?? '').replace(/\s+/g, ' ').trim(),
      };
    });
  }

  async completeSignIn(address: string, pass: string): Promise<void> {
    await this.page.getByLabel('Email address').fill(address);
    await this.page.getByLabel('Password').fill(pass);
    await this.page.locator('main').getByRole('button', { name: 'Sign in' }).click();
    await settleFromNow(this.page);
  }

  async readSeminarList(): Promise<ListedSeminar[]> {
    const rows = await this.page.evaluate(() => {
      const text = (e: Element | undefined) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();
      const table = document.querySelector('main table');
      if (!table) return [];
      const headings = Array.from(table.querySelectorAll('thead th')).map((th) => text(th));
      const column = (name: string) => headings.indexOf(name);
      return Array.from(table.querySelectorAll('tbody tr'))
        .map((tr) => Array.from(tr.querySelectorAll('td')))
        .map((cells) => ({
          date: text(cells[column('Date')]),
          time: text(cells[column('Time')]),
          title: text(cells[column('Seminar')]),
          room: text(cells[column('Room')]),
          places: text(cells[column('Places')]),
        }));
    });
    return rows.map((row) => ({ ...row, date: plainDate(row.date) }));
  }

  async readBookingPage(): Promise<BookingPage> {
    throw new Error('not built yet: readBookingPage');
  }

  async readMail(): Promise<Mail[]> {
    throw new Error('not built yet: readMail');
  }

  async openCancellation(): Promise<void> {
    throw new Error('not built yet: openCancellation');
  }

  async readCancellation(): Promise<Cancellation> {
    throw new Error('not built yet: readCancellation');
  }

  async cancelBooking(): Promise<void> {
    throw new Error('not built yet: cancelBooking');
  }

  async confirmCancellation(): Promise<void> {
    throw new Error('not built yet: confirmCancellation');
  }

  async cancelBookingInAnotherTab(): Promise<void> {
    throw new Error('not built yet: cancelBookingInAnotherTab');
  }

  async readAnyMail(): Promise<Mail[]> {
    throw new Error('not built yet: readAnyMail');
  }

  async givenSeminarOverCapacity(): Promise<void> {
    throw new Error('not built yet: givenSeminarOverCapacity');
  }

  async givenBooking(): Promise<string> {
    throw new Error('not built yet: givenBooking');
  }
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Parses a date as this application's list writes it ("Tue 8 Dec 2026") into a plain date ("2026-12-08"). The weekday
 * is not checked: the reading keeps the date's value only. Returns the text unchanged when it is not in that form.
 */
function plainDate(shown: string): string {
  const parts = /^[A-Za-z]{3} (\d{1,2}) ([A-Za-z]{3}) (\d{4})$/.exec(shown);
  if (!parts) return shown;
  const [, day = '', name = '', year = ''] = parts;
  const month = MONTHS.indexOf(name);
  if (month < 0) return shown;
  return `${year}-${String(month + 1).padStart(2, '0')}-${day.padStart(2, '0')}`;
}
