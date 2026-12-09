// The return-address rule (A9): where a person goes after signing in.

/** The seminar list: where a person goes when there is no return address, or one that is not followed. */
export const LIST_PATH = "/";

/**
 * The path and query to send a person to after signing in, given the `next` they came with and the configured site
 * address. `next` is followed only when, resolved against the site address, it has the site's origin; otherwise, or
 * when it is missing or empty, the list.
 */
export function returnAddress(next: string | null | undefined, siteUrl: URL): string {
  if (!next) return LIST_PATH;
  let resolved: URL;
  try {
    resolved = new URL(next, siteUrl);
  } catch {
    return LIST_PATH;
  }
  if (resolved.origin !== siteUrl.origin) return LIST_PATH;
  const path = `${resolved.pathname}${resolved.search}`;
  // A path that starts with two slashes (or a slash and a backslash) would be read by a browser as another site.
  if (!path.startsWith("/") || path.startsWith("//") || path.startsWith("/\\")) return LIST_PATH;
  return path;
}

/** The address of sign-in that brings the person back to `pathAndQuery` afterwards. */
export function signInAddress(pathAndQuery: string): string {
  return `/sign-in?next=${encodeURIComponent(pathAndQuery)}`;
}
