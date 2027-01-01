import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { QWEN_CHAT_URL } from "@/lib/ai/qwen";

const ROOT = path.resolve(__dirname, "../..");
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), "utf8");

function filesUnder(dir: string): string[] {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const file = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return entry.name === "__tests__" ? [] : filesUnder(file);
    return /\.(ts|tsx)$/.test(entry.name) ? [file] : [];
  });
}
const FILES = [...filesUnder("app"), ...filesUnder("components"), ...filesUnder("lib")];

describe("where the site uses AI", () => {
  // The privacy, home and how-it-works pages say AI only picks the details out
  // of pasted text. A new entry here means those pages need rewriting first.
  it("only reads text that a visitor pastes", () => {
    const users = FILES.filter((f) => !f.startsWith("lib/ai/") && /from "@\/lib\/ai\//.test(read(f)));
    expect(users.sort()).toEqual(["app/api/analyze-report/route.ts", "app/api/extract/route.ts"]);
  });

  it("calls the service at the one address our key works on", () => {
    expect(QWEN_CHAT_URL).toContain("dashscope-intl.");
    const withAddress = FILES.filter((f) => /dashscope[\w-]*\.aliyuncs/.test(read(f)));
    expect(withAddress).toEqual(["lib/ai/qwen.ts"]);
  });
});
