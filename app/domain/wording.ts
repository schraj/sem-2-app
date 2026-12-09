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

/** A cancel link that names no booking, or one already cancelled or removed (S-03.01.04 #1); also legacy's old cancel address (DR-13). */
export const BOOKING_NOT_FOUND = "This booking could not be found, or it has already been cancelled.";

/** Every page while the database cannot be reached (S-04.05.01 #1a, QR-11). */
export const DATABASE_NOT_AVAILABLE = "Database not available. Please try again later.";
export const NOT_AVAILABLE_TITLE = "Not available";

/** The page for an address that names no page (S-01.03.06). */
export const NOT_FOUND = { title: "Not found", text: "There is no page at this address." } as const;

/** The page for any other unexpected error (S-04.05.02). */
export const UNEXPECTED_ERROR = { title: "Something went wrong", text: "Please try again later." } as const;

/** The way back to the list from a page that could not be shown. */
export const BACK_TO_LIST = "Back to the seminar list";
