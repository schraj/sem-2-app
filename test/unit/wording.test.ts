import { describe, expect, it } from "vitest";
import { footerLine, pageTitle } from "../../app/domain/wording.ts";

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
