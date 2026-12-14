import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// The service-role client: the names read goes through rpc.
const rpc = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ createAdminClient: () => ({ rpc }) }));
// The card module reads the list's count; not needed here.
vi.mock("@/lib/leaderboard-data", () => ({ getLeaderboardCount: async () => null }));

import {
  AGREED_NAME_COPY,
  agreeOnName,
  agreedNameQualifier,
  agreedNamesFromRows,
  nameMatchKey,
  parseAgreedName,
  shownCharacters,
  titleCaseName,
  type AgreedName,
  type NameCandidate,
  type NameKind,
} from "@/lib/agreed-names";
import { getAgreedName, isMissingFunction, readAgreedNames, resetAgreedNamesLogForTests } from "@/lib/agreed-names-data";
import { shareText, shareTitle } from "@/lib/share";
import {
  CHECK_OG_ALT,
  CheckOgImage,
  HEADLINE_MAX_WIDTH,
  NAME_MAX,
  NAME_MIN,
  OTHERS_FONT,
  layoutHeadline,
  layoutName,
  textWidth,
} from "@/lib/og/check-og-image";
import { EVENT_SPECS, sanitizeEventParams } from "@/lib/analytics";
import { parseLeaderboardRows } from "@/lib/leaderboard";

const read = (p: string) => readFileSync(fileURLToPath(new URL(`../../${p}`, import.meta.url)), "utf8");

// Never says the identifier, or the person named, is a scammer.
const ACCUSING = /\bis a scam(mer)?\b|\bscammer\b|\bpenipu\b|\bfraudster\b|\bcriminal\b|\bconfirmed\b|\bdisahkan sebagai\b|\bguilty\b/i;

const person = (value: string, sourceNo: number, reportedAt = "2026-12-01T00:00:00Z"): NameCandidate => ({
  kind: "person",
  value,
  sourceNo,
  reportedAt,
});
const company = (value: string, sourceNo: number, reportedAt = "2026-12-01T00:00:00Z"): NameCandidate => ({
  kind: "company",
  value,
  sourceNo,
  reportedAt,
});

describe("matching: spellings of one name share a key", () => {
  const SAME: [NameKind, string[]][] = [
    // Malay: bin / binti / b. / bt. / bte, honorifics, case, spacing, punctuation
    ["person", ["Ahmad Faizal bin Ismail", "AHMAD FAIZAL B. ISMAIL", "ahmad  faizal ismail", "En. Ahmad Faizal Bin Ismail", "Encik Ahmad Faizal bin Ismail", "Ahmad Faizal Ismail."]],
    ["person", ["Siti Aminah binti Yusof", "Siti Aminah Bt. Yusof", "Puan Siti Aminah Yusof", "SITI AMINAH BTE YUSOF", "Pn Siti Aminah binti Yusof"]],
    ["person", ["Dato' Lee Chong Wei", "Lee Chong Wei", "Datuk Lee Chong Wei"]],
    ["person", ["Hj. Mohd Nor bin Abdullah", "Mohd Nor Abdullah", "Haji Mohd Nor b Abdullah"]],
    // Chinese: case, honorifics, hyphenated given names
    ["person", ["Tan Ah Kow", "TAN AH KOW", "Mr. Tan Ah Kow", "Mr Tan  Ah Kow"]],
    ["person", ["Lim Mei-Ling", "Lim Mei Ling", "LIM MEI LING", "Ms Lim Mei-Ling"]],
    // Indian: a/l, a/p, s/o, d/o, in any case and spacing
    ["person", ["Raj Kumar a/l Muthu", "RAJ KUMAR A/L MUTHU", "Raj Kumar Muthu", "Dr Raj Kumar s/o Muthu", "Raj Kumar A / L Muthu"]],
    ["person", ["Priya a/p Subramaniam", "Priya Subramaniam", "PRIYA D/O SUBRAMANIAM"]],
    // Width and invisible characters (NFKC, zero-width space)
    ["person", ["ＡＨＭＡＤ　ＦＡＩＺＡＬ", "Ahmad Faizal", "Ah​mad Faizal"]],
    // Companies: Sdn Bhd / Berhad / Enterprise / Ent / PLT / (M)
    ["company", ["Maju Jaya Sdn Bhd", "MAJU JAYA SDN. BHD.", "Maju Jaya Sdn. Bhd. (M)", "Maju Jaya Berhad", "Maju Jaya Enterprise", "Maju Jaya PLT"]],
    ["company", ["Faizal Trading Ent.", "Faizal Trading Enterprise", "FAIZAL TRADING ENTERPRISES"]],
  ];
  it.each(SAME)("%s: %j", (kind, spellings) => {
    const keys = spellings.map((s) => nameMatchKey(kind, s));
    expect(keys[0]).not.toBeNull();
    for (const k of keys) expect(k).toBe(keys[0]);
  });

  it("does not merge different names, or the same words in another order", () => {
    expect(nameMatchKey("person", "Tan Ah Kow")).not.toBe(nameMatchKey("person", "Ah Kow Tan"));
    expect(nameMatchKey("person", "Ahmad Faizal")).not.toBe(nameMatchKey("person", "Ahmad Faisal"));
    // "Tan" the surname is not an honorific
    expect(nameMatchKey("person", "Tan Mei Ling")).toBe("tan mei ling");
  });

  it("keeps particles in a company name, and suffixes in a person's", () => {
    expect(nameMatchKey("company", "Ali bin Abu Enterprise")).toBe("ali bin abu");
    expect(nameMatchKey("person", "Maju Jaya Sdn Bhd")).toBe("maju jaya sdn bhd");
  });
});

describe("not a name: never matched, never shown", () => {
  const REJECTED = [
    "", "   ", "Ali", "Siti", "Mr Ali", "Encik", "a/l",
    "0123456789", "Ali Ahmad 123456", "Ali 012345678", "Ahmad 1234 5678", "ali@gmail.com", "Ali @ Abu",
    "www.ali-shop.com", "https://x.my/ali", "facebook.com/ali.ahmad", "shopee.my/seller",
    "scammer", "SCAMMER", "Penipu Ali Ahmad", "Ali Ahmad penipu", "unknown", "Unknown person", "Tak tahu", "tidak tahu", "N/A", "n/a", "none", "-", "???",
    "Maybank", "MAYBANK BERHAD", "Public Bank", "CIMB Bank Berhad", "Bank Islam", "Bank Rakyat", "Touch 'n Go", "Touch n Go eWallet", "Hong Leong Bank", "bank",
    "x".repeat(121),
    // insults (Malay, English, romanised Chinese dialects) as any word
    "Bodoh", "Ali Bodoh", "BABI ALI", "Ahmad Sial", "Bangsat Betul", "Anjing Kurap", "Pukimak Tan", "Lancau Lim",
    "Cibai Wong", "stupid guy", "Idiot Ahmad", "Bastard Lim", "Fuck You", "Kanina Ah Beng",
    // address words as any word
    "Jalan Ampang", "Jln Ampang", "Lorong Maju", "Lrg Maju", "Taman Melati", "Tmn Melati", "Kampung Baru",
    "Kg Baru Ali", "Blok A Pangsapuri", "No. 5 Ali", "No 5 Ali Abu", "Lot 1234 Ali", "Tingkat 3 Wisma", "Ali Abu Jalan Ampang",
  ];
  it.each(REJECTED)("%j", (value) => {
    expect(nameMatchKey("person", value)).toBeNull();
    expect(nameMatchKey("company", value)).toBeNull();
  });

  it("insult and address words are matched as whole words only", () => {
    expect(nameMatchKey("person", "Ali Jalani")).toBe("ali jalani");
    expect(nameMatchKey("person", "Tamanna Begum")).toBe("tamanna begum");
    expect(nameMatchKey("person", "Siti Nordin")).toBe("siti nordin");
    expect(nameMatchKey("company", "Kampungan Store")).toBe("kampungan store");
  });

  it("Han names: 2 or more Han characters qualify, matched on the full normalised form", () => {
    expect(nameMatchKey("person", "陈伟")).toBe("陈伟");
    expect(nameMatchKey("person", " 陈 伟 ")).toBe("陈 伟");
    expect(nameMatchKey("person", "陈")).toBeNull();
    expect(nameMatchKey("person", "陈伟 Tan Wei")).toBe("陈伟 tan wei");
    expect(nameMatchKey("person", "陈伟 TAN WEI")).toBe(nameMatchKey("person", "陈伟 Tan Wei"));
    expect(nameMatchKey("person", "陈伟 Tan Wei")).not.toBe(nameMatchKey("person", "Tan Wei"));
    expect(nameMatchKey("person", "陈伟 Tan Wei")).not.toBe(nameMatchKey("person", "陈伟"));
    expect(nameMatchKey("company", "大发贸易")).toBe("大发贸易");
    expect(agreeOnName([person("陈伟", 1), person("陈伟", 2)])).toMatchObject({ display: "陈伟", sources: 2 });
    expect(agreeOnName([person("陈伟 Tan Wei", 1), person("陈伟 TAN WEI", 2)])).toMatchObject({ display: "陈伟 Tan Wei" });
    expect(agreeOnName([person("陈伟 Tan Wei", 1), person("Tan Wei", 2)])).toBeNull();
    expect(agreeOnName([person("陈", 1), person("陈", 2)])).toBeNull();
  });

  it("a particle does not count as a word in a person's name", () => {
    expect(nameMatchKey("person", "Bin Ali")).toBeNull();
    expect(nameMatchKey("person", "Ali a/l")).toBeNull();
  });

  it("a single word of 5 letters or more is a name; two short words are too", () => {
    expect(nameMatchKey("person", "Ahmad")).toBe("ahmad");
    expect(nameMatchKey("person", "Ali Abu")).toBe("ali abu");
    expect(nameMatchKey("person", "Ali bin Abu")).toBe("ali abu");
    // up to 5 digits can be part of a name (a company, say); 6 or more cannot
    expect(nameMatchKey("company", "Kedai 12345 Enterprise")).toBe("kedai 12345");
  });

  it("even three sources agreeing on a non-name show nothing", () => {
    expect(agreeOnName([person("Scammer", 1), person("scammer", 2), person("SCAMMER", 3)])).toBeNull();
    expect(agreeOnName([company("Maybank", 1), company("Maybank", 2)])).toBeNull();
    expect(agreeOnName([person("Ali", 1), person("Ali", 2), person("ALI", 3)])).toBeNull();
  });
});

describe("agreeing", () => {
  it("needs two separate sources: one source giving it twice is not enough", () => {
    expect(agreeOnName([person("Lim Mei Ling", 1), person("Lim Mei Ling", 1)])).toBeNull();
    expect(agreeOnName([person("Lim Mei Ling", 1), person("Lim Mei Ling", 2)])).toMatchObject({ sources: 2 });
  });

  it("two pre-011 reports without a fingerprint arrive as ONE source (migration 015) and do not qualify", () => {
    // the database numbers every pre-011 report of an identifier as one source
    const rows = [
      {
        type: "phone",
        normalized_value: "60120000051",
        candidates: [
          { name_type: "name", name_value: "Siti Aminah binti Yusof", source_no: 1, reported_at: "2025-01-01T00:00:00Z" },
          { name_type: "name", name_value: "Siti Aminah binti Yusof", source_no: 1, reported_at: "2025-02-01T00:00:00Z" },
        ],
      },
    ];
    expect(agreedNamesFromRows(rows).size).toBe(0);
  });

  it("shows a spelling only 2+ sources typed (case and spacing ignored), title-cased unless 2+ typed the same capitals", () => {
    expect(
      agreeOnName([person("AHMAD FAIZAL BIN ISMAIL", 1), person("Ahmad Faizal bin Ismail", 2), person("Ahmad Faizal bin Ismail", 3)])
    ).toEqual({ kind: "person", display: "Ahmad Faizal bin Ismail", sources: 3, otherNames: 0 });
    expect(agreeOnName([person("RAJ KUMAR A/L MUTHU", 1), person("raj kumar a/l muthu", 2)])?.display).toMatch(/^Raj Kumar a\/l Muthu$/);
    expect(agreeOnName([company("MAJU JAYA SDN. BHD. (M)", 1), company("MAJU JAYA SDN. BHD. (M)", 2)])?.display).toBe("Maju Jaya Sdn. Bhd. (M)");
    expect(agreeOnName([person("  Farah   Nadia ", 1), person("Farah Nadia", 2)])?.display).toBe("Farah Nadia");
  });

  it("one reporter cannot choose the shown text: honorifics, particles, suffixes and symbols one source added are not shown", () => {
    // "ALI ABU"(s1), "Ali bin Abu"(s2), "Ali Abu 🖕" x3 (s3): the emoji is not
    // a shown character, "ali abu" has 2 sources, no exact capitals have 2
    const emoji = [person("ALI ABU", 1), person("Ali bin Abu", 2), ...[0, 1, 2].map(() => person("Ali Abu 🖕", 3))];
    expect(agreeOnName(emoji)).toEqual({ kind: "person", display: "Ali Abu", sources: 3, otherNames: 0 });
    // "ali abu"(1), "Ali Abu"(2), "Dato' Ali Abu" x2 (3): one source's honorific is not shown
    const honorific = [person("ali abu", 1), person("Ali Abu", 2), person("Dato' Ali Abu", 3), person("Dato' Ali Abu", 3)];
    expect(agreeOnName(honorific)).toEqual({ kind: "person", display: "Ali Abu", sources: 3, otherNames: 0 });
    // "Maju Jaya Sdn Bhd"(1), "Maju Jaya Enterprise"(2): neither legal form, the matching form
    expect(agreeOnName([company("Maju Jaya Sdn Bhd", 1), company("Maju Jaya Enterprise", 2)])).toEqual({
      kind: "company",
      display: "Maju Jaya",
      sources: 2,
      otherNames: 0,
    });
    // no spelling with 2 sources: the matching form, title-cased, without particles
    expect(agreeOnName([person("Ahmad Faizal bin Ismail", 1), person("AHMAD FAIZAL B. ISMAIL", 2)])?.display).toBe("Ahmad Faizal Ismail");
    // a spelling two separate sources typed is shown, honorific included
    expect(agreeOnName([person("Dato' Ali Abu", 1), person("DATO' ALI ABU", 2), person("Ali Abu", 3)])?.display).toBe("Dato' Ali Abu");
    // exact capitals only when 2 sources typed them
    expect(agreeOnName([person("Tan McDonald", 1), person("Tan McDonald", 2)])?.display).toBe("Tan McDonald");
    expect(agreeOnName([person("Tan McDonald", 1), person("TAN MCDONALD", 2)])?.display).toBe("Tan Mcdonald");
    expect(
      agreeOnName([person("Tan McDonald", 1, "2026-06-01T00:00:00Z"), person("tan mcdonald", 2, "2026-01-01T00:00:00Z")])?.display
    ).toBe("Tan Mcdonald");
    expect(agreeOnName([person("tAN mEI lING", 1), person("Tan Mei Ling", 2), person("TAN MEI LING", 3)])?.display).toBe("Tan Mei Ling");
  });

  it("how often one source repeats itself never matters: most sources, then most recent, then alphabetical", () => {
    const older = "2026-01-01T00:00:00Z";
    const newer = "2026-06-01T00:00:00Z";
    const flood = [...Array.from({ length: 6 }, () => person("Ahmad Faizal bin Ismail", 1, older)), person("Ahmad Faizal bin Ismail", 2, older)];
    // two spellings, 2 sources each: the more recent wins, whatever the row counts
    expect(agreeOnName([...flood, person("Ahmad Faizal Ismail", 3, newer), person("Ahmad Faizal Ismail", 4, newer)])?.display).toBe(
      "Ahmad Faizal Ismail"
    );
    // same sources, same time: alphabetical on the folded spelling ("bin" < "ismail")
    expect(agreeOnName([...flood, person("Ahmad Faizal Ismail", 3, older), person("Ahmad Faizal Ismail", 4, older)])?.display).toBe(
      "Ahmad Faizal bin Ismail"
    );
    // more sources beats more recent
    expect(
      agreeOnName([...flood, person("Ahmad Faizal bin Ismail", 5, older), person("Ahmad Faizal Ismail", 3, newer), person("Ahmad Faizal Ismail", 4, newer)])
        ?.display
    ).toBe("Ahmad Faizal bin Ismail");
    // one source typing the same spelling many times never makes it a 2-source spelling
    expect(agreeOnName([...flood.slice(0, 6), person("AHMAD FAIZAL ISMAIL", 2)])?.display).toBe("Ahmad Faizal Ismail");
  });

  it("shows only letters, combining marks, spaces and ' . - / ( ) & ,", () => {
    expect(shownCharacters("Ali Abu 🖕")).toBe("Ali Abu");
    expect(shownCharacters("  Ali #1 Abu!!! ")).toBe("Ali Abu");
    expect(shownCharacters("Maju & Co. (M) Sdn. Bhd., KL")).toBe("Maju & Co. (M) Sdn. Bhd., KL");
    expect(shownCharacters("Raj Kumar a/l Muthu")).toBe("Raj Kumar a/l Muthu");
    expect(shownCharacters("O'Neil-Smith")).toBe("O'Neil-Smith");
    expect(shownCharacters("José Núñez")).toBe("José Núñez");
    expect(shownCharacters("Ali‮ubA")).toBe("AliubA");
    expect(shownCharacters("- Ali Abu ,")).toBe("Ali Abu");
    const SHOWN = new RegExp(String.raw`^[\p{L}\p{M} '.\-/()&,]+$`, "u");
    const nasty = ["Ali Abu 🖕🖕", "Ali <b>Abu</b>", "Ali Abu $$$", "Ali Abu ™ ©", "Ali Abu Bakar", "Ali Abu 12345", "Ali_Abu Bakar", "Ali Abu ❤️", "Ali Abu = 10"];
    for (const v of nasty) {
      const out = agreeOnName([person(v, 1), person(v, 2)]);
      expect(out, v).not.toBeNull();
      expect(out!.display, v).toMatch(SHOWN);
    }
  });

  it("keeps a mixed-case spelling as typed", () => {
    expect(titleCaseName("Tan McDonald")).toBe("Tan McDonald");
    expect(titleCaseName("LIM MEI-LING")).toBe("Lim Mei-Ling");
    expect(titleCaseName("陈亚狗")).toBe("陈亚狗");
  });

  it("several agreed names: most sources first (tie: the most recent), the others only counted", () => {
    const out = agreeOnName([
      person("Ahmad Faizal", 1, "2026-01-01T00:00:00Z"),
      person("Ahmad Faizal", 2, "2026-01-02T00:00:00Z"),
      person("Ahmad Faizal", 3, "2026-01-03T00:00:00Z"),
      person("Nurul Huda", 4, "2026-06-01T00:00:00Z"),
      person("Nurul Huda", 5, "2026-06-02T00:00:00Z"),
      person("Kumar Selvam", 6, "2026-12-01T00:00:00Z"), // one source: not agreed, not counted
    ]);
    expect(out).toEqual({ kind: "person", display: "Ahmad Faizal", sources: 3, otherNames: 1 });
    const tie = agreeOnName([
      person("Ahmad Faizal", 1, "2026-01-01T00:00:00Z"),
      person("Ahmad Faizal", 2, "2026-01-02T00:00:00Z"),
      company("Nurul Huda Enterprise", 3, "2026-06-01T00:00:00Z"),
      company("NURUL HUDA SDN BHD", 4, "2026-06-02T00:00:00Z"),
    ]);
    expect(tie).toMatchObject({ kind: "company", sources: 2, otherNames: 1 });
  });

  it("keeps a person's name and a company name apart", () => {
    expect(agreeOnName([person("Maju Jaya", 1), company("Maju Jaya", 2)])).toBeNull();
  });

  it("reads one row per identifier with its candidates, and skips rows and candidates of any other shape", () => {
    const rows = [
      {
        type: "phone",
        normalized_value: "60140000001",
        candidates: [
          { name_type: "name", name_value: "Ahmad Faizal bin Ismail", source_no: 1, reported_at: "2026-12-01T00:00:00Z" },
          { name_type: "name", name_value: "AHMAD FAIZAL ISMAIL", source_no: 2, reported_at: "2026-11-01T00:00:00Z" },
          { name_type: "whatsapp", name_value: "Ahmad Faizal", source_no: 3, reported_at: "2026-12-01T00:00:00Z" },
          { name_type: "name", name_value: "Ahmad Faizal", source_no: "x", reported_at: "2026-12-01T00:00:00Z" },
          null,
        ],
      },
      {
        type: "bank_account",
        normalized_value: "5550002222",
        candidates: [
          { name_type: "company", name_value: "Maju Jaya Sdn Bhd", source_no: 1, reported_at: "2026-12-01T00:00:00Z" },
          { name_type: "company", name_value: "MAJU JAYA SDN. BHD.", source_no: 2, reported_at: "2026-12-02T00:00:00Z" },
        ],
      },
      { type: "email", normalized_value: "a@b.my", candidates: "nope" },
      { type: "phone", normalized_value: "60140000002", name_type: "name", name_value: "Lim Mei Ling", source_no: 1, reported_at: "2026-12-01T00:00:00Z" },
      null,
      "nope",
    ];
    const out = agreedNamesFromRows(rows);
    // no spelling typed by 2 sources: the matching form, title-cased ("bin" was one source's)
    expect(out.get("phone:60140000001")).toEqual({ kind: "person", display: "Ahmad Faizal Ismail", sources: 2, otherNames: 0 });
    // "Maju Jaya Sdn Bhd" / "MAJU JAYA SDN. BHD." differ in their dots: the matching form, no suffix
    expect(out.get("bank_account:5550002222")).toEqual({ kind: "company", display: "Maju Jaya", sources: 2, otherNames: 0 });
    expect(out.size).toBe(2);
    expect(agreedNamesFromRows(null).size).toBe(0);
  });

  it("accepts from a cached row only a well-formed agreed name", () => {
    const good: AgreedName = { kind: "person", display: "Ahmad Faizal", sources: 2, otherNames: 0 };
    expect(parseAgreedName(good)).toEqual(good);
    for (const bad of [null, "x", { ...good, sources: 1 }, { ...good, kind: "bot" }, { ...good, display: " " }, { ...good, otherNames: -1 }, { ...good, display: "x".repeat(121) }]) {
      expect(parseAgreedName(bad)).toBeNull();
    }
    const [entry] = parseLeaderboardRows([
      { type: "phone", normalized_value: "60123456789", distinct_sources: 2, total_reports: 2, evidence_reports: 0, top_scam_type: "job_scam", scam_types: ["job_scam"], agreed_name: good },
    ]);
    expect(entry.agreedName).toEqual(good);
    const [none] = parseLeaderboardRows([{ type: "phone", normalized_value: "60123456789", distinct_sources: 2, total_reports: 2 }]);
    expect(none.agreedName).toBeNull();
  });
});

describe("wording", () => {
  it("always says who gave it and that it may be fake or stolen, in both languages", () => {
    expect(agreedNameQualifier({ kind: "person", sources: 2 }, "en")).toBe("Name given by 2 reporters · may be fake or stolen");
    expect(agreedNameQualifier({ kind: "person", sources: 2 }, "ms")).toBe("Nama diberi oleh 2 pelapor · mungkin palsu atau dicuri");
    expect(agreedNameQualifier({ kind: "company", sources: 3 }, "en")).toBe("Company name given by 3 reporters · may be fake or stolen");
    expect(agreedNameQualifier({ kind: "company", sources: 3 }, "ms")).toBe("Nama syarikat diberi oleh 3 pelapor · mungkin palsu atau dicuri");
    expect(AGREED_NAME_COPY.en.others(1)).toBe("+1 other name");
    expect(AGREED_NAME_COPY.en.others(2)).toBe("+2 other names");
    expect(AGREED_NAME_COPY.ms.others(2)).toBe("+2 nama lain");
  });

  it("the list rows and the check page render the name with its qualifier, never alone", () => {
    const comp = read("components/leaderboard/agreed-name.tsx");
    expect(comp).toContain("{agreedNameQualifier(name, lang)}");
    expect(read("components/leaderboard/leaderboard-list.tsx")).toContain("<AgreedNameLine name={e.agreedName}");
    expect(read("components/home/most-reported-top10-view.tsx")).toContain("<AgreedNameLine name={e.agreedName}");
    expect(read("app/check/[type]/[id]/page.tsx")).toContain("<AgreedNameLine name={aggregate.agreedName}");
  });
});

describe("the share text", () => {
  const name: AgreedName = { kind: "person", display: "Ahmad Faizal bin Ismail", sources: 2, otherNames: 1 };
  const subject = { display: "012-345 6789", distinctSources: 3, url: "https://scamguards.app/check/phone/60123456789", name };

  it("gives the name after its qualifier, in both languages, and never accuses", () => {
    const en = shareText(subject, "en");
    const ms = shareText(subject, "ms");
    expect(en).toContain("Name given by 2 reporters, may be fake or stolen: Ahmad Faizal bin Ismail.");
    expect(en).toContain("Nama diberi oleh 2 pelapor, mungkin palsu atau dicuri: Ahmad Faizal bin Ismail.");
    expect(ms.split("\n")[0]).toContain("Nama diberi oleh 2 pelapor");
    for (const text of [en, ms]) {
      expect(text, text).not.toMatch(ACCUSING);
      // the name is never the subject of a sentence, and its qualifier comes first
      expect(text).not.toMatch(/Ahmad Faizal bin Ismail (is|has|telah)\b/);
      for (const line of text.split("\n").slice(0, 2)) {
        const caveat = Math.max(line.indexOf("may be fake or stolen"), line.indexOf("mungkin palsu atau dicuri"));
        expect(caveat).toBeGreaterThan(-1);
        expect(caveat).toBeLessThan(line.indexOf("Ahmad Faizal"));
      }
    }
    const company = shareText({ ...subject, name: { ...name, kind: "company", display: "Maju Jaya Sdn Bhd" } }, "en");
    expect(company).toContain("Company name given by 2 reporters, may be fake or stolen: Maju Jaya Sdn Bhd.");
  });

  it("without a name the text is as before", () => {
    expect(shareText({ ...subject, name: null }, "en")).toBe(shareText({ display: subject.display, distinctSources: 3, url: subject.url }, "en"));
    expect(shareText({ ...subject, name: null }, "en")).not.toMatch(/Name given/);
  });

  it("the share sheet title and analytics never carry the name", () => {
    expect(shareTitle("012-345 6789", "en")).not.toContain("Ahmad");
    const src = read("components/leaderboard/share-control.tsx");
    expect(src).toContain('trackEvent("leaderboard_shared", { channel, id_type: ID_TYPE[checkType], rank, surface })');
    expect(Object.keys(EVENT_SPECS.leaderboard_shared).sort()).toEqual(["channel", "id_type", "rank", "surface"]);
    const clean = sanitizeEventParams("leaderboard_shared", {
      channel: "whatsapp",
      id_type: "phone",
      surface: "check_page",
      name: "Ahmad Faizal bin Ismail",
    } as never) as Record<string, unknown> | null;
    expect(JSON.stringify(clean ?? {})).not.toContain("Ahmad");
  });
});

describe("the share card", () => {
  const base = { type: "phone" as const, headline: "012-345 6789", distinctSources: 3, scamTypes: ["job_scam"] };
  const name: AgreedName = { kind: "person", display: "Ahmad Faizal bin Ismail", sources: 2, otherNames: 0 };

  it("puts the name under the identifier, smaller, with the bilingual qualifier, and never accuses", () => {
    const html = renderToStaticMarkup(CheckOgImage({ subject: { ...base, name } }));
    const at = (s: string) => html.indexOf(s);
    expect(at("012-345 6789")).toBeGreaterThan(-1);
    expect(at("Ahmad Faizal bin Ismail")).toBeGreaterThan(at("012-345 6789"));
    expect(html).toContain("Name given by 2 reporters · may be fake or stolen");
    expect(html).toContain("Nama diberi oleh 2 pelapor · mungkin palsu atau dicuri");
    expect(html).not.toMatch(ACCUSING);
    const head = layoutHeadline("phone", base.headline, true);
    expect(layoutName(name).fontSize).toBeLessThan(head.fontSize / 2);
    expect(CHECK_OG_ALT).not.toContain("Ahmad");
  });

  it("keeps the 64 px rhythm with a name: 56 px under the brand row, 20 px above the footer, and it all fits", () => {
    const block = (named: boolean) => {
      const html = renderToStaticMarkup(CheckOgImage({ subject: { ...base, name: named ? name : null } }));
      return html.match(/flex-grow:1;justify-content:center;margin-top:(\d+)px;margin-bottom:(\d+)px/)?.slice(1);
    };
    expect(block(true)).toEqual(["56", "20"]);
    expect(block(true)).toEqual(block(false));
    // and the named block is no taller than the card without a name (same estimate for both, 1.2 line height):
    // label, identifier, name and qualifier, the count pill, the scam types
    const height = (head: { lines: string[]; fontSize: number }, named: boolean) =>
      22 * 1.2 + 6 + head.lines.length * head.fontSize * 1.06 +
      (named ? 6 + NAME_MAX * 1.2 + 2 + 17 * 1.2 : 0) +
      (named ? 10 + 4 + 30 * 1.2 + 2 + 19 * 1.2 + 6 : 18 + 6 + 34 * 1.2 + 2 + 21 * 1.2 + 8) +
      (named ? 10 : 14) + (3 + 22 * 1.2 + 5);
    const unnamed = height(layoutHeadline("phone", base.headline), false);
    const phone = layoutHeadline("phone", base.headline, true);
    const email = layoutHeadline("email", "a.very.long.address.for.layout.testing@some-long-domain-name.example", true);
    expect(email.lines).toHaveLength(2);
    expect(height(phone, true)).toBeLessThanOrEqual(unnamed);
    expect(height(email, true)).toBeLessThanOrEqual(unnamed);
  });

  it("without a name the card is as before", () => {
    const html = renderToStaticMarkup(CheckOgImage({ subject: { ...base, name: null } }));
    expect(html).not.toContain("given by");
    expect(layoutHeadline("phone", base.headline)).toEqual(layoutHeadline("phone", base.headline, false));
  });

  it("fits a long company name and its qualifier on one line each", () => {
    const long: AgreedName = {
      kind: "company",
      display: "Syarikat Pelaburan Emas Dan Hartanah Antarabangsa Global Malaysia Sdn Bhd",
      sources: 12,
      otherNames: 2,
    };
    const l = layoutName(long);
    expect(l.others).toBe("+2 other names · +2 nama lain");
    expect(textWidth(l.text, l.fontSize) + textWidth(l.others!, OTHERS_FONT) + 14).toBeLessThanOrEqual(HEADLINE_MAX_WIDTH);
    expect(l.fontSize).toBeGreaterThanOrEqual(NAME_MIN);
    // longer still: cut at the end
    const longer = layoutName({ ...long, display: long.display + " Trading Holdings International" });
    expect(longer.text.endsWith("…")).toBe(true);
    expect(longer.fontSize).toBe(NAME_MIN);
    expect(textWidth(longer.text, longer.fontSize) + textWidth(longer.others!, OTHERS_FONT) + 14).toBeLessThanOrEqual(HEADLINE_MAX_WIDTH);
    expect(textWidth(l.qualifier, l.qualifierSize)).toBeLessThanOrEqual(HEADLINE_MAX_WIDTH);
    expect(l.qualifier).toContain("Company name given by 12 reporters · may be fake or stolen");
    expect(l.qualifier).toContain("Nama syarikat diberi oleh 12 pelapor · mungkin palsu atau dicuri");
    const short = layoutName({ ...long, display: "Maju Jaya Sdn Bhd", otherNames: 0 });
    expect(short).toMatchObject({ text: "Maju Jaya Sdn Bhd", fontSize: NAME_MAX, others: null });
  });
});

describe("reading names (lib/agreed-names-data.ts)", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    resetAgreedNamesLogForTests();
    rpc.mockReset();
  });
  afterEach(() => vi.restoreAllMocks());

  const rows = [
    {
      type: "phone",
      normalized_value: "60123456789",
      candidates: [
        { name_type: "name", name_value: "Ahmad Faizal", source_no: 1, reported_at: "2026-12-01T00:00:00Z" },
        { name_type: "name", name_value: "AHMAD FAIZAL", source_no: 2, reported_at: "2026-12-02T00:00:00Z" },
      ],
    },
  ];

  it("reads the pairs in one call and returns the agreed names", async () => {
    rpc.mockResolvedValue({ data: rows, error: null });
    const out = await readAgreedNames([{ type: "phone", normalized_value: "60123456789" }, { type: "email", normalized_value: "a@b.my" }]);
    expect(rpc).toHaveBeenCalledWith("get_reported_name_candidates", {
      p_types: ["phone", "email"],
      p_values: ["60123456789", "a@b.my"],
    });
    expect(out.get("phone:60123456789")).toMatchObject({ display: "Ahmad Faizal", sources: 2 });
    await expect(getAgreedName("phone", "60123456789")).resolves.toMatchObject({ display: "Ahmad Faizal" });
    await expect(getAgreedName("account", "60123456789")).resolves.toBeNull();
  });

  it("before migration 015: no names, nothing thrown, logged ONCE", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "PGRST202", message: "Could not find the function public.get_reported_name_candidates" } });
    for (let i = 0; i < 3; i++) {
      await expect(readAgreedNames([{ type: "phone", normalized_value: "60123456789" }])).resolves.toEqual(new Map());
    }
    expect(console.error).toHaveBeenCalledTimes(1);
    expect(String((console.error as unknown as { mock: { calls: unknown[][] } }).mock.calls[0][0])).toMatch(/migration 015/);
  });

  it("any other failure: no names, nothing thrown, logged", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "57014", message: "timeout" } });
    await expect(readAgreedNames([{ type: "phone", normalized_value: "60123456789" }])).resolves.toEqual(new Map());
    rpc.mockRejectedValueOnce(new Error("network down"));
    await expect(getAgreedName("phone", "60123456789")).resolves.toBeNull();
    expect(console.error).toHaveBeenCalledTimes(2);
  });

  it("reads nothing for no identifiers, and at most 100 per call", async () => {
    await readAgreedNames([]);
    expect(rpc).not.toHaveBeenCalled();
    rpc.mockResolvedValue({ data: [], error: null });
    await readAgreedNames(Array.from({ length: 120 }, (_, i) => ({ type: "phone", normalized_value: `6012345${String(i).padStart(4, "0")}` })));
    expect((rpc.mock.calls[0][1] as { p_types: string[] }).p_types).toHaveLength(100);
  });

  it("recognises a missing function by code or message only", () => {
    expect(isMissingFunction({ code: "PGRST202", message: "" })).toBe(true);
    expect(isMissingFunction({ code: "42883", message: "" })).toBe(true);
    expect(isMissingFunction({ message: "function public.get_reported_name_candidates(text[], text[]) does not exist" })).toBe(true);
    expect(isMissingFunction({ code: "57014", message: "canceling statement due to statement timeout" })).toBe(false);
    expect(isMissingFunction(null)).toBe(false);
  });
});

describe("where a name never goes", () => {
  it("not in the page <title>, og:title, description, JSON-LD, sitemap, URLs or the card's alt text", () => {
    const seo = read("lib/check-page-seo.ts");
    expect(seo).not.toMatch(/agreedName|agreed_name|agreed-names/);
    const page = read("app/check/[type]/[id]/page.tsx");
    // the name reaches the page only through AgreedNameLine and the share control
    expect(page.match(/agreedName/g)).toHaveLength(2);
    for (const p of ["app/sitemap.ts", "lib/utils/check-url.ts", "lib/analytics.ts", "app/most-reported/[[...filters]]/page.tsx"]) {
      expect(read(p), p).not.toMatch(/agreedName|agreed_name|agreed-names/);
    }
    expect(read("lib/leaderboard.ts").match(/agreedName/g)).toHaveLength(2); // the field and its parse, not the JSON-LD
  });
});
