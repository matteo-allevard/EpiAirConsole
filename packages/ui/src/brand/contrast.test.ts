import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Every colour pair the art direction allows, checked against WCAG 2.2 AA (RGAA 3.2 and 3.3).
// See docs/brand/accessibility.md. A token changed in tokens.css below its threshold fails here.

const css = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");

function token(name: string): string {
  const match = new RegExp(`--byoc-${name}:\\s*(#[0-9a-f]{6})`, "i").exec(css);
  if (!match) throw new Error(`--byoc-${name} is not a hex colour in tokens.css`);
  return match[1]!;
}

/** Relative luminance, as defined by WCAG 2.2. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const channel = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
}

/** Text of any size: 4.5:1 (WCAG 1.4.3, RGAA 3.2). */
const TEXT = 4.5;
/** Outlines of controls, focus ring, graphics that carry information: 3:1 (WCAG 1.4.11, RGAA 3.3). */
const NON_TEXT = 3;

const PLAYERS = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `player-${n}`);

const rules: [foreground: string[], background: string[], minimum: number][] = [
  // Dark mode: text and player colours on the backgrounds and cards.
  [
    ["mist", "mist-2", "sun", "lilac", "ember", "success", "error", "info", ...PLAYERS],
    ["night", "night-2"],
    TEXT,
  ],
  // Night 3 is a hover background: only Mist and Sun are written on it.
  [["mist", "sun"], ["night-3"], TEXT],
  // Text on the primary button and on a player colour (number in the player chip).
  [["night"], ["sun", ...PLAYERS], TEXT],
  // Outlines of fields and controls, and the focus ring.
  [["line", "lilac", "focus"], ["night", "night-2", "night-3"], NON_TEXT],
  // Light variant.
  [["ink", "violet", "dark-sun", "dark-success", "dark-error", "dark-info"], ["paper"], TEXT],
  [["violet"], ["paper"], NON_TEXT],
];

function resolve(name: string): string {
  // --byoc-focus points to Sun in dark mode.
  return name === "focus" ? token("sun") : token(name);
}

describe("brand colour contrast", () => {
  for (const [foregrounds, backgrounds, minimum] of rules) {
    for (const foreground of foregrounds) {
      for (const background of backgrounds) {
        it(`${foreground} on ${background} reaches ${minimum}:1`, () => {
          expect(contrast(resolve(foreground), resolve(background))).toBeGreaterThanOrEqual(
            minimum
          );
        });
      }
    }
  }

  it("keeps Night 3 out of text and outlines", () => {
    expect(contrast(token("night-3"), token("night-2"))).toBeLessThan(NON_TEXT);
    expect(contrast(token("error"), token("night-3"))).toBeLessThan(TEXT);
  });

  it("points the focus ring to Sun, and to Violet on light backgrounds", () => {
    expect(css).toMatch(/--byoc-focus:\s*var\(--byoc-sun\)/);
    expect(css).toMatch(/\.byoc-light\s*\{\s*--byoc-focus:\s*var\(--byoc-violet\)/);
    expect(contrast(token("sun"), token("paper"))).toBeLessThan(NON_TEXT);
  });

  it("matches the WCAG reference values", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
  });
});
