import { LIST_PATH, returnAddress, signInAddress } from "./domain/return-address.ts";

// Legacy's addresses (DR-13, A18, QR-27), answered in this one place; server.ts mounts it once, in front of the pages.
// No data is carried over from legacy, so no old address can lead to the record it named:
//   /index.php            permanent redirect to the list
//   /login.php            permanent redirect to sign-in; a `next` passed on only if it is a path of this application
//   /signup.php?id=…      to the list (legacy's seminar N is not seminar N here)
//   /logout.php           to the list, without signing out (signing out is a form, B-07)
//   /cancel.php?id=…      not found, with the words for a booking that cannot be found
// Any other address with a file extension names no page: it gets the not-found page like any unknown address.

export type OldAddressAnswer =
  | { kind: "redirect"; status: 301 | 302; location: string }
  /** The not-found page, saying that the booking could not be found. */
  | { kind: "booking not found" };

/**
 * The answer to a GET or HEAD of legacy's address `pathname` with query `search`, or null when `pathname` is not one
 * of legacy's pages. `siteUrl` is the configured site address, against which a `next` is judged.
 */
export function oldAddressAnswer(pathname: string, search: URLSearchParams, siteUrl: URL): OldAddressAnswer | null {
  switch (pathname) {
    case "/index.php":
      return { kind: "redirect", status: 301, location: LIST_PATH };
    case "/login.php": {
      const next = returnAddress(search.get("next"), siteUrl);
      return { kind: "redirect", status: 301, location: next === LIST_PATH ? "/sign-in" : signInAddress(next) };
    }
    // Not permanent: where these lead may change once the owner has used the new pages (DR-13's attack).
    case "/signup.php":
    case "/logout.php":
      return { kind: "redirect", status: 302, location: LIST_PATH };
    case "/cancel.php":
      return { kind: "booking not found" };
    default:
      return null;
  }
}
