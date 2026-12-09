import { describe, expect, it } from "vitest";
import { isDatabaseUnreachable } from "../../app/db/index.ts";
import { errorFields, loggablePath, requestFields, withoutKeys } from "../../app/services/log.ts";

// A15: what a log line may say about a request and an error, and which errors mean the database cannot be reached.

describe("A15: no cancel key, query or header in a logged request", () => {
  it.each([
    ["/", "/"],
    ["/sign-in?next=%2Fbookings%2Fabc%2Fcancel", "/sign-in"],
    ["/bookings/AbC-123_xyz/cancel", "/bookings/[key]/cancel"],
    ["/bookings/AbC-123_xyz/cancel/", "/bookings/[key]/cancel/"],
    ["/Bookings/AbC/CANCEL?key=AbC", "/Bookings/[key]/CANCEL"],
    ["/bookings/a%2Fb/cancel", "/bookings/[key]/cancel"],
    ["http://localhost//bookings/AbC/cancel", "/bookings/[key]/cancel"],
    ["http://localhost:3000/bookings/AbC/cancel#AbC", "/bookings/[key]/cancel"],
    // Mistyped forms of the link carry the key too.
    ["/bookings/AbC-123_xyz", "/bookings/[key]"],
    ["/bookings/AbC-123_xyz/", "/bookings/[key]/"],
    ["/bookings/AbC-123_xyz/cancel/extra", "/bookings/[key]"],
    ["/bookings/AbC-123_xyz/cancelx", "/bookings/[key]"],
    // Written so that a plain pattern would miss the key: an empty segment, an escaped slash, escaped letters.
    ["/bookings//AbC-123_xyz/cancel", "/bookings/[key]/cancel"],
    ["/bookings/AbC-123_xyz%2Fcancel", "/bookings/[key]/cancel"],
    ["/%62ookings/AbC-123_xyz/cancel", "/bookings/[key]/cancel"],
    ["/B%4FOKINGS/AbC-123_xyz", "/BOOKINGS/[key]"],
    ["/bookings/AbC%20123/cancel", "/bookings/[key]/cancel"],
    ["/bookings%2FAbC-123_xyz/cancel", "/bookings/[key]/cancel"],
    ["//bookings/AbC-123_xyz/cancel", "/bookings/[key]/cancel"],
  ])("A15: a logged path has no cancel key and no query[%s]", (url, logged) => {
    expect(loggablePath(url)).toBe(logged);
  });

  it("A15: a request is logged by its method and path only", () => {
    const request = new Request("http://localhost/bookings/SECRET/cancel?x=SECRET", {
      method: "POST",
      headers: { Cookie: "session=SECRET", Referer: "http://localhost/bookings/SECRET/cancel" },
    });
    const fields = requestFields(request);
    expect(fields).toEqual({ method: "POST", path: "/bookings/[key]/cancel" });
    expect(JSON.stringify(fields)).not.toContain("SECRET");
  });

  it("A15: a cancel key in an error's message or stack is replaced too", () => {
    const e = new Error('No route for "/bookings/SECRET/cancel"');
    const f = errorFields(e);
    expect(f.message).toBe('No route for "/bookings/[key]/cancel"');
    expect(f.stack).not.toContain("SECRET");
    expect(withoutKeys("a /bookings/K1/cancel and /bookings/K2/cancel")).toBe("a /bookings/[key]/cancel and /bookings/[key]/cancel");
    // Escaped letters, any case, a doubled slash, and no "/cancel" after the key.
    expect(withoutKeys('"/%62ookings/K3/cancel" "/B%4fOKINGS//K4" "/bookings/K5"')).toBe('"/%62ookings/[key]/cancel" "/B%4fOKINGS//[key]" "/bookings/[key]"');
  });

  it("A15: an error is logged by its kind, code, message and stack, none of its other fields", () => {
    const e = Object.assign(new Error("boom"), { code: "XX000", detail: "Key (password)=(secret) exists", parameters: ["secret"] });
    const f = errorFields(e);
    expect(Object.keys(f).sort()).toEqual(["code", "message", "stack", "type"]);
    expect(JSON.stringify(f)).not.toContain("secret");
    expect(errorFields("a string")).toEqual({ type: "string", message: "a value that is not an Error was thrown" });
  });
});

describe("A15: QR-11: the database's absence is told from a failing query", () => {
  const withCode = (code: string, message = "x") => Object.assign(new Error(message), { code });
  it.each([
    ["refused", withCode("ECONNREFUSED")],
    ["no such host", withCode("ENOTFOUND")],
    ["connect timeout", new Error("timeout exceeded when trying to connect")],
    ["cut", new Error("Connection terminated unexpectedly")],
    ["SQLSTATE 08006", withCode("08006")],
    ["shutting down", withCode("57P01")],
    ["starting up", withCode("57P03")],
    ["no such database", withCode("3D000")],
    ["password refused", withCode("28P01")],
    ["every address refused", new AggregateError([withCode("ECONNREFUSED"), withCode("ECONNREFUSED")])],
  ])("A15: the database cannot be reached[%s]", (_, error) => {
    expect(isDatabaseUnreachable(error)).toBe(true);
  });
  it.each([
    ["permission denied", withCode("42501")],
    ["no such table", withCode("42P01")],
    ["raised by a trigger", withCode("P0001")],
    ["a unique violation", withCode("23505")],
    ["a plain error", new Error("boom")],
    ["not an error", "ECONNREFUSED"],
    ["an empty aggregate", new AggregateError([])],
    ["a mixed aggregate", new AggregateError([withCode("ECONNREFUSED"), withCode("42501")])],
  ])("A15: an error on a working connection is not the database's absence[%s]", (_, error) => {
    expect(isDatabaseUnreachable(error)).toBe(false);
  });
});
