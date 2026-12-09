import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import List from "../../app/routes/list.tsx";
import { Frame } from "../../app/ui/Frame.tsx";

const render = (siteName: string, contactEmail: string) =>
  renderToStaticMarkup(
    <Frame siteName={siteName} contactEmail={contactEmail}>
      <List />
    </Frame>,
  );

describe("A17: the page frame", () => {
  it("S-01.03.01 #1a: the site name is at the top, as a link to the seminar list", () => {
    const html = render("Staff Development Seminars", "staffdev@example.org");
    expect(html).toMatch(/^<header>.*<a href="\/"><strong>Staff Development Seminars<\/strong><\/a>.*<\/header>/);
  });
  it("S-01.03.03 #1, #2: the page ends with the contact line, the address as text and not a link", () => {
    const html = render("Staff Development Seminars", "staffdev@example.org");
    expect(html).toMatch(/<footer><p>Questions about a seminar\? Contact staffdev@example.org<\/p><\/footer>$/);
  });
  it("S-01.03.01 #4, S-01.03.03 #3: missing settings are shown as empty text, without an error", () => {
    const html = render("", "");
    expect(html).toContain('<a href="/"><strong></strong></a>');
    expect(html).toMatch(/<footer><p>Questions about a seminar\? Contact<\/p><\/footer>$/);
  });
  it("A17: the frame is header, main and footer, the structure the stylesheet expects (DR-14)", () => {
    expect(render("S", "c@example.org")).toMatch(/^<header>.*<\/header><main>.*<\/main><footer>.*<\/footer>$/);
  });
});
