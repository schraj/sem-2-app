// The words the requirements fix (docs/system-design.md §6.1), kept in one place (A1). Wording a requirement fixes is
// `required`: change it only with the owner's decision.

import type { Places } from "./places.ts";

/** The browser title of a page: "<page title> - <site name>" (S-01.03.01 #2). */
export const pageTitle = (page: string, siteName: string) => `${page} - ${siteName}`;

export const PAGE_TITLES = {
  list: "Seminars",
  signIn: "Sign in",
  book: "Sign up",
  cancel: "Cancel",
} as const;

/** Every page's footer (S-01.03.03 #1). A missing contact address leaves the line ending after "Contact". */
export const footerLine = (contactEmail: string) => `Questions about a seminar? Contact ${contactEmail}`.trimEnd();

/** Every refused sign-in, whatever the reason (S-01.01.03 #1, #2): the words do not tell which case applied (A3). */
export const SIGN_IN_REFUSED = "Sorry, that email address and password do not match our records.";

/** A sign-in refused by the per-client limit (approved change, DR-12; docs/differences.md row 4). */
export const CLIENT_LIMIT_REACHED = "Too many sign-in attempts from this connection. Please try again later.";

/** The sign-in page's line for a forgotten password (S-01.03.04 #1). */
export const forgottenPasswordLine = (contactEmail: string) => `Forgotten your password? Please email ${contactEmail}.`;

/** The frame's words when someone is signed in (S-01.03.02 #1a). */
export const signedInAs = (name: string) => `Signed in as ${name}`;

/** The words that say what kind of message a message is, so that colour is never the only signal (QR-25, A17). */
export const MESSAGE_KINDS = { error: "Error:", success: "Success:" } as const;

/** The list's heading (legacy's, `index.php:15`). */
export const LIST_HEADING = "Upcoming seminars";

/** The list when no seminar is dated today or later (S-02.01.01 #5). */
export const NO_SEMINARS = "There are no seminars planned at the moment.";

/** The list's column headings (S-02.01.02 #5). */
export const LIST_COLUMNS = { date: "Date", time: "Time", title: "Seminar", room: "Room", places: "Places" } as const;

/** What the list says about a seminar's places (S-02.01.03 #2, #3): "<n> left", or "Full". */
export const placesWording = (p: Places): string => (p.full ? "Full" : `${p.left} left`);

/** The list's way on to booking a seminar: the visible words, and the name that says which seminar (QR-24). */
export const SIGN_UP_LINK = "Sign up";
export const signUpFor = (title: string) => `Sign up for ${title}`;
/** The name of the list's column of booking links, which shows no heading (as legacy's, `index.php:21`). */
export const BOOKING_COLUMN = "Booking";

/** Every page while the database cannot be reached (S-04.05.01 #1a, QR-11). */
export const DATABASE_NOT_AVAILABLE = "Database not available. Please try again later.";
export const NOT_AVAILABLE_TITLE = "Not available";

/** The page for an address that names no page (S-01.03.06). */
export const NOT_FOUND = { title: "Not found", text: "There is no page at this address." } as const;

/** The page for any other unexpected error (S-04.05.02). */
export const UNEXPECTED_ERROR = { title: "Something went wrong", text: "Please try again later." } as const;

/** Booking refused: the account already holds a live booking on the seminar (S-02.02.04 #1a). */
export const ALREADY_BOOKED = "You already have a place on this seminar.";

/** Booking refused: no place left (S-02.02.05 #1a). */
export const FULL = "Sorry, this seminar is full.";

/** Booking closed (S-02.02.03 #3): said alone, with no other message. */
export const CLOSED = "Sign-up for this seminar has closed.";

/** A booking made, and its mail sent (S-02.02.08 #4). */
export const bookedMailSent = (address: string) => `Thank you, your place is booked. A confirmation has been sent to ${address}.`;

/** A booking made whose mail could not be sent: the page does not say it was (B-13, A6). */
export const bookedMailFailed = (address: string) => `Thank you, your place is booked. We could not send the confirmation mail to ${address}.`;

/** Who the booking is for (S-02.02.02 #3): the words before the name, which the page sets in bold. */
export const BOOKING_FOR = "Name:";

/** The booking page's one field (S-02.02.02 #4). */
export const DIETARY_LABEL = "Dietary needs (optional)";

/** The button that books (legacy's, `signup.php:86`). */
export const BOOK_BUTTON = "Sign up";

/**
 * The deadline while booking is open (S-02.02.02 #5): the configured hour, without a leading zero, as legacy writes it
 * (`signup.php:88`).
 */
export const deadlineLine = (closeHour: number) => `Sign-up closes at ${closeHour}:00 the day before.`;

/**
 * The way back to the list from a page where nothing more can be done: the booking page once refused (legacy's,
 * `signup.php:76,79`), and a page that could not be shown.
 */
export const BACK_TO_LIST = "Back to the list";

/** The line saying when and where a seminar takes place (S-02.02.02 #1a, #1b): "<full date> at <time>, <room>". */
export const whenAndWhere = (date: string, time: string, room: string) => `${date} at ${time}, ${room}`;

/** The cancel page's heading, whatever the link comes to (S-03.01.02 #4, legacy's `cancel.php:20`). */
export const CANCEL_HEADING = "Cancel a place";

/**
 * The question the cancel link asks of a booking that can be cancelled (S-03.01.02 #1, #2): the name copied onto the
 * booking, the seminar's title, its date in full and its start time as stored.
 */
export const cancelQuestion = (name: string, title: string, date: string, startTime: string) =>
  `Cancel the place for ${name} at ${title} on ${date} at ${startTime}?`;

/** The control that cancels (S-03.01.02 #3). */
export const CANCEL_BUTTON = "Yes, cancel my place";

/** A booking cancelled (S-03.01.03 #2). */
export const cancelledMessage = (title: string) => `Your place at ${title} has been cancelled. Thank you for letting us know.`;

/**
 * A cancel link that names no booking, or a booking already cancelled or of a removed seminar (S-03.01.04 #1, #2): one
 * message, which does not say which case applied (S-03.01.04 #3). Also legacy's old cancel address (DR-13).
 */
export const BOOKING_NOT_FOUND = "This booking could not be found, or it has already been cancelled.";

/** Cancelling refused from the day after the seminar's date (approved change, #12; docs/differences.md row 1). */
export const SEMINAR_TAKEN_PLACE = "This seminar has already taken place, so the place can no longer be cancelled.";
