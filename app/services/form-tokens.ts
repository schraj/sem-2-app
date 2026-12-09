import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { createCookie } from "react-router";

// Form tokens (DR-16, A10): every form carries a token in a hidden field, and the browser holds the same token in a
// signed cookie. A post is accepted only when the two match. Nothing is stored on the server.

/** The cookie that holds the browser's form token. */
export const FORM_TOKEN_COOKIE = "form_token";

export type FormTokens = {
  /** The token the request's cookie holds, or null when there is none or its signature does not hold. */
  read(cookieHeader: string | null): Promise<string | null>;
  /** A new token and the Set-Cookie value that gives it to the browser. */
  issue(): Promise<{ token: string; setCookie: string }>;
};

export function createFormTokens(options: { secret: string; secure: boolean }): FormTokens {
  const cookie = createCookie(FORM_TOKEN_COOKIE, {
    httpOnly: true,
    sameSite: "lax",
    secure: options.secure,
    path: "/",
    secrets: [options.secret],
  });
  return {
    async read(cookieHeader) {
      const value: unknown = await cookie.parse(cookieHeader);
      return typeof value === "string" && value !== "" ? value : null;
    },
    async issue() {
      const token = randomBytes(32).toString("base64url");
      return { token, setCookie: await cookie.serialize(token) };
    },
  };
}

/** True when the form's token equals the cookie's, compared in constant time. */
export function tokensMatch(formToken: unknown, cookieToken: string | null): boolean {
  if (typeof formToken !== "string" || formToken === "" || cookieToken === null) return false;
  const digest = (s: string) => createHash("sha256").update(s, "utf8").digest();
  return timingSafeEqual(digest(formToken), digest(cookieToken));
}
