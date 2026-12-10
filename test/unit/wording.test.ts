import { describe, expect, it } from "vitest";
import {
  ALREADY_BOOKED,
  BOOKING_NOT_FOUND,
  CANCEL_BUTTON,
  CANCEL_HEADING,
  cancelledMessage,
  cancelQuestion,
  SEMINAR_TAKEN_PLACE,
  bookedMailFailed,
  bookedMailSent,
  CLOSED,
  deadlineLine,
  DIETARY_LABEL,
  FULL,
  whenAndWhere,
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
    expect(pageTitle("Seminars", "Staff Development Seminars")).toBe(
      "Seminars - Staff Development Seminars",
    );
  });
  it("S-01.03.03 #1: the footer names the contact address", () => {
    expect(footerLine("staffdev@example.org")).toBe(
      "Questions about a seminar? Contact staffdev@example.org",
    );
  });
  it("S-01.03.03 #3: with no contact address the line ends after 'Contact'", () => {
    expect(footerLine("")).toBe("Questions about a seminar? Contact");
  });
});

describe("the sign-in words", () => {
  it("S-01.01.03 #1: one refusal for every case", () => {
    expect(SIGN_IN_REFUSED).toBe(
      "Sorry, that email address and password do not match our records.",
    );
  });
  it("A12: the per-client limit's words (approved change, DR-12)", () => {
    expect(CLIENT_LIMIT_REACHED).toBe(
      "Too many sign-in attempts from this connection. Please try again later.",
    );
  });
  it("S-01.03.04 #1: the forgotten-password line names the contact address", () => {
    expect(forgottenPasswordLine("staffdev@example.org")).toBe(
      "Forgotten your password? Please email staffdev@example.org.",
    );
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
    expect(Object.values(LIST_COLUMNS)).toEqual([
      "Date",
      "Time",
      "Seminar",
      "Room",
      "Places",
    ]);
  });
  it("S-02.01.03 #2, #3: places are '<n> left' or 'Full'", () => {
    expect(placesWording({ full: false, left: 23 })).toBe("23 left");
    expect(placesWording({ full: true })).toBe("Full");
  });
  it("S-01.03.01 #2: the list's title", () => {
    expect(PAGE_TITLES.list).toBe("Seminars");
  });
});

describe("the booking words", () => {
  it("S-02.02.04 #1a, S-02.02.05 #1a, S-02.02.03 #3: the refusals, word for word", () => {
    expect(ALREADY_BOOKED).toBe("You already have a place on this seminar.");
    expect(FULL).toBe("Sorry, this seminar is full.");
    expect(CLOSED).toBe("Sign-up for this seminar has closed.");
  });
  it("S-02.02.08 #4: the booked message names the address the confirmation went to", () => {
    expect(bookedMailSent("tom.okafor@example.org")).toBe(
      "Thank you, your place is booked. A confirmation has been sent to tom.okafor@example.org.",
    );
  });
  it("S-02.03.04 #2 (B-13): when the mail failed, the message does not say it was sent", () => {
    expect(bookedMailFailed("tom.okafor@example.org")).toBe(
      "Thank you, your place is booked. We could not send the confirmation mail to tom.okafor@example.org.",
    );
  });
  it("S-02.02.02 #4, #5: the field's label, and the deadline with the configured hour and no leading zero", () => {
    expect(DIETARY_LABEL).toBe("Dietary needs (optional)");
    expect(deadlineLine(17)).toBe("Sign-up closes at 17:00 the day before.");
    expect(deadlineLine(9)).toBe("Sign-up closes at 9:00 the day before.");
  });
  it("S-02.02.02 #1a, #1b: when and where, as one line", () => {
    expect(
      whenAndWhere("Tuesday 22 December 2026", "15:00", "Library Seminar Room"),
    ).toBe("Tuesday 22 December 2026 at 15:00, Library Seminar Room");
    expect(pageTitle(PAGE_TITLES.book, "Staff Development Seminars")).toBe(
      "Sign up - Staff Development Seminars",
    );
  });
});

describe("the cancel page's words (S-03.01)", () => {
  it("S-03.01.02 #1, #2: the question names the booked name, the title, the full date and the start time", () => {
    expect(cancelQuestion("Anna Berg", "Copyright for Teaching", "Tuesday 15 December 2026", "15:00")).toBe(
      "Cancel the place for Anna Berg at Copyright for Teaching on Tuesday 15 December 2026 at 15:00?",
    );
  });
  it("S-03.01.02 #3, #4: the control and the heading", () => {
    expect(CANCEL_BUTTON).toBe("Yes, cancel my place");
    expect(CANCEL_HEADING).toBe("Cancel a place");
    expect(PAGE_TITLES.cancel).toBe("Cancel");
  });
  it("S-03.01.03 #2: the cancelled message names the seminar", () => {
    expect(cancelledMessage("Copyright for Teaching")).toBe(
      "Your place at Copyright for Teaching has been cancelled. Thank you for letting us know.",
    );
  });
  it("S-03.01.04 #1, #2, #3: one message for every booking that cannot be found or is cancelled", () => {
    expect(BOOKING_NOT_FOUND).toBe("This booking could not be found, or it has already been cancelled.");
  });
  it("S-03.01.05 #2: the seminar's date has passed (approved change, docs/differences.md row 1)", () => {
    expect(SEMINAR_TAKEN_PLACE).toBe("This seminar has already taken place, so the place can no longer be cancelled.");
  });
});
