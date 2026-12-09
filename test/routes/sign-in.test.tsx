import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import SignIn from "../../app/routes/sign-in.tsx";
import { Message } from "../../app/ui/Message.tsx";

const render = (actionData?: { refusedAddress: string } | { refusedAddress: string; clientLimited: true }) =>
  renderToStaticMarkup(<SignIn loaderData={{ contactEmail: "staffdev@example.org", formToken: "the-token" }} actionData={actionData} />);

describe("the sign-in page (S-01.01, S-01.03.04)", () => {
  it("S-01.01.01 #1a: the form asks for the email address and the password, each with its label, and carries its token", () => {
    const html = render();
    expect(html).toMatch(/^<h1>Sign in<\/h1><form method="post"><input type="hidden" name="form_token" value="the-token"\/>/);
    expect(html).toMatch(/<label>Email address<input type="email"[^>]* name="email" value=""\/><\/label>/);
    expect(html).toMatch(/<label>Password<input type="password"[^>]* name="password"\/><\/label>/);
    expect(html).toContain('<button type="submit">Sign in</button>');
  });

  it("S-01.03.04 #1: the page says to email the contact address about a forgotten password", () => {
    expect(render()).toContain("<p>Forgotten your password? Please email staffdev@example.org.</p>");
  });

  it("S-01.01.03 #1, #3: a refusal shows the one message, and offers the address again as it was looked up but not the password", () => {
    const html = render({ refusedAddress: "anna.berg@example.org" });
    expect(html).toContain(
      '<p role="alert" data-message="error"><strong>Error:</strong> <span data-message-text="">Sorry, that email address and password do not match our records.</span></p>',
    );
    expect(html).toMatch(/name="email" value="anna.berg@example.org"/);
    expect(html).toMatch(/<input type="password"[^>]* name="password"\/>/);
  });

  it("A12: A17: a client over its limit is told so through the shared message, as an error, and nothing else is said", () => {
    const html = render({ refusedAddress: "anna.berg@example.org", clientLimited: true });
    expect(html).toContain(
      '<p role="alert" data-message="error"><strong>Error:</strong> <span data-message-text="">Too many sign-in attempts from this connection. Please try again later.</span></p>',
    );
    expect(html).not.toContain("Sorry, that email address and password do not match our records.");
    expect(html.match(/role="alert"/g)).toHaveLength(1);
  });

  it("S-01.01.06 #3: the form posts to the page's own address, so the return address is kept", () => {
    expect(render()).not.toMatch(/<form[^>]* action=/);
  });

  it("S-01.03.04 #2, #3a: the page offers no way to create an account or reset a password", () => {
    const html = render();
    expect(html.match(/<a /g) ?? []).toEqual([]);
    expect(html).not.toMatch(/register|create an account|reset/i);
  });
});

describe("A17: messages", () => {
  it("A17: QR-25: an error says so in words and is an alert", () => {
    expect(renderToStaticMarkup(<Message kind="error">No.</Message>)).toBe(
      '<p role="alert" data-message="error"><strong>Error:</strong> <span data-message-text="">No.</span></p>',
    );
  });
  it("A17: QR-25: a confirmation says so in words and is a status", () => {
    expect(renderToStaticMarkup(<Message kind="success">Yes.</Message>)).toBe(
      '<p role="status" data-message="success"><strong>Success:</strong> <span data-message-text="">Yes.</span></p>',
    );
  });
});
