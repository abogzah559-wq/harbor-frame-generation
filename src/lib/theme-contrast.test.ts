import { describe, expect, it } from "vitest";
import { flattenAlpha, parseColor, relLum, type Rgb, type Rgba } from "./theme-import/color-math";
import { BETA_THEMES, FEATURED_CUSTOM_THEMES, TEMPLATE_THEMES, THEME_PRESETS } from "./theme";

const themes = [...Object.values(THEME_PRESETS), ...FEATURED_CUSTOM_THEMES, ...BETA_THEMES, ...TEMPLATE_THEMES];
const GROUNDS = ["canvas", "surface", "elevated", "raised"] as const;

function fromOklch(L: number, C: number, H: number, a: number): Rgba {
  const x = C * Math.cos((H * Math.PI) / 180);
  const y = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * x + 0.2158037573 * y) ** 3;
  const m = (L - 0.1055613458 * x - 0.0638541728 * y) ** 3;
  const s = (L - 0.0894841775 * x - 1.291485548 * y) ** 3;
  const channel = (v: number) => 255 * Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
  return {
    r: channel(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    g: channel(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    b: channel(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
    a,
  };
}

function read(value: string): Rgba {
  const ok = value.match(/^oklch\(([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)$/);
  const colour = ok ? fromOklch(+ok[1], +ok[2], +ok[3], ok[4] ? +ok[4] : 1) : parseColor(value);
  if (!colour) throw new Error(`Cannot read the colour ${value}`);
  return colour;
}

function contrast(a: Rgb, b: Rgb): number {
  const [low, high] = [relLum(a), relLum(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

describe.each(themes.map((theme) => [theme.id, theme] as const))("colours of %s", (_, theme) => {
  const colour = (name: string) => read(theme.tokens[`--color-${name}`]);
  const canvas = colour("canvas");
  const on = (ground: string) => flattenAlpha(colour(ground), canvas);
  const ratio = (text: string, ground: string) => contrast(flattenAlpha(colour(text), on(ground)), on(ground));

  it.each(["ink", "ink-muted", "ink-subtle"])("%s can be read on every surface", (text) => {
    for (const ground of GROUNDS) expect(ratio(text, ground), `${text} on ${ground}`).toBeGreaterThanOrEqual(4.5);
  });

  it("the accent can be read as text, and carries text", () => {
    for (const ground of ["canvas", "surface", "elevated"]) expect(ratio("accent", ground), ground).toBeGreaterThanOrEqual(4.5);
  });

  it("the red of warnings can be read as text", () => {
    for (const ground of ["canvas", "surface", "elevated"]) expect(ratio("danger", ground), ground).toBeGreaterThanOrEqual(4.5);
  });

  it("writes in solid colours", () => {
    for (const text of ["ink", "ink-muted", "ink-subtle"]) expect(colour(text).a).toBe(1);
  });
});

it("the colours repeated in a theme's own css are the ones of its table", () => {
  for (const theme of themes) {
    const own = theme.css?.match(/:root\s*{([^}]*)}/)?.[1] ?? "";
    for (const [, name, value] of own.matchAll(/(--color-[\w-]+):\s*([^;]+);/g))
      if (theme.tokens[name]) expect(value.trim(), `${theme.id} ${name}`).toBe(theme.tokens[name]);
  }
});
