// The client a failed sign-in is counted against (A12, DR-12): the address the server resolved for the request,
// written so that one client has one key.
//   IPv4: the address itself.
//   IPv6: its /64 network, since one client commonly holds a whole /64.
//   IPv4 mapped into IPv6 (::ffff:a.b.c.d): the IPv4 address, so that one client is not counted twice.
// Anything else (no address, or text that is not an address) is kept as it is, so it still counts against something.

const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

function ipv4Octets(text: string): number[] | null {
  const m = IPV4.exec(text);
  if (!m) return null;
  const octets = m.slice(1).map(Number);
  return octets.every((o) => o <= 255) ? octets : null;
}

/** The eight 16-bit groups of an IPv6 address, or null when `text` is not one. */
function ipv6Groups(text: string): number[] | null {
  let tail: number[] = [];
  let head = text;
  // A last part written as IPv4 (::ffff:192.0.2.1) is two groups.
  const lastColon = text.lastIndexOf(":");
  const v4 = ipv4Octets(text.slice(lastColon + 1));
  if (v4) {
    tail = [(v4[0]! << 8) | v4[1]!, (v4[2]! << 8) | v4[3]!];
    head = text.slice(0, lastColon + 1);
    if (head.endsWith(":") && !head.endsWith("::")) head = head.slice(0, -1);
  }
  const halves = head.split("::");
  if (halves.length > 2) return null;
  const parse = (part: string): number[] | null => {
    if (part === "") return [];
    const groups = part.split(":");
    if (!groups.every((g) => /^[0-9a-f]{1,4}$/.test(g))) return null;
    return groups.map((g) => parseInt(g, 16));
  };
  const left = parse(halves[0]!);
  const right = halves.length === 2 ? parse(halves[1]!) : [];
  if (!left || !right) return null;
  const given = left.length + right.length + tail.length;
  if (halves.length === 2 ? given > 7 : given !== 8) return null;
  return [...left, ...Array<number>(8 - given).fill(0), ...right, ...tail];
}

/** The key the per-client limit counts `address` under. */
export function clientKey(address: string | undefined): string {
  const text = (address ?? "").trim().toLowerCase();
  if (text === "") return "unknown";
  if (ipv4Octets(text)) return text;
  // A zone (fe80::1%en0) names the local interface, not the client.
  const groups = ipv6Groups(text.replace(/%.*$/, ""));
  if (!groups) return text;
  if (groups.slice(0, 5).every((g) => g === 0) && groups[5] === 0xffff) {
    return [groups[6]! >> 8, groups[6]! & 0xff, groups[7]! >> 8, groups[7]! & 0xff].join(".");
  }
  return `${groups.slice(0, 4).map((g) => g.toString(16)).join(":")}::/64`;
}
