import type { Page } from '@playwright/test';
import type { SeedAccount } from '../seed';
import type { Mail } from './mail';

export type { Mail } from './mail';

export type Account = { username: string; password?: string; passwordEnv?: string };

/** What a driver knows about its target, from e2e/targets.json. */
export type TargetInfo = { accounts: Record<string, Account>; mailURL?: string };

/** The parts every page shows around its content (S-01.03.01, S-01.03.03). */
export type PageFrame = {
  /** The site name at the top of the page. */
  siteName: string;
  /** The browser title. */
  title: string;
  /** The line at the end of the page. */
  footer: string;
  /**
   * The words that say who is signed in, as shown ("Signed in as Anna Berg"), without the controls beside them;
   * '' when the frame says nobody is.
   */
  signedIn: string;
  /** The names of the links and buttons the frame offers for signing in or out ("Sign in", "Sign out"). */
  accountActions: string[];
};

/** A page asking the person to sign in. */
export type SignInRequest = {
  /** The line that says what to do about a forgotten password, as shown. */
  forgottenPasswordHelp: string;
};

/** One seminar as the list of coming seminars shows it (S-02.01.02, S-02.01.03), each value as shown but the date. */
export type ListedSeminar = {
  /**
   * The date the list shows, parsed from the target's display format into a plain date ("2026-12-22"); the text as
   * shown when it cannot be parsed.
   */
  date: string;
  /** The start time. */
  time: string;
  title: string;
  room: string;
  /** What the list says about places: the number left with its word, or the word for no places. */
  places: string;
};

/** What the page for booking a place on one seminar shows (S-02.02.02, S-02.02.03). */
export type BookingPage = {
  /** The seminar's title. */
  title: string;
  /**
   * The date the page says it takes place, parsed from the target's display format into a plain date ("2026-12-22");
   * the text as shown when it cannot be parsed.
   */
  date: string;
  /** The start time, as shown. */
  time: string;
  /** The room, as shown. */
  room: string;
  /** The seminar's description, with its line breaks as "\n"; '' when the page shows none. */
  description: string;
  /** The line naming who the booking is for, as shown; '' when the page offers no booking. */
  bookingFor: string;
  /** The labels of the fields the person can fill in to book, in order. */
  fields: string[];
  /** The line stating when booking closes, as shown; '' when there is none. */
  deadline: string;
  /** Whether the page lets the person book (a control that submits a booking). */
  offersBooking: boolean;
};

/** What the page reached by a cancel link shows (S-02.03.03, F-03.01). */
export type Cancellation = {
  /** The question that asks the person to confirm the cancellation, as shown; '' when there is none. */
  question: string;
  /** Whether the page offers a control that cancels the booking. */
  offersCancel: boolean;
  /** The name of the control that cancels the booking, as shown; '' when there is none. */
  cancelControl: string;
};

/**
 * Domain actions and readers shared by every target. Add what the specs need and implement it in every
 * driver. Drivers navigate, fill in and read; they never assert, and never translate one target's values
 * into another's.
 */
export interface Driver {
  /** Signs in as one of the requirements' roles, with the target's account for it (setup: throws `setup: …`). */
  loginAs(role: string): Promise<void>;
  /** Opens sign-in, as a person would who chose to sign in, and submits this address and password as typed. */
  signIn(address: string, password: string): Promise<void>;
  /** Signs out with the control the page frame offers. */
  signOut(): Promise<void>;
  /** Opens sign-in, as a person would who chose to sign in, without submitting anything. */
  openSignIn(): Promise<void>;
  /** Opens the list of seminars, as a visitor would from the site's address. */
  openSeminarList(): Promise<void>;
  /** Opens the page for booking a place on the seminar with this title, from the seminar list. */
  openBooking(seminarTitle: string): Promise<void>;
  /** Books a place on the seminar with this title, from the seminar list, with these dietary needs. */
  bookPlace(seminarTitle: string, dietaryNeeds?: string): Promise<void>;
  /** Reads the frame of the page now shown. */
  readPageFrame(): Promise<PageFrame>;
  /** The messages the page now shown gives about what just happened (refusals and confirmations), as shown. */
  readMessages(): Promise<string[]>;
  /** Reads the sign-in the page now shown asks for; null when it does not ask the person to sign in. */
  readSignInRequest(): Promise<SignInRequest | null>;
  /**
   * Signs in on the sign-in the page now shows (where the site sent the person), with this address and password as
   * typed, so the site can take the person on to where they were going.
   */
  completeSignIn(address: string, password: string): Promise<void>;
  /** Reads the list of coming seminars now shown, in the order shown. */
  readSeminarList(): Promise<ListedSeminar[]>;
  /** Reads the page for booking a place now shown. */
  readBookingPage(): Promise<BookingPage>;
  /**
   * The mails that arrived after this driver's last booking or cancelling began and that name this seminar, oldest
   * first; with `recipient`, only those sent to that address. Waits for the first one with a bound, and returns [] when
   * none has come.
   */
  readMail(seminarTitle: string, recipient?: string): Promise<Mail[]>;
  /** Follows a cancel link from a confirmation mail, as found in the mail. */
  openCancellation(cancelLink: string): Promise<void>;
  /**
   * Opens a cancel address of this application that names no booking, as a person would whose link was mistyped or
   * cut short.
   */
  openCancellationOfNoBooking(): Promise<void>;
  /** Reads the cancellation the page now shown offers. */
  readCancellation(): Promise<Cancellation>;
  /**
   * Follows a cancel link from a confirmation mail and confirms the cancellation. When the page offers no way to
   * cancel, nothing is submitted: the page is left to say why.
   */
  cancelBooking(cancelLink: string): Promise<void>;
  /**
   * Confirms the cancellation the page now shown offers, as a person would who opened the link earlier and confirms
   * only now. When the page offers no way to cancel, nothing is submitted.
   */
  confirmCancellation(): Promise<void>;
  /**
   * Follows a cancel link in another tab of the same browser, confirms the cancellation there and closes that tab;
   * the page shown in this tab stays as it was.
   */
  cancelBookingInAnotherTab(cancelLink: string): Promise<void>;
  /**
   * Every mail that arrived after this driver's last booking or cancelling began, to anyone and whatever it names,
   * oldest first. Waits for the first one with a bound, and returns [] when none has come.
   */
  readAnyMail(): Promise<Mail[]>;
  /**
   * Setup: makes sure the seminar has more bookings that are not cancelled than it has places, by booking one for this
   * account when it has not. The account must hold no seed booking on the seminar; it ends signed out.
   */
  givenSeminarOverCapacity(seminarTitle: string, account: SeedAccount): Promise<void>;
  /**
   * Setup: signs in as the account, books a place on the seminar with these dietary needs, and returns the cancel link
   * of the one mail that confirms it. Throws `setup: …` when no such mail comes. The account ends signed in.
   */
  givenBooking(account: SeedAccount, seminarTitle: string, dietaryNeeds: string): Promise<string>;
}

export type DriverClass = new (page: Page, target: TargetInfo) => Driver;

export function password(a: Account): string {
  const p = a.password ?? (a.passwordEnv ? process.env[a.passwordEnv] : undefined);
  if (p === undefined) throw new Error(`no password for ${a.username}: set ${a.passwordEnv ?? 'password'}`);
  return p;
}
