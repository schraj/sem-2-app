import type { Page } from '@playwright/test';
import type { SeedAccount } from '../seed';
import type { BookingPage, Cancellation, Driver, ListedSeminar, Mail, PageFrame, SignInRequest, TargetInfo } from './driver';
import { password } from './driver';
import { Mailbox, type MailMark } from './mail';
import { settleFromNow } from './settle';

/** The new application. */
export class NewDriver implements Driver {
  private readonly page: Page;
  private readonly target: TargetInfo;
  private mailbox?: Mailbox;
  /** Where the mailbox stood when the last booking or cancelling began. */
  private mailMark?: MailMark;

  constructor(page: Page, target: TargetInfo) {
    this.page = page;
    this.target = target;
  }

  /** Notes the mailbox before an action that can send mail, so readMail sees only what came after. */
  private async markMail(): Promise<void> {
    this.mailbox ??= new Mailbox(this.target.mailURL);
    this.mailMark = await this.mailbox.mark();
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

  async openBooking(seminarTitle: string): Promise<void> {
    await this.openSeminarList();
    // The list's link on to booking is named for its seminar ("Sign up for <title>").
    const link = this.page.locator('main').getByRole('link', { name: `Sign up for ${seminarTitle}`, exact: true });
    if ((await link.count()) !== 1) throw new Error(`openBooking: the seminar list offers no booking for "${seminarTitle}"`);
    await link.click();
    await settleFromNow(this.page);
  }

  /** When the booking page offers no form (booking has closed), nothing is submitted: the page says why. */
  async bookPlace(seminarTitle: string, dietaryNeeds = ''): Promise<void> {
    await this.markMail();
    await this.openBooking(seminarTitle);
    const dietary = this.page.getByLabel('Dietary needs (optional)', { exact: true });
    if ((await dietary.count()) === 0) return;
    await dietary.fill(dietaryNeeds);
    await this.page.locator('main').getByRole('button', { name: 'Sign up', exact: true }).click();
    await settleFromNow(this.page);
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
    const { when, ...shown } = await this.page.evaluate(() => {
      const text = (e: Element | null | undefined) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();
      const main = document.querySelector('main');
      const heading = main?.querySelector('h1');
      // The seminar's heading, the line saying when and where, then its description when it has one (a paragraph that
      // is not a message); the messages, the form and the way back come after.
      const when = heading?.nextElementSibling;
      const next = when?.nextElementSibling;
      const isDescription = next?.tagName === 'P' && !next.hasAttribute('role') && !next.querySelector('a, small');
      const form = main?.querySelector('form');
      const controls = Array.from(form?.querySelectorAll('textarea, select, input') ?? []).filter(
        (c) => !['hidden', 'submit', 'button'].includes((c as HTMLInputElement).type),
      );
      const labelOf = (c: Element) => {
        const label = (c as HTMLInputElement).labels?.[0]?.cloneNode(true) as HTMLElement | undefined;
        label?.querySelectorAll('textarea, select, input').forEach((x) => x.remove());
        return text(label);
      };
      const nameLine = Array.from(form?.querySelectorAll('p') ?? []).find((p) => !p.querySelector('label, input, textarea, select'));
      return {
        title: text(heading),
        when: when?.tagName === 'P' ? text(when) : '',
        description: isDescription ? (next as HTMLElement).innerText.trim() : '',
        bookingFor: text(nameLine),
        fields: controls.map(labelOf),
        deadline: text(form ? form.nextElementSibling : null),
        offersBooking: !!form?.querySelector('[type=submit]'),
      };
    });
    // The line "<date> at <start time>, <room>": its parts, the date as a plain date.
    const parts = /^(.+?) at (\S+), (.+)$/.exec(when);
    return parts
      ? { ...shown, date: plainDate(parts[1] ?? ''), time: parts[2] ?? '', room: parts[3] ?? '' }
      : { ...shown, date: when, time: '', room: '' };
  }

  async readMail(seminarTitle: string, recipient?: string): Promise<Mail[]> {
    if (!this.mailbox || !this.mailMark) throw new Error('setup: readMail: no booking or cancelling has been started');
    return this.mailbox.find(this.mailMark, seminarTitle, () => settleFromNow(this.page), recipient);
  }

  async openCancellation(cancelLink: string): Promise<void> {
    await this.page.goto(cancelLink);
    await settleFromNow(this.page);
  }

  async readCancellation(): Promise<Cancellation> {
    return this.page.evaluate(() => {
      // The page's own form (the frame's Sign out form is outside main); the question is the paragraph before it.
      const form = document.querySelector('main form');
      const question = form?.previousElementSibling;
      const submit = form?.querySelector('[type=submit]');
      return {
        question: question?.tagName === 'P' ? (question.textContent ?? '').replace(/\s+/g, ' ').trim() : '',
        offersCancel: !!submit,
        cancelControl: (submit?.textContent ?? '').replace(/\s+/g, ' ').trim(),
      };
    });
  }

  async cancelBooking(cancelLink: string): Promise<void> {
    await this.markMail();
    await this.openCancellation(cancelLink);
    await this.confirmCancellation();
  }

  async confirmCancellation(): Promise<void> {
    const confirm = this.page.locator('main').getByRole('button', { name: 'Yes, cancel my place', exact: true });
    if ((await confirm.count()) === 0) return;
    await confirm.click();
    await settleFromNow(this.page);
  }

  async cancelBookingInAnotherTab(cancelLink: string): Promise<void> {
    await this.markMail();
    const tab = await this.page.context().newPage();
    try {
      await tab.goto(cancelLink);
      await settleFromNow(tab);
      const confirm = tab.locator('main').getByRole('button', { name: 'Yes, cancel my place', exact: true });
      if ((await confirm.count()) === 0) return;
      await confirm.click();
      await settleFromNow(tab);
    } finally {
      await tab.close();
    }
  }

  async readAnyMail(): Promise<Mail[]> {
    if (!this.mailbox || !this.mailMark) throw new Error('setup: readAnyMail: no booking or cancelling has been started');
    // Every mail names the empty text, so nothing is filtered out.
    return this.mailbox.find(this.mailMark, '', () => settleFromNow(this.page));
  }

  /**
   * The new application never takes a booking beyond a seminar's capacity (docs/differences.md row 5, B-09), so the
   * booking is stored through the test-only route, which stores it for the account when it holds none and checks
   * nothing else. The list must then show the seminar "Full"; the person ends signed out. Anything else throws
   * `setup: …`.
   */
  async givenSeminarOverCapacity(seminarTitle: string, account: SeedAccount): Promise<void> {
    const res = await this.page.request.post('/__test/bookings', {
      data: { seminarTitle, accountAddress: account.address },
      maxRedirects: 0,
    });
    if (res.status() !== 200 && res.status() !== 201) {
      throw new Error(`setup: storing a booking on "${seminarTitle}" for ${account.address} answered ${res.status()}: ${await res.text()}`);
    }
    await this.openSeminarList();
    const places = (await this.readSeminarList()).find((row) => row.title === seminarTitle)?.places;
    if (places !== 'Full') throw new Error(`setup: "${seminarTitle}" is not full (the list shows "${places ?? 'nothing'}")`);
    if ((await this.readPageFrame()).signedIn !== '') await this.signOut();
  }

  /** Books through the pages, as a person would, and takes the link from the mail that confirms it: no test route. */
  async givenBooking(account: SeedAccount, seminarTitle: string, dietaryNeeds: string): Promise<string> {
    await this.signIn(account.address, account.password);
    if ((await this.readPageFrame()).signedIn === '') throw new Error(`setup: ${account.address} could not sign in`);
    try {
      await this.bookPlace(seminarTitle, dietaryNeeds);
    } catch (e) {
      throw new Error(`setup: ${(e as Error).message}`, { cause: e });
    }
    const links = (await this.readMail(seminarTitle, account.address)).map((mail) => mail.link);
    if (links.length !== 1 || !links[0]) {
      throw new Error(`setup: booking "${seminarTitle}" for ${account.address} did not bring one mail with a cancel link (${links.length} mails)`);
    }
    return links[0];
  }
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October',
  'November', 'December'];

/**
 * Parses a date as this application writes it, on the list ("Tue 8 Dec 2026") or in full on the booking page ("Tuesday
 * 8 December 2026"), into a plain date ("2026-12-08"). The weekday is not checked: the reading keeps the date's value
 * only. Returns the text unchanged when it is not a date in either form.
 */
function plainDate(shown: string): string {
  const parts = /^[A-Za-z]+ (\d{1,2}) ([A-Za-z]+) (\d{4})$/.exec(shown);
  if (!parts) return shown;
  const [, day = '', name = '', year = ''] = parts;
  const month = MONTHS.findIndex((m) => name === m || name === m.slice(0, 3));
  if (month < 0) return shown;
  return `${year}-${String(month + 1).padStart(2, '0')}-${day.padStart(2, '0')}`;
}
