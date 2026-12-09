import { describe, expect, it } from "vitest";
import { DEFAULT_ZONE, fullDate, shortDate, siteZone, todayAt } from "../../app/domain/dates.ts";

const at = (iso: string) => Temporal.Instant.from(iso);
const day = (iso: string) => Temporal.PlainDate.from(iso);

describe("A2: today, in the site's time zone", () => {
  it("A2: QR-06: S-02.01.01 #1: in winter London is on UTC, so the day turns at midnight UTC", () => {
    expect(todayAt(at("2026-12-08T23:59:59Z"), "Europe/London").toString()).toBe("2026-12-08");
    expect(todayAt(at("2026-12-09T00:00:00Z"), "Europe/London").toString()).toBe("2026-12-09");
  });
  it("A2: QR-06: S-02.01.01 #1: at 23:30 UTC in summer it is already the next day in London", () => {
    expect(todayAt(at("2026-07-14T22:59:59Z"), "Europe/London").toString()).toBe("2026-07-14");
    expect(todayAt(at("2026-07-14T23:30:00Z"), "Europe/London").toString()).toBe("2026-07-15");
  });
  it("A2: QR-06: S-02.01.01 #1: on the day the clocks go forward (29 March 2026) the day ends at 23:00 UTC", () => {
    expect(todayAt(at("2026-03-28T23:30:00Z"), "Europe/London").toString()).toBe("2026-03-28");
    expect(todayAt(at("2026-03-29T22:59:59Z"), "Europe/London").toString()).toBe("2026-03-29");
    expect(todayAt(at("2026-03-29T23:00:00Z"), "Europe/London").toString()).toBe("2026-03-30");
  });
  it("A2: QR-06: S-02.01.01 #1: on the day the clocks go back (25 October 2026) the day starts at 23:00 UTC the evening before and ends at midnight UTC", () => {
    expect(todayAt(at("2026-10-24T22:59:59Z"), "Europe/London").toString()).toBe("2026-10-24");
    expect(todayAt(at("2026-10-24T23:00:00Z"), "Europe/London").toString()).toBe("2026-10-25");
    expect(todayAt(at("2026-10-25T23:59:59Z"), "Europe/London").toString()).toBe("2026-10-25");
    expect(todayAt(at("2026-10-26T00:00:00Z"), "Europe/London").toString()).toBe("2026-10-26");
  });
  it("A2: QR-06: the timezone setting decides the day, whatever the server's zone", () => {
    expect(todayAt(at("2026-12-09T03:00:00Z"), "America/New_York").toString()).toBe("2026-12-08");
    expect(todayAt(at("2026-12-08T15:30:00Z"), "Pacific/Auckland").toString()).toBe("2026-12-09");
    expect(todayAt(at("2026-12-08T23:30:00Z"), "UTC").toString()).toBe("2026-12-08");
  });
});

it.each([
  ["missing", ""],
  ["not a zone", "Mars/Olympus_Mons"],
  ["a word", "London"],
  ["a fixed offset", "+01:00"],
  ["a negative offset", "-05:00"],
  ["with spaces", " Europe/Paris"],
])("A2: a timezone setting that names no zone means Europe/London[%s]", (_case, setting) => {
  expect(siteZone(setting)).toBe(DEFAULT_ZONE);
  // 23:30 UTC in summer is the next day in London (and the same day in UTC).
  expect(todayAt(at("2026-07-14T23:30:00Z"), setting).toString()).toBe("2026-07-15");
});

it.each(["Europe/London", "Europe/Paris", "America/New_York", "UTC"])("A2: a timezone setting naming a zone is taken[%s]", (zone) => {
  expect(siteZone(zone)).toBe(zone);
});

describe("A16: the one date writer", () => {
  it("A16: S-02.01.02 #1a: the short form is the day's and month's names in three letters, the day without a leading zero, and the year", () => {
    expect(shortDate(day("2026-12-08"))).toBe("Tue 8 Dec 2026");
    expect(shortDate(day("2026-12-22"))).toBe("Tue 22 Dec 2026");
    expect(shortDate(day("2027-01-01"))).toBe("Fri 1 Jan 2027");
  });
  it("A16: the full form is the day's and month's names whole, the day without a leading zero, and the year", () => {
    expect(fullDate(day("2026-12-22"))).toBe("Tuesday 22 December 2026");
    expect(fullDate(day("2026-12-08"))).toBe("Tuesday 8 December 2026");
    expect(fullDate(day("2027-02-28"))).toBe("Sunday 28 February 2027");
  });
  it("A16: the names are fixed English names, not the platform's (September is 'Sep', with no comma)", () => {
    expect(shortDate(day("2026-09-01"))).toBe("Tue 1 Sep 2026");
    expect(fullDate(day("2026-09-01"))).toBe("Tuesday 1 September 2026");
  });
});

// Every day of one week and the first day of every month, in both forms.
it.each([
  ["2026-12-07", "Mon 7 Dec 2026", "Monday 7 December 2026"],
  ["2026-12-08", "Tue 8 Dec 2026", "Tuesday 8 December 2026"],
  ["2026-12-09", "Wed 9 Dec 2026", "Wednesday 9 December 2026"],
  ["2026-12-10", "Thu 10 Dec 2026", "Thursday 10 December 2026"],
  ["2026-12-11", "Fri 11 Dec 2026", "Friday 11 December 2026"],
  ["2026-12-12", "Sat 12 Dec 2026", "Saturday 12 December 2026"],
  ["2026-12-13", "Sun 13 Dec 2026", "Sunday 13 December 2026"],
  ["2027-01-01", "Fri 1 Jan 2027", "Friday 1 January 2027"],
  ["2027-02-01", "Mon 1 Feb 2027", "Monday 1 February 2027"],
  ["2027-03-01", "Mon 1 Mar 2027", "Monday 1 March 2027"],
  ["2027-04-01", "Thu 1 Apr 2027", "Thursday 1 April 2027"],
  ["2027-05-01", "Sat 1 May 2027", "Saturday 1 May 2027"],
  ["2027-06-01", "Tue 1 Jun 2027", "Tuesday 1 June 2027"],
  ["2027-07-01", "Thu 1 Jul 2027", "Thursday 1 July 2027"],
  ["2027-08-01", "Sun 1 Aug 2027", "Sunday 1 August 2027"],
  ["2027-09-01", "Wed 1 Sep 2027", "Wednesday 1 September 2027"],
  ["2027-10-01", "Fri 1 Oct 2027", "Friday 1 October 2027"],
  ["2027-11-01", "Mon 1 Nov 2027", "Monday 1 November 2027"],
])("A16: each day's and month's name, in both forms[%s]", (iso, short, full) => {
  expect(shortDate(day(iso))).toBe(short);
  expect(fullDate(day(iso))).toBe(full);
});
