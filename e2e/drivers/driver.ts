import type { Page } from '@playwright/test';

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
}

export type DriverClass = new (page: Page, target: TargetInfo) => Driver;

export function password(a: Account): string {
  const p = a.password ?? (a.passwordEnv ? process.env[a.passwordEnv] : undefined);
  if (p === undefined) throw new Error(`no password for ${a.username}: set ${a.passwordEnv ?? 'password'}`);
  return p;
}
