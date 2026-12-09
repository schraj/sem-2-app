import { describe, expect, it } from "vitest";
import { footerLine, forgottenPasswordLine, PAGE_TITLES, pageTitle, SIGN_IN_REFUSED, signedInAs } from "../../app/domain/wording.ts";

describe("the frame's words", () => {
  it("S-01.03.01 #2: a page's title is '<page title> - <site name>'", () => {
    expect(pageTitle("Seminars", "Staff Development Seminars")).toBe("Seminars - Staff Development Seminars");
  });
  it("S-01.03.03 #1: the footer names the contact address", () => {
    expect(footerLine("staffdev@example.org")).toBe("Questions about a seminar? Contact staffdev@example.org");
  });
  it("S-01.03.03 #3: with no contact address the line ends after 'Contact'", () => {
    expect(footerLine("")).toBe("Questions about a seminar? Contact");
  });
});

describe("the sign-in words", () => {
  it("S-01.01.03 #1: one refusal for every case", () => {
    expect(SIGN_IN_REFUSED).toBe("Sorry, that email address and password do not match our records.");
  });
  it("S-01.03.04 #1: the forgotten-password line names the contact address", () => {
    expect(forgottenPasswordLine("staffdev@example.org")).toBe("Forgotten your password? Please email staffdev@example.org.");
  });
  it("S-01.03.02 #1a: the frame says who is signed in", () => {
    expect(signedInAs("Anna Berg")).toBe("Signed in as Anna Berg");
  });
  it("S-01.03.01 #2: the sign-in page's title", () => {
    expect(PAGE_TITLES.signIn).toBe("Sign in");
  });
});
