import { describe, expect, it } from "vitest";
import {
  CLIENT_LIMIT_REACHED,
  footerLine,
  forgottenPasswordLine,
  LIST_COLUMNS,
  NO_SEMINARS,
  PAGE_TITLES,
  pageTitle,
  placesWording,
  SIGN_IN_REFUSED,
  signedInAs,
} from "../../app/domain/wording.ts";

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
  it("A12: the per-client limit's words (approved change, DR-12)", () => {
    expect(CLIENT_LIMIT_REACHED).toBe("Too many sign-in attempts from this connection. Please try again later.");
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

describe("the list's words", () => {
  it("S-02.01.01 #5: the list with no seminars says so", () => {
    expect(NO_SEMINARS).toBe("There are no seminars planned at the moment.");
  });
  it("S-02.01.02 #5: the columns are Date, Time, Seminar, Room and Places", () => {
    expect(Object.values(LIST_COLUMNS)).toEqual(["Date", "Time", "Seminar", "Room", "Places"]);
  });
  it("S-02.01.03 #2, #3: places are '<n> left' or 'Full'", () => {
    expect(placesWording({ full: false, left: 23 })).toBe("23 left");
    expect(placesWording({ full: true })).toBe("Full");
  });
  it("S-01.03.01 #2: the list's title", () => {
    expect(PAGE_TITLES.list).toBe("Seminars");
  });
});
