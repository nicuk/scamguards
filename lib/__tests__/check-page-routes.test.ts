import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isPossibleCheckPath, parseIndexPageNumber } from "@/lib/check-path-guard";

const ROOT = join(__dirname, "..", "..");
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");

function filesUnder(dir: string): string[] {
  return readdirSync(join(ROOT, dir)).flatMap((name) => {
    const path = join(dir, name);
    return statSync(join(ROOT, path)).isDirectory() ? filesUnder(path) : [path];
  });
}

describe("ISR settings of the /check routes", () => {
  // Next reads these as literals, so the test reads the source
  it.each([
    "app/check/page.tsx",
    "app/check/[type]/page.tsx",
    "app/check/[type]/[id]/page.tsx",
    "app/check/[type]/halaman/[page]/page.tsx",
  ])("%s is cached for 300 seconds at most", (file) => {
    expect(read(file)).toMatch(/^export const revalidate = 300;$/m);
  });

  it("never sets dynamicParams = false (a revalidation would then 404 the route on Next 14.2)", () => {
    for (const file of filesUnder("app/check")) {
      expect(read(file), file).not.toMatch(/export const dynamicParams/);
    }
  });

  it("guards /check in middleware before the cached routes render", () => {
    const middleware = read("middleware.ts");
    expect(middleware).toMatch(/matcher: \[[^\]]*"\/check\/:path\*"/);
    expect(middleware).toContain("isPossibleCheckPath(request.nextUrl.pathname)");
  });

  it("clears the check pages after every moderator change", () => {
    const reports = read("app/api/admin/reports/route.ts");
    const disputes = read("app/api/admin/disputes/route.ts");
    expect(reports.match(/refreshAllCheckPages\(/g)?.length).toBe(2); // PATCH and DELETE
    expect(disputes.match(/refreshAllCheckPages\(/g)?.length).toBe(1);
    // remove / restore (behaviour: admin-leaderboard-route.test.ts)
    const board = read("app/api/admin/leaderboard/route.ts");
    expect(board.match(/refreshAllCheckPages\(/g)?.length).toBe(1);
  });

  it("takes the identifier page's robots from checkPageRobots, and never tells readers a moderator removed it", () => {
    const page = read("app/check/[type]/[id]/page.tsx");
    expect(page).toContain("checkPageRobots(aggregate)");
    expect(page).not.toMatch(/removedByModerator/);
  });

  it("builds the hub, type indexes and pagination from the one filtered list the sitemap uses", () => {
    expect(read("app/check/_components/check-index.tsx")).toContain("await fetchIndexableCheckPages()");
    expect(read("app/sitemap.ts")).toContain("await fetchIndexableCheckPages()");
    expect(read("lib/check-pages.ts")).toMatch(/const excluded = await fetchExcludedCheckPageKeys\(\);/);
  });
});

describe("Malay copy of the Top 10 and /check pages", () => {
  it("spells email e-mel (Dewan Bahasa), never emel", () => {
    const files = [
      ...filesUnder("app/check"),
      "app/most-reported/[[...filters]]/page.tsx",
      "components/home/most-reported-top10-view.tsx",
      "lib/check-page-seo.ts",
    ];
    for (const file of files) expect(read(file), file).not.toMatch(/\bemel\b/i);
  });
});

describe("isPossibleCheckPath", () => {
  it.each([
    "/check",
    "/check/phone",
    "/check/account",
    "/check/email",
    "/check/phone/60123456789",
    // not canonical, but the page 308s these to the canonical URL
    "/check/phone/0123456789",
    "/check/phone/012-345%206789",
    "/check/email/Scam%2Bx%40Example.com",
    "/check/account/1234%205678%2090",
    "/check/phone/halaman/2",
    "/check/email/halaman/9999",
  ])("lets %s through", (path) => {
    expect(isPossibleCheckPath(path)).toBe(true);
  });

  it.each([
    "/check/foo",
    "/check/foo/123",
    "/check/phone/abc",
    "/check/phone/123",
    "/check/email/not-an-email",
    "/check/account/12",
    "/check/phone/%E0%A4%A",
    "/check/phone/halaman",
    "/check/phone/halaman/1",
    "/check/phone/halaman/01",
    "/check/phone/halaman/x",
    "/check/phone/halaman/10000",
    "/check/phone/60123456789/extra",
    "/check/phone/halaman/2/extra",
  ])("answers 404 for %s", (path) => {
    expect(isPossibleCheckPath(path)).toBe(false);
  });

  it("leaves other paths alone", () => {
    expect(isPossibleCheckPath("/search")).toBe(true);
    expect(isPossibleCheckPath("/checkout")).toBe(true);
  });

  it("parses index page numbers from 2 to 9999 only", () => {
    expect(parseIndexPageNumber("2")).toBe(2);
    expect(parseIndexPageNumber("9999")).toBe(9999);
    expect(parseIndexPageNumber("1")).toBeNull();
    expect(parseIndexPageNumber("02")).toBeNull();
    expect(parseIndexPageNumber("2.0")).toBeNull();
  });
});
