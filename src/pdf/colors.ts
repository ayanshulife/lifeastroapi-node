/**
 * Colour math for branded reports: read a CSS colour and keep it readable on paper.
 *
 * Pure and integer where it prints (hex channels are whole numbers), so every SDK prints the same bytes.
 */
import { own } from "./locales.js";

/** Red, green and blue, 0 to 255. */
export type Rgb = [number, number, number];

// The CSS named colours.
const NAMED_COLORS: Record<string, string> = {
  aliceblue: "f0f8ff", antiquewhite: "faebd7", aqua: "00ffff", aquamarine: "7fffd4", azure: "f0ffff",
  beige: "f5f5dc", bisque: "ffe4c4", black: "000000", blanchedalmond: "ffebcd", blue: "0000ff",
  blueviolet: "8a2be2", brown: "a52a2a", burlywood: "deb887", cadetblue: "5f9ea0", chartreuse: "7fff00",
  chocolate: "d2691e", coral: "ff7f50", cornflowerblue: "6495ed", cornsilk: "fff8dc", crimson: "dc143c",
  cyan: "00ffff", darkblue: "00008b", darkcyan: "008b8b", darkgoldenrod: "b8860b", darkgray: "a9a9a9",
  darkgreen: "006400", darkgrey: "a9a9a9", darkkhaki: "bdb76b", darkmagenta: "8b008b", darkolivegreen: "556b2f",
  darkorange: "ff8c00", darkorchid: "9932cc", darkred: "8b0000", darksalmon: "e9967a", darkseagreen: "8fbc8f",
  darkslateblue: "483d8b", darkslategray: "2f4f4f", darkslategrey: "2f4f4f", darkturquoise: "00ced1",
  darkviolet: "9400d3", deeppink: "ff1493", deepskyblue: "00bfff", dimgray: "696969", dimgrey: "696969",
  dodgerblue: "1e90ff", firebrick: "b22222", floralwhite: "fffaf0", forestgreen: "228b22", fuchsia: "ff00ff",
  gainsboro: "dcdcdc", ghostwhite: "f8f8ff", gold: "ffd700", goldenrod: "daa520", gray: "808080",
  green: "008000", greenyellow: "adff2f", grey: "808080", honeydew: "f0fff0", hotpink: "ff69b4",
  indianred: "cd5c5c", indigo: "4b0082", ivory: "fffff0", khaki: "f0e68c", lavender: "e6e6fa",
  lavenderblush: "fff0f5", lawngreen: "7cfc00", lemonchiffon: "fffacd", lightblue: "add8e6", lightcoral: "f08080",
  lightcyan: "e0ffff", lightgoldenrodyellow: "fafad2", lightgray: "d3d3d3", lightgreen: "90ee90",
  lightgrey: "d3d3d3", lightpink: "ffb6c1", lightsalmon: "ffa07a", lightseagreen: "20b2aa",
  lightskyblue: "87cefa", lightslategray: "778899", lightslategrey: "778899", lightsteelblue: "b0c4de",
  lightyellow: "ffffe0", lime: "00ff00", limegreen: "32cd32", linen: "faf0e6", magenta: "ff00ff",
  maroon: "800000", mediumaquamarine: "66cdaa", mediumblue: "0000cd", mediumorchid: "ba55d3",
  mediumpurple: "9370db", mediumseagreen: "3cb371", mediumslateblue: "7b68ee", mediumspringgreen: "00fa9a",
  mediumturquoise: "48d1cc", mediumvioletred: "c71585", midnightblue: "191970", mintcream: "f5fffa",
  mistyrose: "ffe4e1", moccasin: "ffe4b5", navajowhite: "ffdead", navy: "000080", oldlace: "fdf5e6",
  olive: "808000", olivedrab: "6b8e23", orange: "ffa500", orangered: "ff4500", orchid: "da70d6",
  palegoldenrod: "eee8aa", palegreen: "98fb98", paleturquoise: "afeeee", palevioletred: "db7093",
  papayawhip: "ffefd5", peachpuff: "ffdab9", peru: "cd853f", pink: "ffc0cb", plum: "dda0dd",
  powderblue: "b0e0e6", purple: "800080", rebeccapurple: "663399", red: "ff0000", rosybrown: "bc8f8f",
  royalblue: "4169e1", saddlebrown: "8b4513", salmon: "fa8072", sandybrown: "f4a460", seagreen: "2e8b57",
  seashell: "fff5ee", sienna: "a0522d", silver: "c0c0c0", skyblue: "87ceeb", slateblue: "6a5acd",
  slategray: "708090", slategrey: "708090", snow: "fffafa", springgreen: "00ff7f", steelblue: "4682b4",
  tan: "d2b48c", teal: "008080", thistle: "d8bfd8", tomato: "ff6347", turquoise: "40e0d0", violet: "ee82ee",
  wheat: "f5deb3", white: "ffffff", whitesmoke: "f5f5f5", yellow: "ffff00", yellowgreen: "9acd32",
};

const HEX_COLOR = /^#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const COLOR_FUNCTION =
  /^(rgb|rgba|hsl|hsla)\(\s*([0-9.]+%?)(?:\s*,\s*|\s+)([0-9.]+%?)(?:\s*,\s*|\s+)([0-9.]+%?)(?:\s*[,/]\s*([0-9.]+%?))?\s*\)$/;
const CSS_NUMBER = /^([0-9]+(?:\.[0-9]+)?|\.[0-9]+)%?$/;
/** Longer than any real colour; also keeps the patterns above fast. */
const MAX_COLOR_LENGTH = 64;

/** A number or percentage of a colour function, as a fraction of `full`, held to 0..1. */
function fraction(value: string, full: number): number {
  const percent = value.endsWith("%");
  const n = Number(percent ? value.slice(0, -1) : value);
  return Math.min(1, n / (percent ? 100 : full));
}

function hslToRgb(hue: number, saturation: number, lightness: number): Rgb {
  const spread = saturation * Math.min(lightness, 1 - lightness);
  const channel = (n: number): number => {
    const k = (n + (hue % 360) / 30) % 12;
    return Math.round(255 * (lightness - spread * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [channel(0), channel(8), channel(4)];
}

/**
 * Read a CSS colour (hex, name, rgb / hsl) as it looks on white paper. `undefined` for anything that is
 * not a colour a printer can show: an unknown word, a keyword such as `inherit`, a fully transparent colour.
 */
export function parseColor(value: string | undefined): Rgb | undefined {
  if (typeof value !== "string") return undefined;
  const v = value.trim();
  if (v === "" || v.length > MAX_COLOR_LENGTH) return undefined;
  let rgb: Rgb;
  let alpha = 1;
  const hex = HEX_COLOR.exec(v);
  if (hex) {
    let h = hex[1] as string;
    if (h.length <= 4) h = h.replace(/./g, "$&$&");
    rgb = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    if (h.length === 8) alpha = parseInt(h.slice(6, 8), 16) / 255;
  } else if (/^[a-zA-Z]+$/.test(v)) {
    const named = own(NAMED_COLORS, v.toLowerCase());
    if (!named) return undefined;
    rgb = [parseInt(named.slice(0, 2), 16), parseInt(named.slice(2, 4), 16), parseInt(named.slice(4, 6), 16)];
  } else {
    const m = COLOR_FUNCTION.exec(v);
    if (!m) return undefined;
    const [a, b, c] = [m[2] as string, m[3] as string, m[4] as string];
    const d = m[5];
    for (const part of d === undefined ? [a, b, c] : [a, b, c, d]) if (!CSS_NUMBER.test(part)) return undefined;
    if ((m[1] as string).startsWith("rgb")) {
      rgb = [Math.round(255 * fraction(a, 255)), Math.round(255 * fraction(b, 255)), Math.round(255 * fraction(c, 255))];
    } else {
      if (a.endsWith("%") || !b.endsWith("%") || !c.endsWith("%")) return undefined;
      rgb = hslToRgb(Number(a), fraction(b, 100), fraction(c, 100));
    }
    if (d !== undefined) alpha = fraction(d, 1);
  }
  if (alpha === 0) return undefined;
  const onWhite = (c: number): number => (alpha === 1 ? c : Math.round(255 - (255 - c) * alpha));
  return [onWhite(rgb[0]), onWhite(rgb[1]), onWhite(rgb[2])];
}

/** WCAG contrast against white: 1 (white) to 21 (black). */
export function contrastOnWhite(rgb: Rgb): number {
  const linear = (c: number): number => {
    const x = c / 255;
    return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  };
  const luminance = 0.2126 * linear(rgb[0]) + 0.7152 * linear(rgb[1]) + 0.0722 * linear(rgb[2]);
  return 1.05 / (luminance + 0.05);
}

/** The same hue, darkened in 1% steps only as far as `minContrast` against white needs. */
export function darkenToContrast(rgb: Rgb, minContrast: number): Rgb {
  for (let percent = 100; percent > 0; percent--) {
    const scale = (c: number): number => Math.floor((c * percent) / 100);
    const next: Rgb = [scale(rgb[0]), scale(rgb[1]), scale(rgb[2])];
    if (contrastOnWhite(next) >= minContrast) return next;
  }
  return [0, 0, 0];
}

/** `percent` of the colour mixed into white. */
export function tintOnWhite(rgb: Rgb, percent: number): Rgb {
  const mix = (c: number): number => Math.floor((255 * (100 - percent) + c * percent + 50) / 100);
  return [mix(rgb[0]), mix(rgb[1]), mix(rgb[2])];
}

export function toHex(rgb: Rgb): string {
  return `#${rgb.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

/**
 * A light fill as a see-through colour that looks the same on white paper, so a watermark behind it
 * still shows. White itself becomes "transparent".
 */
export function seeThrough(rgb: Rgb): string {
  const depth = 255 - Math.min(rgb[0], rgb[1], rgb[2]);
  if (depth === 0) return "transparent";
  const unmix = (c: number): number => 255 - Math.floor(((255 - c) * 510 + depth) / (2 * depth));
  return `${toHex([unmix(rgb[0]), unmix(rgb[1]), unmix(rgb[2])])}${depth.toString(16).padStart(2, "0")}`;
}

/** Below this against white, text in the colour and white text on it can no longer be read. */
const TOO_PALE = 3;
const READABLE = 4.5;

/**
 * The colour a report prints: as given, or a darker shade of it when it is too pale to read, or
 * `fallback` when it is not a colour at all.
 */
export function printableColor(value: string, fallback: string): string {
  const rgb = parseColor(value);
  if (!rgb) return fallback;
  return contrastOnWhite(rgb) < TOO_PALE ? toHex(darkenToContrast(rgb, READABLE)) : value.trim();
}
