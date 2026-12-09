import { describe, expect, it } from "vitest";
import { createFormTokens, tokensMatch } from "../../app/services/form-tokens.ts";

const secret = "a-test-secret-of-at-least-32-characters";

describe("A10: form tokens", () => {
  it("A10: a form's token matches only the same token", () => {
    expect(tokensMatch("abc", "abc")).toBe(true);
    expect(tokensMatch("abd", "abc")).toBe(false);
    expect(tokensMatch("abcd", "abc")).toBe(false);
  });

  it("A10: a missing token, an empty one or a missing cookie never matches", () => {
    expect(tokensMatch(null, "abc")).toBe(false);
    expect(tokensMatch("", "")).toBe(false);
    expect(tokensMatch("abc", null)).toBe(false);
    expect(tokensMatch(new Blob(["abc"]), "abc")).toBe(false);
  });

  it("A10: an issued token is 256 random bits, and its cookie reads back only with the same secret", async () => {
    const tokens = createFormTokens({ secret, secure: false });
    const a = await tokens.issue();
    const b = await tokens.issue();
    expect(Buffer.from(a.token, "base64url")).toHaveLength(32);
    expect(a.token).not.toBe(b.token);
    const cookie = a.setCookie.split(";")[0]!;
    expect(await tokens.read(cookie)).toBe(a.token);
    expect(await createFormTokens({ secret: `${secret}-other`, secure: false }).read(cookie)).toBeNull();
    expect(await tokens.read(`form_token=${a.token}`)).toBeNull();
    expect(await tokens.read(null)).toBeNull();
  });

  it("A10: the token cookie is HttpOnly and SameSite=Lax, and Secure only on an HTTPS site", async () => {
    const plain = (await createFormTokens({ secret, secure: false }).issue()).setCookie;
    const secure = (await createFormTokens({ secret, secure: true }).issue()).setCookie;
    expect(plain).toMatch(/; HttpOnly/);
    expect(plain).toMatch(/; SameSite=Lax/);
    expect(plain).not.toMatch(/; Secure/);
    expect(secure).toMatch(/; Secure/);
    // No expiry: the cookie ends with the browser.
    expect(plain).not.toMatch(/Expires|Max-Age/i);
  });
});
