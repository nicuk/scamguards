import { describe, expect, it } from "vitest";
import { UNKNOWN_BUCKET, ipBucket } from "@/lib/ip";

describe("ipBucket", () => {
  it("leaves IPv4 addresses as they are", () => {
    expect(ipBucket("203.0.113.7")).toBe("203.0.113.7");
    expect(ipBucket("8.8.8.8")).toBe("8.8.8.8");
    expect(ipBucket(" 203.0.113.7 ")).toBe("203.0.113.7");
    expect(ipBucket("203.0.113.7:51234")).toBe("203.0.113.7");
  });

  it("keeps separate IPv4 addresses separate", () => {
    expect(ipBucket("203.0.113.7")).not.toBe(ipBucket("203.0.113.8"));
  });

  it("buckets IPv6 addresses to their /64", () => {
    const a = ipBucket("2001:db8:1234:5678:aaaa:bbbb:cccc:dddd");
    const b = ipBucket("2001:db8:1234:5678::1");
    expect(a).toBe("2001:db8:1234:5678::/64");
    expect(b).toBe(a);
    expect(ipBucket("2001:db8:1234:5679::1")).not.toBe(a);
  });

  it("reads compressed and differently written forms the same way", () => {
    const bucket = "2001:db8:0:0::/64";
    expect(ipBucket("2001:db8::1")).toBe(bucket);
    expect(ipBucket("2001:0DB8:0000:0000:0000:0000:0000:0001")).toBe(bucket);
    expect(ipBucket("[2001:db8::1]:443")).toBe(bucket);
    expect(ipBucket("2001:db8::")).toBe(bucket);
    expect(ipBucket("::")).toBe("0:0:0:0::/64");
    expect(ipBucket("::1")).toBe("0:0:0:0::/64");
    expect(ipBucket("fe80::1%eth0")).toBe("fe80:0:0:0::/64");
    expect(ipBucket("1:2:3:4:5:6:7::")).toBe("1:2:3:4::/64");
  });

  it("treats IPv4-mapped IPv6 as the IPv4 address", () => {
    expect(ipBucket("::ffff:203.0.113.7")).toBe("203.0.113.7");
    expect(ipBucket("::FFFF:203.0.113.7")).toBe("203.0.113.7");
    expect(ipBucket("::ffff:cb00:7107")).toBe("203.0.113.7");
    expect(ipBucket("0:0:0:0:0:ffff:203.0.113.7")).toBe("203.0.113.7");
  });

  it("puts garbage and 'unknown' in one stable shared bucket", () => {
    for (const junk of [
      "unknown",
      "",
      "   ",
      "not-an-ip",
      "999.1.1.1",
      "1.2.3",
      "1:2:3:4:5:6:7:8:9",
      "1::2::3",
      ":::",
      "2001:db8::g",
      "1:2:3:4::5:6:7:8",
      "::ffff:1.2.3.999",
    ]) {
      expect(ipBucket(junk)).toBe(UNKNOWN_BUCKET);
    }
    expect(ipBucket("unknown")).toBe(ipBucket("unknown"));
  });
});
