import { describe, expect, it } from "vitest";
import { returnAddress, signInAddress } from "../../app/domain/return-address.ts";

const site = new URL("https://seminars.example.org");

// A9: where a person goes after signing in. Top-level, so its cases are cited by their base name.
it.each([
  ["no return address", null, "/"],
  ["an empty return address", "", "/"],
  ["a path", "/seminars/3/book", "/seminars/3/book"],
  ["a path and query", "/sign-in?x=1&y=2", "/sign-in?x=1&y=2"],
  ["a fragment is dropped", "/seminars/3/book#top", "/seminars/3/book"],
  ["an absolute address on this site", "https://seminars.example.org/seminars/3/book?a=b", "/seminars/3/book?a=b"],
  ["an absolute address on another site", "https://example.com/", "/"],
  ["an address on another site with a path of this one", "https://example.com/seminars/3/book?x=1", "/"],
  ["this host over another scheme", "http://seminars.example.org/", "/"],
  ["this host on another port", "https://seminars.example.org:8443/", "/"],
  ["a protocol-relative address", "//example.com/x", "/"],
  ["a backslash address", "/\\example.com", "/"],
  ["backslashes only", "\\\\example.com", "/"],
  ["a path made into two slashes by dot segments", "/.//example.com", "/"],
  ["an encoded protocol-relative address stays a path here", "/%2F%2Fexample.com", "/%2F%2Fexample.com"],
  ["a javascript address", "javascript:alert(1)", "/"],
  ["a data address", "data:text/html,x", "/"],
  ["a relative path", "seminars", "/seminars"],
  ["a tab in the scheme", "ht\ttps://example.com", "/"],
  ["credentials and another host", "https://seminars.example.org@example.com/", "/"],
])("A9: the return address[%s]", (_, next, expected) => {
  expect(returnAddress(next, site)).toBe(expected);
});

describe("A9: the address of sign-in", () => {
  it("A9: S-01.01.06 #1: sign-in carries the page's path and query as the return address", () => {
    expect(signInAddress("/seminars/3/book?x=1&y=2")).toBe("/sign-in?next=%2Fseminars%2F3%2Fbook%3Fx%3D1%26y%3D2");
  });
  it("A9: the return address sign-in carries is followed back to the same page", () => {
    const next = new URL(signInAddress("/seminars/3/book?x=1"), site).searchParams.get("next");
    expect(returnAddress(next, site)).toBe("/seminars/3/book?x=1");
  });
});
