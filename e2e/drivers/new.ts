import type { Page } from '@playwright/test';
import type { BookingPage, Cancellation, Driver, ListedSeminar, Mail, PageFrame, SignInRequest, TargetInfo } from './driver';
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
    throw new Error(`setup: loginAs(${role}) is not implemented yet on the new application`);
  }

  async signIn(): Promise<void> {
    throw new Error('not built yet: signIn');
  }

  async signOut(): Promise<void> {
    throw new Error('not built yet: signOut');
  }

  async openSignIn(): Promise<void> {
    throw new Error('not built yet: openSignIn');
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

  async readMessages(): Promise<string[]> {
    throw new Error('not built yet: readMessages');
  }

  async readSignInRequest(): Promise<SignInRequest | null> {
    throw new Error('not built yet: readSignInRequest');
  }

  async completeSignIn(): Promise<void> {
    throw new Error('not built yet: completeSignIn');
  }

  async readSeminarList(): Promise<ListedSeminar[]> {
    throw new Error('not built yet: readSeminarList');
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
