import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import Book from "../../app/routes/book.tsx";

// The booking page's markup in each of its states (S-02.02, A17): every message through the shared component.

type Page = { title: string; when: string; description: string; bookingFor: string; open: boolean; deadline: string; formToken: string };
const page = (more: Partial<Page> = {}): Page => ({
  title: "Copyright for Teaching",
  when: "Tuesday 15 December 2026 at 15:00, Library Seminar Room",
  description: "What you can and cannot put on the course pages.",
  bookingFor: "Anna Berg",
  open: true,
  deadline: "Sign-up closes at 17:00 the day before.",
  formToken: "tok",
  ...more,
});
type Outcome = { kind: "closed" | "already-booked" | "full" | "not-offered" } | { kind: "booked"; address: string; mailSent: boolean };
const render = (p: Page, outcome?: Outcome) => renderToStaticMarkup(<Book loaderData={p} actionData={outcome as never} />);

const FORM =
  '<form method="post"><input type="hidden" name="form_token" value="tok"/><p>Name: <strong>Anna Berg</strong></p><label>Dietary needs (optional)<textarea name="dietary" rows="3"></textarea></label><button type="submit">Sign up</button></form><p><small>Sign-up closes at 17:00 the day before.</small></p>';
const BACK = '<p><a href="/">Back to the list</a></p>';

describe("the booking page (S-02.02)", () => {
  it("S-02.02.02 #1a, #3, #4, #5: open: the seminar, when and where, who it is for, the one field and the deadline", () => {
    expect(render(page())).toBe(
      "<h1>Copyright for Teaching</h1><p>Tuesday 15 December 2026 at 15:00, Library Seminar Room</p><p><span>What you can and cannot put on the course pages.</span></p>" +
        FORM,
    );
  });

  it("S-02.02.02 #2: the description keeps its line breaks, as text; none is shown when it is empty", () => {
    const html = render(page({ description: "Line one <b>\r\nLine two\nLine three" }));
    expect(html).toContain("<p><span>Line one &lt;b&gt;</span><span><br/>Line two</span><span><br/>Line three</span></p>");
    expect(render(page({ description: "" }))).toMatch(/^<h1>Copyright for Teaching<\/h1><p>[^<]*<\/p><form/);
  });

  it("S-02.02.03 #3: closed: the closed message alone, no form and no deadline", () => {
    const html = render(page({ open: false, description: "" }));
    expect(html).toBe(
      '<h1>Copyright for Teaching</h1><p>Tuesday 15 December 2026 at 15:00, Library Seminar Room</p><p role="alert" data-message="error"><strong>Error:</strong> <span data-message-text="">Sign-up for this seminar has closed.</span></p>' +
        BACK,
    );
    expect(render(page({ description: "" }), { kind: "closed" })).toBe(html);
  });

  it("S-02.02.04 #1a, S-02.02.05 #1a, S-02.02.07 #6: a refusal: its message, and the form again with the field empty", () => {
    expect(render(page({ description: "" }), { kind: "already-booked" })).toContain(
      '<p role="alert" data-message="error"><strong>Error:</strong> <span data-message-text="">You already have a place on this seminar.</span></p>' + FORM,
    );
    expect(render(page({ description: "" }), { kind: "full" })).toContain(
      '<p role="alert" data-message="error"><strong>Error:</strong> <span data-message-text="">Sorry, this seminar is full.</span></p>' + FORM,
    );
  });

  it("S-02.02.08 #4: booked: the message naming the address, the way back, and no form", () => {
    const html = render(page({ description: "" }), { kind: "booked", address: "tom.okafor@example.org", mailSent: true });
    expect(html).toContain(
      '<p role="status" data-message="success"><strong>Success:</strong> <span data-message-text="">Thank you, your place is booked. A confirmation has been sent to tom.okafor@example.org.</span></p>' +
        BACK,
    );
    expect(html).not.toContain("<form");
    expect(html).not.toContain("Sign-up closes");
  });

  it("S-02.03.04 #2 (B-13): booked, the mail not sent: the page does not say it was", () => {
    const html = render(page(), { kind: "booked", address: "tom.okafor@example.org", mailSent: false });
    expect(html).toContain("Thank you, your place is booked. We could not send the confirmation mail to tom.okafor@example.org.");
    expect(html).not.toContain("A confirmation has been sent");
  });

  it("A17: the page uses no colour or class of its own", () => {
    expect(render(page())).not.toMatch(/style=|class=/);
  });
});
