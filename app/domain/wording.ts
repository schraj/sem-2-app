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
