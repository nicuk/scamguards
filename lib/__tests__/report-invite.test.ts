import { describe, expect, it } from "vitest";
import { MAX_INVITE_LINKS, buildReportInvite } from "@/lib/report-invite";
import { parseReportPrefill } from "@/lib/report-prefill";
import { reportEntryFrom } from "@/lib/analytics";

describe("buildReportInvite", () => {
  it("invites prominently, pre-filled, when nothing was found", () => {
    const invite = buildReportInvite([{ type: "phone", value: "012-345 6789" }], 0);
    expect(invite.result).toBe("none");
    expect(invite.prominent).toBe(true);
    expect(invite.links).toEqual([
      {
        href: "/submit?type=phone&value=60123456789&from=results_none",
        kind: "phone",
        display: "+60 12-345 6789",
      },
    ]);
  });

  it("is quieter when reports exist", () => {
    const invite = buildReportInvite([{ type: "bank_account", value: "5641 2345 6789" }], 3);
    expect(invite).toMatchObject({ result: "found", prominent: false });
    expect(invite.links[0].href).toBe("/submit?type=account&value=564123456789&from=results_found");
  });

  it("produces links the report form reads back as the same detail", () => {
    for (const [type, value, canonical] of [
      ["phone", "+60 12-345 6789", "60123456789"],
      ["email", "Ali@Example.COM", "ali@example.com"],
      ["bank_account", "5641-2345-6789", "564123456789"],
    ]) {
      const { links } = buildReportInvite([{ type, value }], 0);
      const search = links[0].href.split("?")[1];
      expect(parseReportPrefill(search)?.canonical, type).toBe(canonical);
      expect(reportEntryFrom(search, true)).toBe("results_none");
    }
  });

  it("falls back to the empty form for details that have no check page", () => {
    for (const input of [
      { type: "whatsapp", value: "0123456789" },
      { type: "name", value: "Ali" },
      { type: "phone", value: "12" },
      { type: "email", value: "not an email" },
      { type: "email", value: '"><img src=x>@x.co' },
      { type: "__proto__", value: "0123456789" },
    ]) {
      const { links } = buildReportInvite([input], 0);
      expect(links, input.type).toEqual([{ href: "/submit?from=results_none", kind: "other", display: null }]);
    }
    expect(buildReportInvite([], 2).links).toEqual([{ href: "/submit?from=results_found", kind: "other", display: null }]);
  });

  it("de-duplicates and caps the links", () => {
    const inputs = [
      { type: "phone", value: "0123456789" },
      { type: "phone", value: "+60123456789" },
      { type: "phone", value: "0111111111" },
      { type: "phone", value: "0122222222" },
      { type: "phone", value: "0133333333" },
    ];
    const { links } = buildReportInvite(inputs, 0);
    expect(links).toHaveLength(MAX_INVITE_LINKS);
    expect(new Set(links.map((l) => l.href)).size).toBe(links.length);
  });
});
