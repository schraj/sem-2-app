import { describe, expect, it } from "vitest";
import { clientKey } from "../../app/domain/client-key.ts";

// A12: the client a failed sign-in is counted against.

describe("A12: the client key", () => {
  it("A12: an IPv4 address is its own key", () => {
    expect(clientKey("192.0.2.17")).toBe("192.0.2.17");
    expect(clientKey("127.0.0.1")).toBe("127.0.0.1");
    expect(clientKey("192.0.2.17")).not.toBe(clientKey("192.0.2.18"));
  });

  it("A12: an IPv6 address is counted by its /64 network", () => {
    expect(clientKey("2001:db8:aaaa:1::1")).toBe("2001:db8:aaaa:1::/64");
    expect(clientKey("2001:0DB8:AAAA:0001:ffff:ffff:ffff:ffff")).toBe("2001:db8:aaaa:1::/64");
    expect(clientKey("::1")).toBe("0:0:0:0::/64");
    expect(clientKey("fe80::1%en0")).toBe("fe80:0:0:0::/64");
  });

  it("A12: two addresses of one /64 share a key; addresses of two networks do not", () => {
    expect(clientKey("2001:db8:aaaa:1:1234:5678:9abc:def0")).toBe(clientKey("2001:db8:aaaa:1::2"));
    expect(clientKey("2001:db8:aaaa:1::1")).not.toBe(clientKey("2001:db8:aaaa:2::1"));
    expect(clientKey("2001:db8:aaaa:1::1")).not.toBe(clientKey("2001:db8:aaab:1::1"));
  });

  it("A12: an IPv4 address mapped into IPv6 is counted as the IPv4 address", () => {
    expect(clientKey("::ffff:192.0.2.17")).toBe("192.0.2.17");
    expect(clientKey("::FFFF:127.0.0.1")).toBe("127.0.0.1");
    expect(clientKey("0:0:0:0:0:ffff:c000:211")).toBe("192.0.2.17");
    expect(clientKey("::ffff:192.0.2.17")).toBe(clientKey("192.0.2.17"));
  });

  it("A12: a connection without an address, or with text that is not one, still has a key", () => {
    expect(clientKey(undefined)).toBe("unknown");
    expect(clientKey("")).toBe("unknown");
    expect(clientKey("not-an-address")).toBe("not-an-address");
    expect(clientKey("1:2:3:4:5:6:7:8:9")).toBe("1:2:3:4:5:6:7:8:9");
    expect(clientKey("256.1.1.1")).toBe("256.1.1.1");
  });
});
