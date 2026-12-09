import { pageTitle } from "../domain/wording.ts";

/** What React Router gives a route's `meta`: the matched routes, the root's among them. */
type Matches = ReadonlyArray<{ id: string; loaderData?: unknown } | undefined>;

/** A page's document title, "<page> - <site name>", the site name as the root loader read it for this request. */
export function titleMeta(matches: Matches, page: string): [{ title: string }] {
  const root = matches.find((m) => m?.id === "root")?.loaderData as { siteName: string } | undefined;
  return [{ title: pageTitle(page, root?.siteName ?? "") }];
}
