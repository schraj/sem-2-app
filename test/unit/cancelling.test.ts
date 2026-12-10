import { describe, expect, it } from "vitest";
import { cancellableFrom, cancellingOpen, judgeCancelling } from "../../app/domain/cancelling.ts";

// The cancel window (A2, A5; approved change, docs/differences.md row 1) at the day's edges, in the site's zone, with the moment given and the
// server's own zone never consulted.

const at = (iso: string) => Temporal.Instant.from(iso);
const day = (iso: string) => Temporal.PlainDate.from(iso);

// A seminar on `date`: cancelling is open until the last instant of that date on the site's clock and refused from the
// first instant of the day after. Top-level, so its cases are cited by their base name.
it.each([
  // London in winter (GMT = UTC).
  ["London, winter", "2026-12-22", "Europe/London", "2026-12-22T23:59:59.999Z", "2026-12-23T00:00:00Z"],
  // London in summer (BST = UTC+1): the day after begins at 23:00 UTC.
  ["London, summer", "2027-07-15", "Europe/London", "2027-07-15T22:59:59.999Z", "2027-07-15T23:00:00Z"],
  // The seminar on the day the clocks go forward (28 March 2027): the day after begins at 23:00 UTC.
  ["London, spring clock change", "2027-03-28", "Europe/London", "2027-03-28T22:59:59.999Z", "2027-03-28T23:00:00Z"],
  // The seminar on the day the clocks go back (31 October 2027): the day after begins at midnight UTC.
  ["London, autumn clock change", "2027-10-31", "Europe/London", "2027-10-31T23:59:59.999Z", "2027-11-01T00:00:00Z"],
  // Another zone set by the team (A2): Tokyo (UTC+9).
  ["Tokyo", "2026-12-22", "Asia/Tokyo", "2026-12-22T14:59:59.999Z", "2026-12-22T15:00:00Z"],
  // A setting that names no zone: Europe/London (QR-06).
  ["no zone named", "2026-12-22", "Mars/Olympus", "2026-12-22T23:59:59.999Z", "2026-12-23T00:00:00Z"],
])("A5: A2: S-03.01.05 #1, #2: cancelling is open to the end of the seminar's date and refused from the day after, on the site's clock[%s]", (_case, date, zone, lastOpen, firstRefused) => {
  expect(cancellingOpen(day(date), at(lastOpen), zone)).toBe(true);
  expect(cancellingOpen(day(date), at(firstRefused), zone)).toBe(false);
});

describe("A5: the cancel window", () => {
  it("A5: S-03.01.05 #1: a booking can be cancelled before the seminar and at every hour of its day", () => {
    for (const hour of ["00:00:00", "09:30:00", "17:00:00", "23:59:59"]) {
      expect(cancellingOpen(day("2026-12-22"), at(`2026-12-22T${hour}Z`), "Europe/London"), hour).toBe(true);
      expect(cancellingOpen(day("2026-12-23"), at(`2026-12-22T${hour}Z`), "Europe/London"), hour).toBe(true);
      expect(cancellingOpen(day("2027-06-01"), at(`2026-12-22T${hour}Z`), "Europe/London"), hour).toBe(true);
    }
  });

  it("A5: S-03.01.05 #2: a booking cannot be cancelled on any day after the seminar's date", () => {
    for (const hour of ["00:00:00", "12:00:00", "23:59:59"]) {
      expect(cancellingOpen(day("2026-12-21"), at(`2026-12-22T${hour}Z`), "Europe/London"), hour).toBe(false);
      expect(cancellingOpen(day("2025-12-22"), at(`2026-12-22T${hour}Z`), "Europe/London"), hour).toBe(false);
    }
  });

  it("A2: the earliest seminar date that can still be cancelled is the site's date, in the zone the setting names", () => {
    // 23:30 UTC on 22 December is already 23 December in Paris and Tokyo, still 22 December in London.
    expect(cancellableFrom(at("2026-12-22T23:30:00Z"), "Europe/London").toString()).toBe("2026-12-22");
    expect(cancellableFrom(at("2026-12-22T23:30:00Z"), "Europe/Paris").toString()).toBe("2026-12-23");
    expect(cancellableFrom(at("2026-12-22T23:30:00Z"), "Asia/Tokyo").toString()).toBe("2026-12-23");
    // In New York it is still the evening of 22 December.
    expect(cancellableFrom(at("2026-12-23T03:00:00Z"), "America/New_York").toString()).toBe("2026-12-22");
  });
});

describe("A5: which case a cancel link meets", () => {
  const now = at("2026-12-22T12:00:00Z");
  const live = { cancelled: false, seminarRemoved: false, seminarDate: day("2026-12-22") };

  it("A5: S-03.01.04 #1, #2, #3, A7: no booking, a cancelled booking and a removed seminar are all not found", () => {
    expect(judgeCancelling(null, now, "Europe/London")).toBe("not-found");
    expect(judgeCancelling({ ...live, cancelled: true }, now, "Europe/London")).toBe("not-found");
    expect(judgeCancelling({ ...live, seminarRemoved: true }, now, "Europe/London")).toBe("not-found");
  });

  it("A5: S-03.01.05 #2: a booking of a seminar whose date has passed is refused; not found comes first", () => {
    const past = { ...live, seminarDate: day("2026-12-21") };
    expect(judgeCancelling(past, now, "Europe/London")).toBe("date-passed");
    expect(judgeCancelling({ ...past, cancelled: true }, now, "Europe/London")).toBe("not-found");
    expect(judgeCancelling({ ...past, seminarRemoved: true }, now, "Europe/London")).toBe("not-found");
  });

  it("A5: S-03.01.02 #1: a live booking of an offered seminar on or after the site's date can be cancelled", () => {
    expect(judgeCancelling(live, now, "Europe/London")).toBe("cancellable");
    expect(judgeCancelling({ ...live, seminarDate: day("2027-01-30") }, now, "Europe/London")).toBe("cancellable");
  });
});
