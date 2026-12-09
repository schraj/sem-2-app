import { data } from "react-router";
import type { Route } from "./+types/not-found";
import { notFoundContext } from "../context.ts";
import { BACK_TO_LIST, BOOKING_NOT_FOUND, NOT_FOUND, PAGE_TITLES, pageTitle } from "../domain/wording.ts";
import { Message } from "../ui/Message.tsx";

// Every address that names no page (S-01.03.06): status 404 and this page, inside the frame, with the way back to the
// list. Legacy's old cancel address shows it with the words for a booking that cannot be found (DR-13).

const words = (bookingNotFound: boolean) =>
  bookingNotFound ? { title: PAGE_TITLES.cancel, text: BOOKING_NOT_FOUND } : { title: NOT_FOUND.title, text: NOT_FOUND.text };

export const meta: Route.MetaFunction = ({ matches, loaderData }) => {
  const root = matches.find((m) => m?.id === "root")?.loaderData as { siteName: string } | undefined;
  return [{ title: pageTitle(words(loaderData?.bookingNotFound ?? false).title, root?.siteName ?? "") }];
};

export function loader({ context }: Route.LoaderArgs) {
  return data({ bookingNotFound: context.get(notFoundContext) === "booking not found" }, { status: 404 });
}

export default function NotFound({ loaderData }: Pick<Route.ComponentProps, "loaderData">) {
  const { title, text } = words(loaderData.bookingNotFound);
  return (
    <>
      <h1>{title}</h1>
      <Message kind="error">{text}</Message>
      <p>
        <a href="/">{BACK_TO_LIST}</a>
      </p>
    </>
  );
}
