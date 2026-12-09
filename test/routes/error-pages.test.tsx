import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ErrorBoundary } from "../../app/root.tsx";
import NotFound from "../../app/routes/not-found.tsx";
import { BACK_TO_LIST, BOOKING_NOT_FOUND, DATABASE_NOT_AVAILABLE, NOT_FOUND, UNEXPECTED_ERROR } from "../../app/domain/wording.ts";

// A15, S-01.03.06: the pages shown when no page can be: the database not available, the generic error, not found.

/** An error answer as React Router hands it to the boundary (what isRouteErrorResponse recognises). */
const answer = (status: number) => ({ status, statusText: "", data: null, internal: false });
const frame = { siteName: "Staff Development Seminars", contactEmail: "staffdev@example.org", signedInName: null, formToken: "t" };
type Props = Parameters<typeof ErrorBoundary>[0];
const render = (error: unknown, loaderData?: typeof frame) =>
  renderToStaticMarkup(<ErrorBoundary {...({ error, loaderData, params: {} } as unknown as Props)} />);

describe("A15: the error pages", () => {
  it("A15: QR-11: the database not available: the message, on a plain page with the way back to the list", () => {
    const html = render(answer(503));
    // React writes the title first; the browser moves it into the document's head.
    expect(html).toBe(
      `<title>Not available</title><main><h1>Not available</h1><p role="alert" data-message="error"><strong>Error:</strong> <span data-message-text="">${DATABASE_NOT_AVAILABLE}</span></p><p><a href="/">${BACK_TO_LIST}</a></p></main>`,
    );
  });

  it("A15: S-04.05.02: any other error: the generic page, which never shows the error's text", () => {
    const html = render(new Error("relation \"seminars\": permission denied for seminars_app"));
    expect(html).toContain(`<h1>${UNEXPECTED_ERROR.title}</h1>`);
    expect(html).toContain(UNEXPECTED_ERROR.text);
    expect(html).not.toContain("permission");
  });

  it("A15: an error after the frame's data was read is shown inside the frame", () => {
    const html = render(new Error("x"), frame);
    expect(html).toContain("<title>Something went wrong - Staff Development Seminars</title>");
    expect(html).toMatch(/<header>.*<strong>Staff Development Seminars<\/strong>.*<\/header><main><h1>Something went wrong<\/h1>/);
    expect(html).toContain("Questions about a seminar? Contact staffdev@example.org");
  });
});

describe("S-01.03.06: the not-found page", () => {
  it("S-01.03.06 #1: it says there is no page at the address and links to the list", () => {
    const html = renderToStaticMarkup(<NotFound loaderData={{ bookingNotFound: false }} />);
    expect(html).toBe(
      `<h1>${NOT_FOUND.title}</h1><p role="alert" data-message="error"><strong>Error:</strong> <span data-message-text="">${NOT_FOUND.text}</span></p><p><a href="/">${BACK_TO_LIST}</a></p>`,
    );
  });

  it("A18: for legacy's old cancel address it says the booking could not be found", () => {
    const html = renderToStaticMarkup(<NotFound loaderData={{ bookingNotFound: true }} />);
    expect(html).toContain("<h1>Cancel</h1>");
    expect(html).toContain(BOOKING_NOT_FOUND);
  });

  it("S-01.03.06 #1: an address with no page that reaches the boundary gets the not-found words", () => {
    expect(render(answer(404))).toContain(NOT_FOUND.text);
    expect(render(answer(405))).toContain(NOT_FOUND.text);
  });
});
