import type { Route } from "./+types/list";
import { PAGE_TITLES, pageTitle } from "../domain/wording.ts";

export const meta: Route.MetaFunction = ({ matches }) => {
  const root = matches.find((m) => m?.id === "root")?.loaderData as { siteName: string } | undefined;
  return [{ title: pageTitle(PAGE_TITLES.list, root?.siteName ?? "") }];
};

// The seminar list (S-02.01). Its rows come with the work item that builds the list.
export default function List() {
  return <h1>{PAGE_TITLES.list}</h1>;
}
