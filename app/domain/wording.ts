// The words the requirements fix (docs/system-design.md §6.1), kept in one place (A1). Wording a requirement fixes is
// `required`: change it only with the owner's decision.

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
