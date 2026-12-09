import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import List from "../../app/routes/list.tsx";
import { Frame } from "../../app/ui/Frame.tsx";

const render = (siteName: string, contactEmail: string, signedInName: string | null = null) =>
  renderToStaticMarkup(
    <Frame siteName={siteName} contactEmail={contactEmail} signedInName={signedInName} formToken="the-token">
      <List loaderData={{ seminars: [] }} />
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

describe("A17: who is signed in (S-01.03.02)", () => {
  it("S-01.03.02 #1a: signed in, the frame says 'Signed in as <name>' and offers a Sign out button in a form with its token", () => {
    const html = render("S", "c@example.org", "Anna Berg");
    expect(html).toContain(
      '<ul><li>Signed in as Anna Berg</li><li><form action="/sign-out" method="post"><input type="hidden" name="form_token" value="the-token"/><button type="submit">Sign out</button></form></li></ul>',
    );
    expect(html).not.toContain('href="/sign-in"');
  });
  it("S-01.03.02 #2: signed out, the frame offers 'Sign in', a link to sign-in with no return address, and no other words", () => {
    const html = render("S", "c@example.org", null);
    expect(html).toContain('<ul><li><a href="/sign-in">Sign in</a></li></ul>');
    expect(html).not.toContain("Signed in as");
    expect(html).not.toContain("<form");
  });
  it("A17: a name is shown as text, never as markup", () => {
    expect(render("S", "c@example.org", "<b>Eve</b>")).toContain("<li>Signed in as &lt;b&gt;Eve&lt;/b&gt;</li>");
  });
});
