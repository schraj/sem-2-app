import { describe, expect, it } from "vitest";
import routes from "../../app/routes.ts";
import { oldAddressAnswer } from "../../app/old-addresses.ts";

// A18, DR-13: legacy's addresses, answered in one place; no page's address carries a file extension.

const site = new URL("https://seminars.example.org");
const answer = (path: string, query = "") => oldAddressAnswer(path, new URLSearchParams(query), site);

describe("A18: the old addresses (DR-13)", () => {
  it("A18: QR-27: each of legacy's pages has its answer", () => {
    expect(answer("/index.php")).toEqual({ kind: "redirect", status: 301, location: "/" });
    expect(answer("/login.php")).toEqual({ kind: "redirect", status: 301, location: "/sign-in" });
    expect(answer("/signup.php", "id=3")).toEqual({ kind: "redirect", status: 302, location: "/" });
    expect(answer("/logout.php")).toEqual({ kind: "redirect", status: 302, location: "/" });
    expect(answer("/cancel.php", "id=13")).toEqual({ kind: "booking not found" });
  });

  it("A18: the old sign-in passes a next on only when it is a path of this application", () => {
    expect(answer("/login.php", "next=/signup.php?id=3")).toMatchObject({ location: "/sign-in?next=%2Fsignup.php%3Fid%3D3" });
    expect(answer("/login.php", "next=https://seminars.example.org/sign-in")).toMatchObject({ location: "/sign-in?next=%2Fsign-in" });
    for (const next of ["https://evil.example/", "//evil.example/", "/\\evil.example", "javascript:alert(1)", "", "/"]) {
      expect(answer("/login.php", `next=${encodeURIComponent(next)}`), next).toMatchObject({ location: "/sign-in" });
    }
  });

  it("A18: any other address is not one of legacy's pages", () => {
    for (const path of ["/", "/sign-in", "/foo.php", "/INDEX.PHP", "/index.php/", "/setup/reset.php", "/includes/common.php"]) {
      expect(answer(path), path).toBeNull();
    }
  });
});

type Entry = { path?: string; children?: Entry[] };
const paths = (entries: Entry[]): string[] => entries.flatMap((e) => [e.path ?? "", ...paths(e.children ?? [])]);

describe("A18: no page's address carries a file extension", () => {
  it("A18: QR-27: no route in app/routes.ts has a segment with a file extension", () => {
    const all = paths(routes as Entry[]);
    expect(all.length).toBeGreaterThan(0);
    for (const p of all) {
      for (const segment of p.split("/")) expect(segment, p).not.toMatch(/\.[A-Za-z0-9]+$/);
    }
  });
});
