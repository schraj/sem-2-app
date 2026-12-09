import type { Route } from "./+types/cancel";
import { requestContext, servicesContext } from "../context.ts";
import { fullDate } from "../domain/dates.ts";
import { LIST_PATH } from "../domain/return-address.ts";
import {
  BACK_TO_LIST,
  BOOKING_NOT_FOUND,
  CANCEL_BUTTON,
  CANCEL_HEADING,
  cancelledMessage,
  cancelQuestion,
  PAGE_TITLES,
  pageTitle,
  SEMINAR_TAKEN_PLACE,
} from "../domain/wording.ts";
import { cancelBooking, cancelView } from "../services/cancelling.ts";
import { Message } from "../ui/Message.tsx";
import { PostForm } from "../ui/PostForm.tsx";

// Cancelling a booking by the link in its confirmation mail (S-03.01, A5). The page needs no account: whoever holds the
// link may cancel (S-03.01.01 #1, #2), so it is not in PAGES_NEEDING_ACCOUNT. The key in the address is the only
// credential (DR-07); it is passed to the service and shown nowhere.

export const meta: Route.MetaFunction = ({ matches }) => {
  const root = matches.find((m) => m?.id === "root")?.loaderData as { siteName: string } | undefined;
  return [{ title: pageTitle(PAGE_TITLES.cancel, root?.siteName ?? "") }];
};

/** What the page says: the question with its form, or one message. */
type Shown = { kind: "question"; question: string; formToken: string } | { kind: "cancelled"; title: string } | { kind: "not-found" | "date-passed" };

/** Opening the link changes nothing (A5, A10): it asks the question, or says why the booking cannot be cancelled. Only what the page shows (A21). */
export async function loader({ params, context }: Route.LoaderArgs): Promise<Shown> {
  const services = context.get(servicesContext);
  const { now, settings, formToken } = context.get(requestContext);
  const view = await cancelView(services.db, params.key, now, settings.timezone);
  if (view.kind !== "cancellable") return { kind: view.kind };
  const b = view.booking;
  return { kind: "question", question: cancelQuestion(b.name, b.title, fullDate(b.date), b.startTime), formToken };
}

/** Confirming cancels (A5, QR-13), on the request's moment (A2); says what came of it. */
export async function action({ params, context }: Route.ActionArgs): Promise<Shown> {
  const services = context.get(servicesContext);
  const { now, settings } = context.get(requestContext);
  return cancelBooking(services.db, params.key, now, settings.timezone);
}

export default function Cancel({ loaderData, actionData }: Pick<Route.ComponentProps, "loaderData" | "actionData">) {
  // After a confirmation the page says what came of it, not what the link now reads as.
  const shown: Shown = actionData ?? loaderData;
  return (
    <>
      <h1>{CANCEL_HEADING}</h1>
      {shown.kind === "question" ? (
        <>
          <p>{shown.question}</p>
          <PostForm formToken={shown.formToken}>
            <button type="submit">{CANCEL_BUTTON}</button>
          </PostForm>
        </>
      ) : shown.kind === "cancelled" ? (
        <Message kind="success">{cancelledMessage(shown.title)}</Message>
      ) : (
        <Message kind="error">{shown.kind === "date-passed" ? SEMINAR_TAKEN_PLACE : BOOKING_NOT_FOUND}</Message>
      )}
      <p>
        <a href={LIST_PATH}>{BACK_TO_LIST}</a>
      </p>
    </>
  );
}
