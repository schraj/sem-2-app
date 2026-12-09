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
};

/**
 * Domain actions and readers shared by every target. Add what the specs need and implement it in every
 * driver. Drivers navigate, fill in and read; they never assert, and never translate one target's values
 * into another's.
 */
export interface Driver {
  loginAs(role: string): Promise<void>;
  /** Opens the list of seminars, as a visitor would from the site's address. */
  openSeminarList(): Promise<void>;
  /** Reads the frame of the page now shown. */
  readPageFrame(): Promise<PageFrame>;
}

export type DriverClass = new (page: Page, target: TargetInfo) => Driver;

export function password(a: Account): string {
  const p = a.password ?? (a.passwordEnv ? process.env[a.passwordEnv] : undefined);
  if (p === undefined) throw new Error(`no password for ${a.username}: set ${a.passwordEnv ?? 'password'}`);
  return p;
}
