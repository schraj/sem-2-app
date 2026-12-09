import { describe, expect, it } from "vitest";
import { normaliseAddress, readTyped } from "../../app/domain/typed-text.ts";

describe("A22: typed text is read one way", () => {
  it("A22: NUL characters are removed wherever they are", () => {
    expect(readTyped("a\u0000b\u0000", { trim: false })).toBe("ab");
    expect(readTyped("\u0000 x \u0000", { trim: true })).toBe("x");
  });

  it("A22: trimming removes space, tab, line feed, carriage return and vertical tab from both ends, and nothing else", () => {
    expect(readTyped(" \t\n\r\u000bx y\u000b\r\n\t ", { trim: true })).toBe("x y");
    // Not trimmed: a form feed, a no-break space, an ideographic space (legacy's trim leaves them).
    expect(readTyped("\fx ", { trim: true })).toBe("\fx ");
    expect(readTyped("　x", { trim: true })).toBe("　x");
  });

  it("A22: text that is not trimmed keeps its spaces", () => {
    expect(readTyped(" pass word ", { trim: false })).toBe(" pass word ");
  });

  it("A22: a value that is not text reads as empty", () => {
    expect(readTyped(null, { trim: true })).toBe("");
    expect(readTyped(undefined, { trim: false })).toBe("");
    expect(readTyped(new Blob(["x"]), { trim: false })).toBe("");
  });

  it("A22: S-01.01.02 #1, #2: a typed address is trimmed and lower-cased", () => {
    expect(normaliseAddress("   Priya.Shah@EXAMPLE.org  ")).toBe("priya.shah@example.org");
    expect(normaliseAddress("\tanna.berg@example.org\u0000\n")).toBe("anna.berg@example.org");
  });
});
