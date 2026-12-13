/**
 * The bucket a client address counts as, for rate limits and for counting
 * separate reporters.
 *
 * - IPv4: the address itself (written in plain decimal).
 * - IPv6: its /64. A home or mobile connection is usually handed a whole /64,
 *   so counting full IPv6 addresses would let one connection rotate through
 *   endless "separate" addresses.
 * - IPv4-mapped IPv6 (::ffff:1.2.3.4): the IPv4 address.
 * - Anything unparseable, including "unknown" and an empty header: ONE shared
 *   bucket, so a missing or garbled header is never a way to mint new sources.
 *
 * A bucket is a network, not a person: several people can share one (a
 * household, an office, mobile carrier NAT), and one person can use several.
 */
export const UNKNOWN_BUCKET = "unknown";

export function ipBucket(raw: string): string {
  let ip = (raw || "").trim().toLowerCase();

  // [v6] or [v6]:port
  const bracketed = ip.match(/^\[([^\]]+)\](?::\d+)?$/);
  if (bracketed) ip = bracketed[1];
  // v4:port
  const v4WithPort = ip.match(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/);
  if (v4WithPort) ip = v4WithPort[1];

  const v4 = parseIPv4(ip);
  if (v4) return v4.join(".");

  if (ip.includes(":")) {
    const groups = parseIPv6(ip);
    if (groups) {
      const mapped =
        groups.slice(0, 5).every((g) => g === 0) && groups[5] === 0xffff;
      if (mapped) {
        return [groups[6] >> 8, groups[6] & 0xff, groups[7] >> 8, groups[7] & 0xff].join(".");
      }
      return `${groups.slice(0, 4).map((g) => g.toString(16)).join(":")}::/64`;
    }
  }

  return UNKNOWN_BUCKET;
}

function parseIPv4(s: string): number[] | null {
  const parts = s.split(".");
  if (parts.length !== 4) return null;
  const octets: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (n > 255) return null;
    octets.push(n);
  }
  return octets;
}

/** Eight 16-bit groups, or null when the text is not an IPv6 address. */
function parseIPv6(input: string): number[] | null {
  let s = input.split("%")[0]; // drop a zone id (fe80::1%eth0)

  // A trailing dotted IPv4 part (::ffff:1.2.3.4) is two groups
  let tail: number[] = [];
  const lastColon = s.lastIndexOf(":");
  const last = s.slice(lastColon + 1);
  if (last.includes(".")) {
    const octets = parseIPv4(last);
    if (!octets) return null;
    tail = [(octets[0] << 8) | octets[1], (octets[2] << 8) | octets[3]];
    s = s.slice(0, lastColon + 1);
    if (!s.endsWith("::")) s = s.slice(0, -1);
  }

  const halves = s.split("::");
  if (halves.length > 2) return null;

  const parseGroups = (h: string): number[] =>
    h === ""
      ? []
      : h.split(":").map((g) => (/^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN));

  const head = parseGroups(halves[0]);
  const rest = halves.length === 2 ? parseGroups(halves[1]) : [];
  if ([...head, ...rest].some(Number.isNaN)) return null;

  const count = head.length + rest.length + tail.length;
  if (halves.length === 2) {
    if (count > 7) return null;
    return [...head, ...new Array<number>(8 - count).fill(0), ...rest, ...tail];
  }
  if (count !== 8) return null;
  return [...head, ...tail];
}
