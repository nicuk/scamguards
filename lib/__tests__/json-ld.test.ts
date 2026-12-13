import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { jsonLdScript } from "@/lib/json-ld";

const PAYLOAD = "</script><script>alert(1)</script>@x.co";

describe("jsonLdScript", () => {
  it("leaves nothing the HTML parser can act on, and parses back to the same value", () => {
    const data = { name: `Email Address: ${PAYLOAD}`, amp: "a & b", sep: "x\u2028y\u2029z" };
    const out = jsonLdScript(data);
    expect(out).not.toMatch(/[<>&\u2028\u2029]/);
    expect(out.toLowerCase()).not.toContain("</script");
    expect(out).toContain("\\u003c/script\\u003e");
    expect(out).toContain("\\u2028");
    expect(JSON.parse(out)).toEqual(data);
  });

  it("matches JSON.stringify when there is nothing to escape", () => {
    const data = { "@context": "https://schema.org", n: 1, list: ["a", "b"] };
    expect(jsonLdScript(data)).toBe(JSON.stringify(data));
  });

  it("returns valid JSON for undefined", () => {
    expect(jsonLdScript(undefined)).toBe("null");
  });
});

// Enforcer: every application/ld+json tag goes through jsonLdScript. A raw
// JSON.stringify in dangerouslySetInnerHTML anywhere in app/ or components/
// fails this test.
describe("JSON-LD sinks", () => {
  const root = fileURLToPath(new URL("../..", import.meta.url));

  function files(dir: string, out: string[] = []): string[] {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) files(p, out);
      else if (/\.(tsx|ts)$/.test(name)) out.push(p);
    }
    return out;
  }

  it("never put JSON.stringify output straight into the page", () => {
    const offenders: string[] = [];
    let ldTags = 0;
    for (const dir of ["app", "components"]) {
      for (const f of files(join(root, dir))) {
        const src = readFileSync(f, "utf8");
        if (/__html:\s*JSON\.stringify\(/.test(src)) offenders.push(relative(root, f));
        ldTags += (src.match(/application\/ld\+json/g) || []).length;
      }
    }
    expect(offenders).toEqual([]);
    expect(ldTags).toBeGreaterThan(5); // the scan really looked at the pages
  });
});
