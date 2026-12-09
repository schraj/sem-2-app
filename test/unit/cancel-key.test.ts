import { describe, expect, it, vi } from "vitest";

// QR-23: a cancel key cannot be derived from another. The key must be the bytes of the cryptographic random source and
// nothing else: a statistical test cannot tell random bytes from a hash of a counter, so the source itself is pinned.
const drawn: Buffer[] = [];
vi.mock("node:crypto", async (original) => {
  const crypto = await original<typeof import("node:crypto")>();
  return {
    ...crypto,
    randomBytes: (size: number) => {
      const bytes = crypto.randomBytes(size);
      drawn.push(Buffer.from(bytes));
      return bytes;
    },
  };
});

const { newCancelKey } = await import("../../app/services/bookings.ts");

describe("QR-23: the cancel key's source", () => {
  it("QR-23: DR-07: a cancel key is exactly the 32 bytes the cryptographic random source gave, written in base64url", () => {
    for (let i = 0; i < 20; i++) {
      drawn.length = 0;
      const key = newCancelKey();
      expect(drawn).toHaveLength(1);
      expect(drawn[0]).toHaveLength(32);
      expect(key).toBe(drawn[0]!.toString("base64url"));
    }
  });
});
