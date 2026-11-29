/**
 * North-Indian (diamond) chart SVG generator.
 *
 * The North-Indian kundli is a fixed diamond: an outer square crossed by both
 * diagonals, with a rotated inner square joining the four edge-midpoints. This
 * makes 12 fixed house cells. House 1 (lagna) is the top-centre cell; houses
 * run anticlockwise. The SIGN NUMBER printed in each cell is fixed by the
 * lagna (house-1 sign), then +1 per house. Planets are drawn in their house.
 *
 * Pure string output — no DOM, no deps. Used by the Brihad template.
 */

import { esc } from "../shared.js";
import { INDIC_FONT_STACK_ATTR, own } from "../locales.js";

/** One planet to place: short label + house (1..12) + optional flags. */
export interface ChartPlanet {
  label: string; // e.g. "Su", "सू", "Ra"
  house: number; // 1..12
  retro?: boolean;
  combust?: boolean;
  vargottama?: boolean;
  /** Dignity code from the API: exalted / debilitated / own_sign / ... */
  dignity?: string;
  color?: string; // optional per-planet color
}

/**
 * Chart symbols after a planet label: * retrograde, ^ combust,
 * □ vargottama, ↑ exalted, ↓ debilitated.
 */
export function chartSymbols(p: ChartPlanet): string {
  let s = "";
  if (p.retro) s += "*";
  if (p.combust) s += "^";
  if (p.vargottama) s += "□";
  if (p.dignity === "exalted") s += "↑";
  else if (p.dignity === "debilitated") s += "↓";
  return s;
}

export interface NorthChartOptions {
  /** 0-based sign index of house 1 (the lagna sign). Aries=0. */
  lagnaSignIndex: number;
  planets: ChartPlanet[];
  /** Chart title shown above (e.g. "Lagna Kundali"). */
  title?: string;
  /** px size of the square. Default 200. */
  size?: number;
  /** Accent color for the diamond strokes + sign numbers. */
  accent?: string;
}

/**
 * House cell CENTRES for a 100×100 viewBox — the canonical North-Indian
 * diamond layout. House 1 = top-centre inner diamond; houses run
 * anticlockwise. The 4 inner diamonds are houses 1/4/7/10; the 8 corner
 * triangles are 2,3 / 5,6 / 8,9 / 11,12. The SAME centre is used for the
 * sign-number and the planets of a house (number printed just above the
 * planets) so they always land in the correct, single cell.
 */
const HOUSE_XY: Record<number, [number, number]> = {
  1: [50, 25],   // top inner diamond
  2: [25, 8],    // top-left, upper triangle
  3: [9, 25],    // top-left, lower triangle
  4: [25, 50],   // left inner diamond
  5: [9, 75],    // bottom-left, upper triangle
  6: [25, 92],   // bottom-left, lower triangle
  7: [50, 75],   // bottom inner diamond
  8: [75, 92],   // bottom-right, lower triangle
  9: [91, 75],   // bottom-right, upper triangle
  10: [75, 50],  // right inner diamond
  11: [91, 25],  // top-right, lower triangle
  12: [75, 8],   // top-right, upper triangle
};

interface CellLayout {
  /** The most planets this layout is used for. */
  upTo: number;
  /** Font size in chart units (the chart is 100 wide). */
  size: number;
  /** Rows in fill order: offset toward the middle of the chart, offset down, capacity. */
  rows: [number, number, number][];
}

// Offsets are from HOUSE_XY. The sign number keeps its place and the rows go around it. Checked in Chrome for
// every house, 1 to 9 planets, in every script's labels.
const CELL_LAYOUTS: Record<"diamond" | "top" | "bottom" | "side", CellLayout[]> = {
  diamond: [
    { upTo: 3, size: 4.6, rows: [[0, 1.5, 3]] },
    { upTo: 9, size: 3.6, rows: [[0, 1, 5], [0, 6, 4]] },
  ],
  top: [
    { upTo: 2, size: 4, rows: [[0.5, 8.5, 2]] },
    { upTo: 6, size: 3.5, rows: [[0.5, 8, 2], [0.5, -3, 4]] },
    { upTo: 9, size: 2.8, rows: [[0.5, 7.5, 3], [0.5, -3.2, 6]] },
  ],
  bottom: [
    { upTo: 3, size: 4, rows: [[0.5, 1.5, 3]] },
    { upTo: 9, size: 3.1, rows: [[0.5, -1, 4], [0.5, 3.9, 5]] },
  ],
  side: [
    { upTo: 2, size: 4, rows: [[3, 1.5, 2]] },
    { upTo: 5, size: 3.3, rows: [[2.8, 0.8, 3], [0.7, 5.6, 2]] },
    { upTo: 9, size: 2.8, rows: [[3.2, 0.2, 4], [1.2, 4.4, 3], [-1, 8.6, 2]] },
  ],
};

function cellShape(house: number): "diamond" | "top" | "bottom" | "side" {
  if ([1, 4, 7, 10].includes(house)) return "diamond";
  if (house === 2 || house === 12) return "top";
  if (house === 6 || house === 8) return "bottom";
  return "side";
}

/** A coordinate with at most one decimal, so every language prints the same digits. */
function svgNumber(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Render a North-Indian diamond chart as an inline SVG string.
 */
export function northIndianChartSvg(opts: NorthChartOptions): string {
  const size = opts.size ?? 200;
  const accent = opts.accent ?? "#e0701c";
  const signColor = "#5a5a5a";
  const lagna = ((opts.lagnaSignIndex % 12) + 12) % 12;

  // Group planet labels by house.
  const byHouse = new Map<number, ChartPlanet[]>();
  for (const p of opts.planets) {
    if (p.house < 1 || p.house > 12) continue;
    const arr = byHouse.get(p.house) ?? [];
    arr.push(p);
    byHouse.set(p.house, arr);
  }

  // Frame: outer square + two diagonals + inner diamond (edge midpoints).
  const frame = `
    <rect x="1" y="1" width="98" height="98" fill="none" stroke="${accent}" stroke-width="0.8"/>
    <line x1="1" y1="1" x2="99" y2="99" stroke="${accent}" stroke-width="0.5"/>
    <line x1="99" y1="1" x2="1" y2="99" stroke="${accent}" stroke-width="0.5"/>
    <polygon points="50,1 99,50 50,99 1,50" fill="none" stroke="${accent}" stroke-width="0.5"/>`;

  // Sign (rashi) number per house — printed small, just above the cell
  // centre so planets sit below it. For the two top corner-triangle houses
  // (centre very close to the top edge) the number would touch the frame, so
  // there it's nudged DOWN (below the centre) instead of up.
  let signs = "";
  for (let h = 1; h <= 12; h++) {
    const sign = ((lagna + h - 1) % 12) + 1;
    const pos = HOUSE_XY[h]; if (!pos) continue;
    const [cx, cy] = pos;
    // Top-edge corner cells: number just below the top border (small offset),
    // so it clears the frame yet stays above any planets in that cell.
    const ny = cy < 12 ? cy + 2.5 : cy - 6;
    signs += `<text x="${cx}" y="${ny}" font-size="4.4" fill="${signColor}" font-weight="600" text-anchor="middle" dominant-baseline="middle">${sign}</text>`;
  }

  // Planets per house, laid out for the shape of the cell and how many share it.
  let planetsSvg = "";
  for (const [h, arr] of byHouse) {
    const pos = own(HOUSE_XY, h);
    if (!pos) continue;
    const [cx, cy] = pos;
    const inward = cx > 50 ? -1 : 1;
    const layouts = CELL_LAYOUTS[cellShape(h)];
    const layout = layouts.find((l) => arr.length <= l.upTo) ?? layouts[layouts.length - 1]!;
    let next = 0;
    layout.rows.forEach(([dx, dy, capacity], ri) => {
      // More bodies than the layout holds (outer planets) share its last row.
      const end = ri === layout.rows.length - 1 ? arr.length : Math.min(arr.length, next + capacity);
      const row = arr.slice(next, end);
      next = end;
      if (row.length === 0) return;
      const text = row
        .map((p) => {
          const sym = chartSymbols(p);
          const symSvg = sym ? `<tspan font-size="125%">${esc(sym)}</tspan>` : "";
          return `<tspan fill="${p.color ?? "#1a2a6c"}">${esc(p.label)}${symSvg}</tspan>`;
        })
        .join('<tspan> </tspan>');
      planetsSvg += `<text x="${svgNumber(cx + inward * dx)}" y="${svgNumber(cy + dy)}" font-size="${layout.size}" font-weight="bold" text-anchor="middle" dominant-baseline="middle">${text}</text>`;
    });
  }

  const titleHtml = opts.title
    ? `<div style="font-size:10pt;font-weight:700;color:${accent};margin-bottom:1.5mm;">${esc(opts.title)}</div>`
    : "";

  return `<div class="north-chart" style="display:inline-block;text-align:center;margin:2mm 3mm;">
${titleHtml}
<svg viewBox="0 0 100 100" width="${size}" height="${size}" style="font-family:${INDIC_FONT_STACK_ATTR};">
${frame}
${signs}
${planetsSvg}
</svg>
</div>`;
}

/** Short planet labels for chart cells: EN, Devanagari (hi/mr), te, ta, kn, ml, gu, bn, pa. */
export const PLANET_LABELS_EN: Record<string, string> = {
  Sun: "Su", Moon: "Mo", Mars: "Ma", Mercury: "Me", Jupiter: "Ju",
  Venus: "Ve", Saturn: "Sa", Rahu: "Ra", Ketu: "Ke",
  Uranus: "Ur", Neptune: "Ne", Pluto: "Pl",
};
export const PLANET_LABELS_HI: Record<string, string> = {
  Sun: "सू", Moon: "चं", Mars: "मं", Mercury: "बु", Jupiter: "गु",
  Venus: "शु", Saturn: "श", Rahu: "रा", Ketu: "के",
  Uranus: "यू", Neptune: "ने", Pluto: "प्लू",
};
// South-Indian chart abbreviations, cut from the engine's planet names
// (PlanetTE: కుజుడు for Mars; PlanetKN: ಮಂಗಳ; PlanetTA: செவ்வாய், சனி).
export const PLANET_LABELS_TE: Record<string, string> = {
  Sun: "సూ", Moon: "చం", Mars: "కు", Mercury: "బు", Jupiter: "గు",
  Venus: "శు", Saturn: "శ", Rahu: "రా", Ketu: "కే",
  Uranus: "యు", Neptune: "నె", Pluto: "ప్లు",
};
export const PLANET_LABELS_TA: Record<string, string> = {
  Sun: "சூ", Moon: "சந்", Mars: "செ", Mercury: "பு", Jupiter: "கு",
  Venus: "சு", Saturn: "சனி", Rahu: "ரா", Ketu: "கே",
  Uranus: "யு", Neptune: "நெ", Pluto: "ப்ளு",
};
export const PLANET_LABELS_KN: Record<string, string> = {
  Sun: "ಸೂ", Moon: "ಚಂ", Mars: "ಮಂ", Mercury: "ಬು", Jupiter: "ಗು",
  Venus: "ಶು", Saturn: "ಶ", Rahu: "ರಾ", Ketu: "ಕೇ",
  Uranus: "ಯು", Neptune: "ನೆ", Pluto: "ಪ್ಲು",
};
// Malayalam: cut from the engine's names (vedic.PlanetML) like te/ta/kn, so a
// chart cell matches the planet tables: സൂ(ര്യൻ) ച(ന്ദ്രൻ) ചൊ(വ്വ) ബു(ധൻ)
// വ്യാ(ഴം) ശു(ക്രൻ) ശ(നി) രാ(ഹു) കേ(തു). The older Kerala chart letters
// (ര രവി, കു കുജൻ, ഗു ഗുരു, മ മന്ദൻ, സ സർപ്പൻ, ശി ശിഖി) are not used because the
// rest of the report names the planets ചൊവ്വ / വ്യാഴം / ശനി / രാഹു / കേതു.
// All nine labels are distinct (ച vs ചൊ, ശ vs ശു).
export const PLANET_LABELS_ML: Record<string, string> = {
  Sun: "സൂ", Moon: "ച", Mars: "ചൊ", Mercury: "ബു", Jupiter: "വ്യാ",
  Venus: "ശു", Saturn: "ശ", Rahu: "രാ", Ketu: "കേ",
  Uranus: "യു", Neptune: "നെ", Pluto: "പ്ലൂ",
};
// Gujarati: cut from the engine's names (vedic.PlanetGU) like the others:
// સૂ(ર્ય) ચં(દ્ર) મં(ગળ) બુ(ધ) ગુ(રુ) શુ(ક્ર) શ(નિ) રા(હુ) કે(તુ). All nine distinct.
export const PLANET_LABELS_GU: Record<string, string> = {
  Sun: "સૂ", Moon: "ચં", Mars: "મં", Mercury: "બુ", Jupiter: "ગુ",
  Venus: "શુ", Saturn: "શ", Rahu: "રા", Ketu: "કે",
  Uranus: "યુ", Neptune: "ને", Pluto: "પ્લૂ",
};
// Bengali: cut from the engine's names (vedic.PlanetBN) like the others:
// সূ(র্য) চ(ন্দ্র) ম(ঙ্গল) বু(ধ) বৃ(হস্পতি) শু(ক্র) শ(নি) রা(হু) কে(তু). All nine distinct.
export const PLANET_LABELS_BN: Record<string, string> = {
  Sun: "সূ", Moon: "চ", Mars: "ম", Mercury: "বু", Jupiter: "বৃ",
  Venus: "শু", Saturn: "শ", Rahu: "রা", Ketu: "কে",
  Uranus: "ইউ", Neptune: "নে", Pluto: "প্লু",
};
// Punjabi: cut from the engine's names (vedic.PlanetPA) like the others:
// ਸੂ(ਰਜ) ਚੰ(ਦਰਮਾ) ਮੰ(ਗਲ) ਬੁ(ੱਧ) ਬ੍ਰ(ਹਿਸਪਤੀ) ਸ਼ੁ(ੱਕਰ) ਸ਼(ਨੀ) ਰਾ(ਹੂ) ਕੇ(ਤੂ). All nine distinct;
// Jupiter is ਬ੍ਰ, not the Hindi गु, because the Punjabi reports never call it ਗੁਰੂ.
export const PLANET_LABELS_PA: Record<string, string> = {
  Sun: "ਸੂ", Moon: "ਚੰ", Mars: "ਮੰ", Mercury: "ਬੁ", Jupiter: "ਬ੍ਰ",
  Venus: "ਸ਼ੁ", Saturn: "ਸ਼", Rahu: "ਰਾ", Ketu: "ਕੇ",
  Uranus: "ਯੂ", Neptune: "ਨੇ", Pluto: "ਪ੍ਲੂ",
};

/** The chart-cell label table for a locale (English abbreviations by default). */
export function planetLabelsFor(locale: string | undefined): Record<string, string> {
  switch (locale) {
    case "hi":
    case "mr":
      return PLANET_LABELS_HI;
    case "te":
      return PLANET_LABELS_TE;
    case "ta":
      return PLANET_LABELS_TA;
    case "kn":
      return PLANET_LABELS_KN;
    case "ml":
      return PLANET_LABELS_ML;
    case "gu":
      return PLANET_LABELS_GU;
    case "bn":
      return PLANET_LABELS_BN;
    case "pa":
      return PLANET_LABELS_PA;
    default:
      return PLANET_LABELS_EN;
  }
}

/** Per-planet colors. */
export const PLANET_COLORS: Record<string, string> = {
  Sun: "#e05e18", Moon: "#3a7bd5", Mars: "#c0392b", Mercury: "#27928a",
  Jupiter: "#b8860b", Venus: "#c026a0", Saturn: "#2c3e50", Rahu: "#6d4c41", Ketu: "#00897b",
};
