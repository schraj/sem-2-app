// The confirmation mail's text (A1, A6, S-02.03.01, S-02.03.02): made from the stored booking, its seminar and the
// settings. Sending it is the mail service's work.

import { fullDate } from "./dates.ts";

/** The path of a booking's cancel link (DR-07): the key from the mail, never a booking number (B-10). */
export const cancelPath = (key: string) => `/bookings/${key}/cancel`;

/**
 * The cancel link: the configured site address (scheme, host and port: it has no path, DR-09) followed by the
 * booking's cancel path, with one slash between them (B-15). Never built from a request (A6, QR-16a).
 */
export const cancelLink = (siteOrigin: string, key: string) => `${siteOrigin}${cancelPath(key)}`;

export type ConfirmationFacts = {
  /** The account's address: the one recipient. */
  to: string;
  /** The `mail_from` setting. */
  from: string;
  /** The name copied onto the booking when it was made (S-02.03.02 #3). */
  name: string;
  title: string;
  date: Temporal.PlainDate;
  /** As stored (S-02.03.02 #2). */
  startTime: string;
  room: string;
  /** The configured site address's origin. */
  siteOrigin: string;
  /** The booking's cancel key (DR-07). */
  key: string;
};

export type ConfirmationMail = { to: string; from: string; subject: string; text: string };

/**
 * The mail that confirms a booking: to the account's address only, from the `mail_from` setting, subject "Your place
 * at: <title>", and the body line for line as legacy writes it (`signup.php:50-58`), with the cancel link of DR-07.
 * The closing line is fixed text (S-02.03.02 #4).
 */
export function confirmationMail(f: ConfirmationFacts): ConfirmationMail {
  const text =
    `Dear ${f.name},\n\n` +
    "Thank you for signing up. Your place is booked:\n\n" +
    `  ${f.title}\n` +
    `  ${fullDate(f.date)} at ${f.startTime}\n` +
    `  ${f.room}\n\n` +
    "If you can no longer come, please cancel so that someone else can have the place:\n" +
    `${cancelLink(f.siteOrigin, f.key)}\n\n` +
    "Staff Development\n";
  return { to: f.to, from: f.from, subject: `Your place at: ${f.title}`, text };
}
