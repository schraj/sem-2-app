import { describe, expect, it } from "vitest";
import { bookingCloses, bookingOpen, dietaryText, DIETARY_LIMIT, judgeBooking } from "../../app/domain/booking.ts";
import { places } from "../../app/domain/places.ts";
import { newCancelKey } from "../../app/services/bookings.ts";

// The booking rules (A1, A2, A4) at their edges, with the moment given and the server's own zone never consulted.

const at = (iso: string) => Temporal.Instant.from(iso);
const day = (iso: string) => Temporal.PlainDate.from(iso);

// The deadline: open up to 16:59:59, closed from 17:00:00 on the day before, on the site's clock. Top-level, so its
// cases are cited by their base name.
it.each([
  // An ordinary winter day in London (GMT = UTC).
  ["London, winter", "2026-12-22", "Europe/London", "2026-12-21T16:59:59Z", "2026-12-21T17:00:00Z"],
  // An ordinary summer day in London (BST = UTC+1).
  ["London, summer", "2027-07-15", "Europe/London", "2027-07-14T15:59:59Z", "2027-07-14T16:00:00Z"],
  // B-16: the day before is the spring clock change (28 March 2027, 01:00 GMT -> 02:00 BST): still 17:00 on the clock.
  ["London, spring clock change", "2027-03-29", "Europe/London", "2027-03-28T15:59:59Z", "2027-03-28T16:00:00Z"],
  // B-16: the day before is the autumn clock change (31 October 2027, 02:00 BST -> 01:00 GMT): still 17:00 on the clock.
  ["London, autumn clock change", "2027-11-01", "Europe/London", "2027-10-31T16:59:59Z", "2027-10-31T17:00:00Z"],
  // Another zone set by the team (A2): 17:00 in New York (EST = UTC-5).
  ["New York", "2026-12-10", "America/New_York", "2026-12-09T21:59:59Z", "2026-12-09T22:00:00Z"],
  // A setting that names no zone: Europe/London (QR-06).
  ["no zone named", "2026-12-22", "Mars/Olympus", "2026-12-21T16:59:59Z", "2026-12-21T17:00:00Z"],
])("A2: QR-02, S-02.02.03 #1, #5: booking is open until 16:59:59 and closed from 17:00:00 on the day before, on the site's clock[%s]", (_case, date, zone, lastOpen, firstClosed) => {
  expect(bookingOpen(day(date), at(lastOpen), 17, zone)).toBe(true);
  expect(bookingOpen(day(date), at(firstClosed), 17, zone)).toBe(false);
  expect(bookingCloses(day(date), 17, zone).toString()).toBe(firstClosed);
});

describe("A4: the deadline", () => {
  it("A4: S-02.02.03 #2: a seminar dated today or earlier is closed at every hour of the day", () => {
    for (const hour of ["00:00:00", "08:59:59", "12:00:00", "23:59:59"]) {
      expect(bookingOpen(day("2026-12-08"), at(`2026-12-08T${hour}Z`), 17, "Europe/London"), hour).toBe(false);
      expect(bookingOpen(day("2026-12-07"), at(`2026-12-08T${hour}Z`), 17, "Europe/London"), hour).toBe(false);
    }
  });

  it("A4: QR-02: the closing hour is the configured one (DR-09)", () => {
    expect(bookingOpen(day("2026-12-22"), at("2026-12-21T11:59:59Z"), 12, "Europe/London")).toBe(true);
    expect(bookingOpen(day("2026-12-22"), at("2026-12-21T12:00:00Z"), 12, "Europe/London")).toBe(false);
    expect(bookingCloses(day("2026-12-22"), 0, "Europe/London").toString()).toBe("2026-12-21T00:00:00Z");
  });
});

describe("A4: the order of the checks", () => {
  const room = places(4, 3);
  const full = places(4, 4);

  it("A4: S-02.02.03 #4: closed is said alone, whatever else the request would meet", () => {
    expect(judgeBooking({ open: false, alreadyBooked: true, places: full })).toBe("closed");
    expect(judgeBooking({ open: false, alreadyBooked: false, places: room })).toBe("closed");
  });

  it("A4: QR-04: S-02.02.05 #3: one place per person is checked before the capacity", () => {
    expect(judgeBooking({ open: true, alreadyBooked: true, places: full })).toBe("already-booked");
    expect(judgeBooking({ open: true, alreadyBooked: true, places: room })).toBe("already-booked");
  });

  it("A4: S-02.02.05 #1a, #1b (B-09): a seminar whose places taken equal its capacity is full; one below it is bookable", () => {
    expect(judgeBooking({ open: true, alreadyBooked: false, places: full })).toBe("full");
    expect(judgeBooking({ open: true, alreadyBooked: false, places: places(4, 5) })).toBe("full");
    expect(judgeBooking({ open: true, alreadyBooked: false, places: room })).toBe("book");
  });
});

describe("A22: the dietary text", () => {
  it("A22: S-02.02.07 #1: no dietary text is empty text", () => {
    expect(dietaryText(null)).toBe("");
    expect(dietaryText("")).toBe("");
    expect(dietaryText(" \t\r\n\u000b")).toBe("");
  });

  it("A22: S-02.02.07 #2: spaces and line breaks at either end are removed, those inside kept", () => {
    expect(dietaryText("  \r\n No nuts,\nplease \t\n")).toBe("No nuts,\nplease");
    expect(dietaryText("Vegan\u0000")).toBe("Vegan");
  });

  it("A22: QR-05, S-02.02.07 #3a: the first 200 characters are kept, the rest dropped without a word", () => {
    expect(DIETARY_LIMIT).toBe(200);
    expect(dietaryText("a".repeat(200))).toBe("a".repeat(200));
    expect(dietaryText("a".repeat(199) + "bc")).toBe("a".repeat(199) + "b");
    // Trimmed first, then cut: spaces before the text do not use up the limit.
    expect(dietaryText(" ".repeat(10) + "a".repeat(205))).toBe("a".repeat(200));
  });

  it("A22: QR-05, S-02.02.07 #3b (B-14): characters of more than one byte are counted as one, and never split", () => {
    // "é" is 2 bytes in UTF-8, "€" 3 and "🥦" 4 (and two UTF-16 units): legacy's cut in bytes would split them.
    for (const c of ["é", "€", "🥦"]) {
      const cut = dietaryText(c.repeat(201));
      expect(Array.from(cut), c).toHaveLength(200);
      expect(cut, c).toBe(c.repeat(200));
      expect(cut.isWellFormed(), c).toBe(true);
    }
    const mixed = "a".repeat(199) + "🥦🥦";
    expect(dietaryText(mixed)).toBe("a".repeat(199) + "🥦");
  });
});

describe("QR-23: a cancel key cannot be derived from another", () => {
  it("QR-23: DR-07: each booking's cancel key is 256 random bits, and no two keys are alike", () => {
    const keys = Array.from({ length: 1000 }, () => newCancelKey());
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of keys) expect(Buffer.from(key, "base64url")).toHaveLength(32);
    // No key shares its first 8 bytes with another: nothing in one tells the next.
    expect(new Set(keys.map((k) => Buffer.from(k, "base64url").subarray(0, 8).toString("hex"))).size).toBe(keys.length);
    // Every byte of the key varies: at each of the 32 positions, 1000 random keys show nearly all 256 values (about 250
    // expected), where a counter or a timestamp leaves most positions fixed. Nor do two keys in a row differ by a step.
    const bytes = keys.map((k) => Buffer.from(k, "base64url"));
    for (let i = 0; i < 32; i++) expect(new Set(bytes.map((b) => b[i])).size, `position ${i}`).toBeGreaterThan(200);
    const steps = new Set(bytes.slice(1).map((b, i) => (BigInt(`0x${b.toString("hex")}`) - BigInt(`0x${bytes[i]!.toString("hex")}`)).toString()));
    expect(steps.size).toBe(keys.length - 1);
  });
});
