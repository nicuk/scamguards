import { readdirSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { analyzeSearchResults, usableSummary } from "@/lib/ai/analyze";
import { QWEN_CHAT_URL } from "@/lib/ai/qwen";

const report = (over = {}) => ({
  scam_type: "love_scam",
  is_verified: false,
  is_disputed: false,
  evidence_url: null,
  matched_points: [{ type: "phone", value: "TYPED-BY-A-REPORTER", normalized_value: "60100000000" }],
  description: "TYPED-BY-A-REPORTER",
  ...over,
});

const answer = (content: unknown, ok = true) =>
  vi.fn(async (..._args: [string, RequestInit]) => ({
    ok,
    status: ok ? 200 : 401,
    text: async () => "refused",
    json: async () => ({ choices: [{ message: { content } }] }),
  }));

function useAnswer(content: unknown, ok = true) {
  const fetchMock = answer(content, ok);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  vi.stubEnv("DASHSCOPE_API_KEY", "test");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const STANDARD = "The information you searched has appeared in 2 previous report(s). Please exercise caution.";

describe("the summary on the results page", () => {
  it("is the AI's sentence, asked for at the address our key works on", async () => {
    const fetchMock = useAnswer(" Two people reported this.\nPlease be careful. ");
    const result = await analyzeSearchResults([report(), report()], { distinctSources: 2 });
    expect(result.summary).toBe("Two people reported this. Please be careful.");
    expect(fetchMock.mock.calls[0][0]).toBe(QWEN_CHAT_URL);
    expect(QWEN_CHAT_URL).toContain("dashscope-intl.");
  });

  it("is asked for in the visitor's language", async () => {
    const fetchMock = useAnswer("Ada laporan. Sila berhati-hati.");
    await analyzeSearchResults([report()], { distinctSources: 1 }, "ms");
    await analyzeSearchResults([report()], { distinctSources: 1 }, "en");
    const [ms, en] = fetchMock.mock.calls.map((c) => String(c[1].body));
    expect(ms).toContain("Bahasa Melayu");
    expect(en).not.toContain("Bahasa Melayu");
  });

  it("never sends the AI anything a visitor or reporter typed", async () => {
    const fetchMock = useAnswer("Reported. Please be careful.");
    await analyzeSearchResults([report()], { distinctSources: 1 });
    expect(String(fetchMock.mock.calls[0][1].body)).not.toMatch(/TYPED-BY-A-REPORTER|60100000000/);
  });

  it("leaves the verdict, percentage and reasons to our own rules", async () => {
    useAnswer('{"status":"clear","confidence":3,"summary":"ok","factors":[]}');
    const odd = await analyzeSearchResults([report(), report()], { distinctSources: 2 });
    useAnswer("", false);
    const failed = await analyzeSearchResults([report(), report()], { distinctSources: 2 });
    for (const result of [odd, failed]) {
      expect(result).toMatchObject({ status: "suspicious", confidence: 60, summary: STANDARD });
      expect(result.factors).toHaveLength(1);
    }
  });

  it("falls back when the answer is missing or the call throws", async () => {
    useAnswer(undefined);
    expect((await analyzeSearchResults([report(), report()])).summary).toBe(STANDARD);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("timeout"); }));
    expect((await analyzeSearchResults([report(), report()])).summary).toBe(STANDARD);
  });

  it("does not ask the AI when nothing was found", async () => {
    const fetchMock = useAnswer("x");
    expect((await analyzeSearchResults([])).status).toBe("no_known_info");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("usableSummary", () => {
  const facts = "Reports: 2\nSeparate reporters: 2";
  it.each([
    "This appeared in 2 reports from 2 separate reporters. Please be careful.",
    "Maklumat ini ada dalam 2 laporan berkaitan love scam. Sila berhati-hati.",
    "Nombor ini dilaporkan sebagai scammer oleh 2 orang, tetapi belum terbukti. Sila berhati-hati.",
  ])("shows %s", (text) => expect(usableSummary(text, facts)).toBe(text));

  it.each([
    "",
    "x".repeat(401),
    "This appeared in 7 reports.",
    "This person is a scammer.",
    "This is a known scammer.",
    "Dia seorang penipu.",
    "Pemilik nombor ini adalah scammer.",
    "This number looks safe.",
    "Nombor ini selamat.",
  ])("refuses %s", (text) => expect(usableSummary(text, facts)).toBeNull());
});

it("no AI file has its own address for the service", () => {
  for (const file of readdirSync("lib/ai").filter((f) => f !== "qwen.ts")) {
    expect(readFileSync(`lib/ai/${file}`, "utf8"), file).not.toContain("aliyuncs.com");
  }
});
