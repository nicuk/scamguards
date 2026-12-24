import { describe, expect, it } from "vitest";
import type { IndexableCheckPage } from "@/lib/check-pages";
import { MIN_REPORTED_TO_SHOW, REPORTED_LIST_SIZE, reportedListView } from "@/lib/reported-by-type";

const pages = (n: number) => Array.from({ length: n }, (_, i) => ({ path: `/check/phone/${i}` }) as unknown as IndexableCheckPage);

describe("reportedListView", () => {
  it("shows nothing after a failed read or below the floor", () => {
    expect(reportedListView(null)).toBeNull();
    expect(reportedListView(pages(MIN_REPORTED_TO_SHOW - 1))).toBeNull();
    expect(reportedListView(pages(MIN_REPORTED_TO_SHOW))?.items).toHaveLength(MIN_REPORTED_TO_SHOW);
  });
  it("caps the rows but reports the real total", () => {
    const view = reportedListView(pages(36));
    expect(view?.total).toBe(36);
    expect(view?.items).toHaveLength(REPORTED_LIST_SIZE);
  });
});
