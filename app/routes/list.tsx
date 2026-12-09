import type { Route } from "./+types/list";
import { requestContext, servicesContext } from "../context.ts";
import { shortDate, todayAt } from "../domain/dates.ts";
import { places } from "../domain/places.ts";
import {
  BOOKING_COLUMN,
  LIST_COLUMNS,
  LIST_HEADING,
  NO_SEMINARS,
  PAGE_TITLES,
  pageTitle,
  placesWording,
  SIGN_UP_LINK,
  signUpFor,
} from "../domain/wording.ts";
import { comingSeminars } from "../services/seminars.ts";

// The seminar list (S-02.01): open to everyone, the same for visitors and signed-in people.

export const meta: Route.MetaFunction = ({ matches }) => {
  const root = matches.find((m) => m?.id === "root")?.loaderData as { siteName: string } | undefined;
  return [{ title: pageTitle(PAGE_TITLES.list, root?.siteName ?? "") }];
};

/** The seminars from the site's today on (A2), each as the list shows it, and nothing else (A21). */
export async function loader({ context }: Route.LoaderArgs) {
  const { db } = context.get(servicesContext);
  const { now, settings } = context.get(requestContext);
  const seminars = await comingSeminars(db, todayAt(now, settings.timezone));
  return {
    seminars: seminars.map((s) => {
      const p = places(s.capacity, s.taken);
      return { id: s.id, date: shortDate(s.date), time: s.startTime, title: s.title, room: s.room, places: placesWording(p), full: p.full };
    }),
  };
}

export default function List({ loaderData }: Pick<Route.ComponentProps, "loaderData">) {
  const { seminars } = loaderData;
  return (
    <>
      <h1>{LIST_HEADING}</h1>
      {seminars.length === 0 ? (
        <p>{NO_SEMINARS}</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th scope="col">{LIST_COLUMNS.date}</th>
              <th scope="col">{LIST_COLUMNS.time}</th>
              <th scope="col">{LIST_COLUMNS.title}</th>
              <th scope="col">{LIST_COLUMNS.room}</th>
              <th scope="col">{LIST_COLUMNS.places}</th>
              <th scope="col" aria-label={BOOKING_COLUMN}></th>
            </tr>
          </thead>
          <tbody>
            {seminars.map((s) => (
              <tr key={s.id}>
                <td>{s.date}</td>
                <td>{s.time}</td>
                <td>{s.title}</td>
                <td>{s.room}</td>
                {/* "Full" is a word, set in bold; it never rests on colour (S-01.03.05 #3, QR-25). */}
                <td>{s.full ? <strong>{s.places}</strong> : s.places}</td>
                <td>
                  <a href={`/seminars/${s.id}/book`} aria-label={signUpFor(s.title)}>
                    {SIGN_UP_LINK}
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
