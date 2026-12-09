import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import Cancel from "../../app/routes/cancel.tsx";

// The cancel page's markup in each of its states (S-03.01, A17): every message through the shared component, and the
// heading and the way back on every outcome.

type Shown = { kind: "question"; question: string; formToken: string } | { kind: "cancelled"; title: string } | { kind: "not-found" | "date-passed" };
const render = (loaderData: Shown, actionData?: Shown) => renderToStaticMarkup(<Cancel loaderData={loaderData as never} actionData={actionData as never} />);

const HEADING = "<h1>Cancel a place</h1>";
const BACK = '<p><a href="/">Back to the list</a></p>';
const QUESTION: Shown = {
  kind: "question",
  question: "Cancel the place for Anna Berg at Copyright for Teaching on Tuesday 15 December 2026 at 15:00?",
  formToken: "tok",
};

describe("the cancel page (S-03.01)", () => {
  it("S-03.01.02 #1, #3, #4: the question, a form with its token and the one button, the heading and the way back", () => {
    expect(render(QUESTION)).toBe(
      HEADING +
        "<p>Cancel the place for Anna Berg at Copyright for Teaching on Tuesday 15 December 2026 at 15:00?</p>" +
        '<form method="post"><input type="hidden" name="form_token" value="tok"/><button type="submit">Yes, cancel my place</button></form>' +
        BACK,
    );
  });

  it("S-03.01.03 #2, S-03.01.02 #4: cancelled: the message naming the seminar, no form", () => {
    const html = render({ kind: "not-found" }, { kind: "cancelled", title: "Copyright for Teaching" });
    expect(html).toBe(
      HEADING +
        '<p role="status" data-message="success"><strong>Success:</strong> <span data-message-text="">Your place at Copyright for Teaching has been cancelled. Thank you for letting us know.</span></p>' +
        BACK,
    );
  });

  it("S-03.01.04 #1, #2, #3: not found: the one message, no form, on opening and on confirming alike", () => {
    const html =
      HEADING +
      '<p role="alert" data-message="error"><strong>Error:</strong> <span data-message-text="">This booking could not be found, or it has already been cancelled.</span></p>' +
      BACK;
    expect(render({ kind: "not-found" })).toBe(html);
    expect(render(QUESTION, { kind: "not-found" })).toBe(html);
  });

  it("S-03.01.05 #2: the seminar's date passed: its message, no form, on opening and on confirming alike", () => {
    const html =
      HEADING +
      '<p role="alert" data-message="error"><strong>Error:</strong> <span data-message-text="">This seminar has already taken place, so the place can no longer be cancelled.</span></p>' +
      BACK;
    expect(render({ kind: "date-passed" })).toBe(html);
    expect(render({ kind: "date-passed" }, { kind: "date-passed" })).toBe(html);
  });

  it("A17: the page uses no colour or class of its own, and the text is escaped", () => {
    expect(render(QUESTION)).not.toMatch(/style=|class=/);
    expect(render({ ...QUESTION, question: "Cancel <b>x</b>?" } as Shown)).toContain("<p>Cancel &lt;b&gt;x&lt;/b&gt;?</p>");
  });
});
