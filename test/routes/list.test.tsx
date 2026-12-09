import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import List from "../../app/routes/list.tsx";

type Row = { id: number; date: string; time: string; title: string; room: string; places: string; full: boolean };
const row = (more: Partial<Row> = {}): Row => ({
  id: 3,
  date: "Tue 8 Dec 2026",
  time: "09:30",
  title: "Introduction to Research Data Management",
  room: "Library Seminar Room",
  places: "23 left",
  full: false,
  ...more,
});
const render = (seminars: Row[]) => renderToStaticMarkup(<List loaderData={{ seminars }} />);

describe("the seminar list (S-02.01)", () => {
  it("S-02.01.02 #5: the table's columns are headed Date, Time, Seminar, Room and Places, and the column of links has a name but no visible heading", () => {
    expect(render([row()])).toContain(
      '<thead><tr><th scope="col">Date</th><th scope="col">Time</th><th scope="col">Seminar</th><th scope="col">Room</th><th scope="col">Places</th><th scope="col" aria-label="Booking"></th></tr></thead>',
    );
  });

  it("S-02.01.02 #1a, #2: each seminar shows its date, start time, title, room and places, in that order", () => {
    expect(render([row()])).toContain(
      "<tr><td>Tue 8 Dec 2026</td><td>09:30</td><td>Introduction to Research Data Management</td><td>Library Seminar Room</td><td>23 left</td>",
    );
  });

  it("S-02.01.02 #4: every seminar, full ones included, offers a link on to booking it, named for the seminar", () => {
    const html = render([row({ id: 3 }), row({ id: 7, title: "Ethics in Fieldwork", places: "Full", full: true })]);
    expect(html).toContain('<a href="/seminars/3/book" aria-label="Sign up for Introduction to Research Data Management">Sign up</a>');
    expect(html).toContain('<a href="/seminars/7/book" aria-label="Sign up for Ethics in Fieldwork">Sign up</a>');
  });

  it("S-02.01.03 #3, S-01.03.05 #3: a full seminar says 'Full' in words, set in bold, with no colour of its own", () => {
    const html = render([row({ places: "Full", full: true })]);
    expect(html).toContain("<td><strong>Full</strong></td>");
    expect(html).not.toMatch(/style=|class=/);
  });

  it("S-02.01.02 #6: seminar text is shown as typed, never as markup", () => {
    const html = render([row({ title: "<b>Tea & cake</b>", time: "<i>10:00</i>", room: "Room \"A\" & B" })]);
    expect(html).toContain("<td>&lt;b&gt;Tea &amp; cake&lt;/b&gt;</td>");
    expect(html).toContain("<td>&lt;i&gt;10:00&lt;/i&gt;</td>");
    expect(html).toContain("<td>Room &quot;A&quot; &amp; B</td>");
    expect(html).not.toContain("<b>");
  });

  it("S-02.01.02 #2: a missing start time or room is an empty cell", () => {
    expect(render([row({ time: "", room: "" })])).toContain("<td>Tue 8 Dec 2026</td><td></td><td>Introduction to Research Data Management</td><td></td>");
  });

  it("S-02.01.01 #3a: the seminars are shown in the order the loader gives", () => {
    const html = render([row({ id: 1, title: "B" }), row({ id: 2, title: "A" })]);
    expect(html.indexOf("/seminars/1/book")).toBeLessThan(html.indexOf("/seminars/2/book"));
  });

  it("S-02.01.01 #5: with no seminars the list says so, and shows no table", () => {
    const html = render([]);
    expect(html).toBe("<h1>Upcoming seminars</h1><p>There are no seminars planned at the moment.</p>");
  });
});
