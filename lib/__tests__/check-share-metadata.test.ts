import { describe, expect, it, vi } from "vitest";
import type { CheckAggregate } from "@/lib/check-page-data";

// The check page's metadata, as generateMetadata builds it, on fixture data.
const loadCheckAggregate = vi.fn();
vi.mock("@/lib/check-page-data", async () => {
  const actual = await vi.importActual<typeof import("@/lib/check-page-data")>("@/lib/check-page-data");
  return { ...actual, loadCheckAggregate: (...a: unknown[]) => loadCheckAggregate(...a) };
});
// React 18.3 outside Next has no cache(); the page wraps its loader in it.
vi.mock("react", async () => {
  const actual = await vi.importActual<typeof import("react")>("react");
  return { ...actual, cache: <T,>(fn: T) => fn };
});
vi.mock("@/lib/leaderboard-data", () => ({ getLeaderboardCount: async () => null }));
vi.mock("next/cache", () => ({
  unstable_cache: (fn: (...a: unknown[]) => unknown) => fn,
  revalidatePath: () => {},
  unstable_noStore: () => {},
}));

import { generateMetadata } from "@/app/check/[type]/[id]/page";
import { SHARE_TITLE_MAX, checkPageTitle, checkShareTitle } from "@/lib/check-page-seo";

// What a pasted link must never say in bold or in its description.
const ACCUSING = /scammer|penipu|scam\?|is a scam|fraudster/i;

const aggregate = (over: Partial<CheckAggregate> = {}): CheckAggregate => ({
  totalReports: 15,
  distinctSources: 12,
  sourcesKnown: true,
  evidenceCount: 6,
  moderatorVerifiedCount: 0,
  disputedCount: 0,
  disputeUpheld: false,
  removedByModerator: false,
  heatLevel: "CRITICAL",
  scamTypes: ["macau_scam"],
  earliest: "2026-09-01T00:00:00Z",
  latest: "2026-12-10T00:00:00Z",
  reports: [
    { id: "r1", scam_type: "macau_scam", description: "x", platform: "WhatsApp", created_at: "2026-12-10T00:00:00Z", evidence_url: null, is_verified: false, is_disputed: false, status: "active" },
  ],
  ...over,
});

const CASES = [
  ["phone", "60123456789"],
  ["account", "1234567890"],
  ["email", "seller.deals@shopmail.example"],
  ["email", "a.very.long.address.for.layout.testing@some-long-domain-name.example"],
] as const;

describe("what a shared check page link shows", () => {
  it.each(CASES)("%s %s: a neutral, bilingual og/twitter title; the SEO title untouched", async (type, canonical) => {
    loadCheckAggregate.mockResolvedValue(aggregate());
    const meta = await generateMetadata({ params: { type, id: canonical } } as never);
    const og = meta.openGraph as { title: string; description: string };
    const tw = meta.twitter as { title: string; description: string };

    expect(meta.title).toBe(checkPageTitle(type, canonical));
    expect(og.title).toBe(checkShareTitle(type, canonical));
    expect(tw.title).toBe(og.title);
    for (const text of [og.title, tw.title, og.description, tw.description, String(meta.description)]) {
      expect(text, text).not.toMatch(ACCUSING);
    }
    expect(og.title).toMatch(/reported/);
    expect(og.title).toMatch(/not verified/);
  });

  it("is bilingual when it fits in 70 characters, English only when it does not", () => {
    expect(SHARE_TITLE_MAX).toBe(70);
    expect(checkShareTitle("phone", "60123456789")).toBe(
      "012-345 6789: reported on ScamGuards, not verified · dilaporkan, tidak disahkan"
        .length <= 70
        ? "012-345 6789: reported on ScamGuards, not verified · dilaporkan, tidak disahkan"
        : "012-345 6789: reported on ScamGuards, not verified"
    );
    for (const [type, canonical] of CASES) {
      const t = checkShareTitle(type, canonical);
      if (t.includes("·")) expect(t.length).toBeLessThanOrEqual(SHARE_TITLE_MAX);
    }
    const long = checkShareTitle("email", "a.very.long.address.for.layout.testing@some-long-domain-name.example");
    expect(long).toBe("a.very.long.address.for.layout.testing@some-long-domain-name.example: reported, not verified");
  });

  it("the SEO titles still ask the question people search for", () => {
    expect(checkPageTitle("phone", "60123456789")).toMatch(/Scammer\?/);
  });
});
