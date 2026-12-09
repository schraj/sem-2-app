import { data, redirect } from "react-router";
import type { Route } from "./+types/book";
import { requestContext, servicesContext } from "../context.ts";
import { bookingOpen } from "../domain/booking.ts";
import { fullDate } from "../domain/dates.ts";
import { LIST_PATH } from "../domain/return-address.ts";
import {
  ALREADY_BOOKED,
  BACK_TO_LIST,
  BOOK_BUTTON,
  BOOKING_FOR,
  bookedMailFailed,
  bookedMailSent,
  CLOSED,
  deadlineLine,
  DIETARY_LABEL,
  FULL,
  PAGE_TITLES,
  pageTitle,
  whenAndWhere,
} from "../domain/wording.ts";
import { bookAndConfirm, offeredSeminar } from "../services/bookings.ts";
import { Message } from "../ui/Message.tsx";
import { PostForm } from "../ui/PostForm.tsx";

// Booking a place (S-02.02, S-02.03). The page needs an account (PAGES_NEEDING_ACCOUNT, A9); the request middleware
// has checked the session and the form token before the loader or the action runs.

export const meta: Route.MetaFunction = ({ matches }) => {
  const root = matches.find((m) => m?.id === "root")?.loaderData as { siteName: string } | undefined;
  return [{ title: pageTitle(PAGE_TITLES.book, root?.siteName ?? "") }];
};

const LARGEST_ID = 2_147_483_647;

/** The seminar number in the address, or null when it is not one (S-02.02.01 #2, #5). */
function seminarNumber(param: string | undefined): number | null {
  if (param === undefined || !/^[1-9][0-9]{0,9}$/.test(param)) return null;
  const n = Number(param);
  return n <= LARGEST_ID ? n : null;
}

/** The account the request middleware found; a page in its declared list is never reached without one. */
function signedIn(account: { id: number; name: string } | null): { id: number; name: string } {
  if (account === null) throw new Error("the booking page was reached without an account: it must be in PAGES_NEEDING_ACCOUNT");
  return account;
}

/**
 * What the page shows and nothing else (A21): the seminar, who the booking is for, whether booking is open (A2: the
 * request's moment, in the site's zone) and the deadline. A number that names no offered seminar leads to the list.
 */
export async function loader({ params, context }: Route.LoaderArgs) {
  const services = context.get(servicesContext);
  const { now, settings, account, formToken } = context.get(requestContext);
  const name = signedIn(account).name;
  const id = seminarNumber(params.id);
  const seminar = id === null ? null : await offeredSeminar(services.db, id);
  if (seminar === null) throw redirect(LIST_PATH);
  const closeHour = services.config.bookingCloseHour;
  return {
    title: seminar.title,
    when: whenAndWhere(fullDate(seminar.date), seminar.startTime, seminar.room),
    description: seminar.description,
    bookingFor: name,
    open: bookingOpen(seminar.date, now, closeHour, settings.timezone),
    deadline: deadlineLine(closeHour),
    formToken,
  };
}

/** Books (A4) and sends the mail (A6); says what came of it. */
export async function action({ params, request, context }: Route.ActionArgs) {
  const services = context.get(servicesContext);
  const { settings, account } = context.get(requestContext);
  const accountId = signedIn(account).id;
  const id = seminarNumber(params.id);
  if (id === null) throw redirect(LIST_PATH);
  const form = await request.formData();
  const result = await bookAndConfirm(services, { seminarId: id, accountId, dietary: form.get("dietary") }, settings);
  if (result.kind === "not-offered") throw redirect(LIST_PATH);
  return data(result);
}

type Outcome = Awaited<ReturnType<typeof action>>["data"];

export default function Book({ loaderData, actionData }: Pick<Route.ComponentProps, "loaderData" | "actionData">) {
  const page = loaderData;
  const outcome = actionData as Outcome | undefined;
  const lines = page.description === "" ? [] : page.description.split(/\r\n|\r|\n/);
  return (
    <>
      <h1>{page.title}</h1>
      <p>{page.when}</p>
      {lines.length > 0 && (
        <p>
          {lines.map((line, i) => (
            <span key={i}>
              {i > 0 && <br />}
              {line}
            </span>
          ))}
        </p>
      )}
      {outcome?.kind === "booked" ? (
        <>
          <Message kind="success">{outcome.mailSent ? bookedMailSent(outcome.address) : bookedMailFailed(outcome.address)}</Message>
          <p>
            <a href={LIST_PATH}>{BACK_TO_LIST}</a>
          </p>
        </>
      ) : outcome?.kind === "closed" || !page.open ? (
        // Closed says only that (S-02.02.03 #3, #4), whatever else the request would have met.
        <>
          <Message kind="error">{CLOSED}</Message>
          <p>
            <a href={LIST_PATH}>{BACK_TO_LIST}</a>
          </p>
        </>
      ) : (
        <>
          {outcome?.kind === "already-booked" && <Message kind="error">{ALREADY_BOOKED}</Message>}
          {outcome?.kind === "full" && <Message kind="error">{FULL}</Message>}
          <PostForm formToken={page.formToken}>
            <p>
              {BOOKING_FOR} <strong>{page.bookingFor}</strong>
            </p>
            <label>
              {DIETARY_LABEL}
              <textarea name="dietary" rows={3} />
            </label>
            <button type="submit">{BOOK_BUTTON}</button>
          </PostForm>
          <p>
            <small>{page.deadline}</small>
          </p>
        </>
      )}
    </>
  );
}
