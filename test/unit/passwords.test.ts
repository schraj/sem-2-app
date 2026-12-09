import bcrypt from "bcryptjs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createPasswordChecker, passwordDigest } from "../../app/services/passwords.ts";

// A hash in the form the team's statement stores (bcrypt $2a$ over the SHA-256 in hexadecimal), at a low cost so the
// tests are quick; the cost does not change what matches.
const stored = (password: string) => bcrypt.hashSync(passwordDigest(password), 4).replace(/^\$2b\$/, "$2a$");

afterEach(() => vi.restoreAllMocks());

describe("A3: checking a password", () => {
  it("A3: QR-19: the password is compared as text: '1e3' does not match '1000'", async () => {
    const passwords = createPasswordChecker();
    expect(await passwords.check("1000", stored("1000"))).toBe(true);
    expect(await passwords.check("1e3", stored("1000"))).toBe(false);
    expect(await passwords.check("1000", stored("1e3"))).toBe(false);
  });

  it("A3: S-01.01.01 #3: every character counts, also past bcrypt's 72 bytes", async () => {
    const passwords = createPasswordChecker();
    const long = "x".repeat(80);
    expect(await passwords.check(long, stored(long))).toBe(true);
    expect(await passwords.check(`${long}y`, stored(`${long}z`))).toBe(false);
    expect(await passwords.check("Bergen22", stored("bergen22"))).toBe(false);
    expect(await passwords.check("bergen22 ", stored("bergen22"))).toBe(false);
  });

  it("A3: the digest is the SHA-256 of the UTF-8 bytes in lower-case hexadecimal, as the team's statement makes it", () => {
    expect(passwordDigest("bergen22")).toBe("1db1b97d7fbdd78e03a33e96b69e59d58b37163c352ab45a4746321ef6a4e920");
    expect(passwordDigest("é")).toBe("4a99557e4033c3539de2eb65472017cad5f9557f7a0625a09f1c3f6e2ba69c4c");
  });

  it("A3: only a few checks run at once; the others wait their turn", async () => {
    let running = 0;
    let most = 0;
    vi.spyOn(bcrypt, "compare").mockImplementation(async () => {
      running++;
      most = Math.max(most, running);
      await new Promise((r) => setTimeout(r, 5));
      running--;
      return false;
    });
    const passwords = createPasswordChecker(3);
    await Promise.all(Array.from({ length: 12 }, (_, i) => (i % 2 ? passwords.check("x", "h") : passwords.spendOneCheck("x"))));
    expect(most).toBe(3);
    expect(bcrypt.compare).toHaveBeenCalledTimes(12);
  });

  it("A3: a refusal without an account's hash still costs one check", async () => {
    const spy = vi.spyOn(bcrypt, "compare");
    await createPasswordChecker().spendOneCheck("anything");
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]![1]).toMatch(/^\$2a\$12\$/);
  });
});
