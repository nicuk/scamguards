import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// WCAG AA for normal text is 4.5:1. The shared text colours sit on white, on
// the grey "muted" fill and on pale tints of the site's own colours.
const css = readFileSync(join(__dirname, "..", "..", "app", "globals.css"), "utf8");
const light = css.slice(css.indexOf(":root {"), css.indexOf(".dark {"));

type Rgb = [number, number, number];

function token(name: string): Rgb {
  const m = light.match(new RegExp(`--${name}:\\s*([\\d.]+) ([\\d.]+)% ([\\d.]+)%;`));
  if (!m) throw new Error(`--${name} is not in :root`);
  const [h, s, l] = [Number(m[1]), Number(m[2]) / 100, Number(m[3]) / 100];
  const k = (n: number) => (n + h / 30) % 12;
  const f = (n: number) => l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)];
}

const tint = (top: Rgb, alpha: number): Rgb => top.map((v) => v * alpha + (1 - alpha)) as Rgb;

function luminance(c: Rgb): number {
  const [r, g, b] = c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("text colours are readable", () => {
  const red = token("destructive");
  const blue = token("primary");
  const muted = token("muted");
  const page = token("background");

  it.each<[string, Rgb, Rgb]>([
    ["grey text on the page", token("muted-foreground"), page],
    ["grey text on the grey fill", token("muted-foreground"), muted],
    ["grey text on the red strip of loss figures", token("muted-foreground"), tint(red, 0.05)],
    ["grey text on a blue tint", token("muted-foreground"), tint(blue, 0.1)],
    ["red text on the page", red, page],
    ["red text on its own tint (a reported result)", red, tint(red, 0.1)],
    ["text on a red button", token("destructive-foreground"), red],
    ["text on a blue button", token("primary-foreground"), blue],
    ["blue text on its own tint", blue, tint(blue, 0.1)],
  ])("%s", (_name, text, ground) => {
    expect(contrast(text, ground)).toBeGreaterThanOrEqual(4.5);
  });
});
