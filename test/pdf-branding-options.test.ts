// Every Branding field and print option reaches the paper; values named like Object properties are plain values.
import { describe, expect, it } from "vitest";
import * as pdf from "../src/pdf/index.js";
import { contrastOnWhite, darkenToContrast, parseColor, printableColor, seeThrough, tintOnWhite, toHex, type Rgb } from "../src/pdf/colors.js";
import { printOptionsCss, mergeMargin } from "../src/pdf/render.js";
import {
  brihadFooterTemplate,
  brihadHeaderTemplate,
  brihadPalette,
  renderNorthChart,
  BRIHAD_PDF_MARGIN,
} from "../src/pdf/templates/kundliBrihadSections.js";
import { linkTargetPages } from "../src/pdf/outline.js";
import { planetGlyph } from "../src/pdf/templates/planetGlyphs.js";
import { localizeLord, localizeWeekday, southPlanetToEn } from "../src/pdf/locales.js";

const API_DEFAULTS = {
  CompanyName: "", LogoURL: "", PrimaryColor: "#1a1a1a", SecondaryColor: "#666666",
  FooterText: "Generated using LifeAstroAPI", WatermarkText: "",
};
const LANGS = ["en", "hi", "mr", "te", "ta", "kn", "ml", "gu", "bn", "pa"];
const RENDERERS = {
  KundliLite: pdf.renderKundliLiteHtml, KundliDetailed: pdf.renderKundliDetailedHtml,
  KundliBrihad: pdf.renderKundliBrihadHtml, MatchMaking: pdf.renderMatchMakingHtml,
  DashaAnalysis: pdf.renderDashaAnalysisHtml, Numerology: pdf.renderNumerologyHtml,
  SadeSati: pdf.renderSadeSatiHtml, Varshaphal: pdf.renderVarshaphalHtml,
  MangalDosha: pdf.renderMangalDoshaHtml, Horoscope: pdf.renderHoroscopeHtml,
};
const render = (name: keyof typeof RENDERERS, data: object, branding?: pdf.Branding): string =>
  (RENDERERS[name] as (d: never, b?: pdf.Branding) => string)(data as never, branding);
const brihad = (data: object, branding?: pdf.Branding): string => render("KundliBrihad", data, branding);

/** The CSS contrast of two colours. */
function contrast(a: Rgb, b: Rgb): number {
  const [x, y] = [contrastOnWhite(a), contrastOnWhite(b)];
  return Math.max(x, y) / Math.min(x, y);
}

/** A browser that records what htmlToPdf gave it. */
function recorder() {
  const html: string[] = [];
  const options: Record<string, any>[] = [];
  const browser = {
    newPage: async () => ({
      setContent: async (h: string) => void html.push(h),
      pdf: async (o: Record<string, any>) => {
        options.push(o);
        return new Uint8Array([0x25, 0x50, 0x44, 0x46]);
      },
      evaluate: async () => [],
      close: async () => {},
    }),
    close: async () => {},
  };
  return { html, options, browser };
}

describe("watermark", () => {
  it("prints behind the content in Brihad", () => {
    const html = brihad({}, { watermarkText: "SAMPLE" });
    expect(html).toContain('content: "SAMPLE"');
    expect(html).not.toMatch(/body::before\s*\{[^}]*display:\s*none/);
    expect(html).toMatch(/body::before \{ z-index: -1; \}/);
  });
  it("lets the watermark show through Brihad rows and cards, and only then", () => {
    expect(brihad({}, { watermarkText: "SAMPLE" })).toContain("tr:nth-child(even) td, .graha-card { background: transparent;");
    expect(brihad({})).not.toContain("tr:nth-child(even) td, .graha-card");
  });
  it("keeps the colour of a see-through fill on white paper", () => {
    for (const hex of ["#fcf3e3", "#fffaf0", "#fafafa", "#f0fdf4", "#fef2f2", "#fefce8", "#f5f3ff", "#fff7e8"]) {
      const shown = parseColor(seeThrough(parseColor(hex)!))!;
      parseColor(hex)!.forEach((c, i) => expect(Math.abs(c - shown[i]!)).toBeLessThanOrEqual(1));
    }
    expect(seeThrough([255, 255, 255])).toBe("transparent");
  });
  it("shrinks for a long word or line", () => {
    const size = (watermarkText: string) =>
      Number(/body::before \{[^}]*font-size: (\d+)pt/.exec(render("KundliLite", {}, { watermarkText }))![1]);
    expect(size("SAMPLE")).toBe(80);
    expect(size("CONFIDENTIAL")).toBe(51);
    expect(size("DRAFT FOR REVIEW ONLY")).toBe(61);
    expect(size("x".repeat(500))).toBe(10);
  });
  it("is in every renderer and language", () => {
    for (const name of Object.keys(RENDERERS) as (keyof typeof RENDERERS)[]) {
      for (const lang of LANGS) {
        expect(render(name, { Locale: lang, language: lang }, { watermarkText: "SAMPLE" })).toContain('content: "SAMPLE"');
      }
    }
  });
});

describe("Brihad brand palette", () => {
  it("stays saffron for the API's default colours", () => {
    for (const branding of [
      undefined,
      API_DEFAULTS,
      { ...API_DEFAULTS, PrimaryColor: "#1A1A1A", SecondaryColor: " #666666 " },
    ]) {
      expect(brihadPalette(branding)).toBeUndefined();
    }
    expect(brihadPalette(API_DEFAULTS, pdf.resolveBranding(API_DEFAULTS))).toBeUndefined();
    expect(brihad({ Branding: API_DEFAULTS })).toBe(brihad({}));
    expect(brihadHeaderTemplate(API_DEFAULTS)).toContain("#9e2b25");
    expect(brihadFooterTemplate(API_DEFAULTS)).toContain("#c25e10");
  });
  it("follows the caller's colours in pages, contents, header and footer", () => {
    const branding = { primaryColor: "#0b5cad", secondaryColor: "#0b6b36" };
    const html = brihad({ Branding: API_DEFAULTS }, branding);
    expect(html).toContain("--as-teal:#0b5cad");
    expect(html).toContain("--as-amber:#0b6b36");
    expect(html).toContain(".toc-row .toc-page { color: #0b5cad !important; }");
    for (const template of [brihadHeaderTemplate, brihadFooterTemplate]) {
      const out = template(API_DEFAULTS, branding);
      expect(out).toContain("color:#0b5cad");
      expect(out).toContain("color:#0b6b36");
      expect(out).not.toMatch(/#9e2b25|#c25e10/);
    }
  });
  it("follows the report's colours", () => {
    expect(brihad({ Branding: { ...API_DEFAULTS, PrimaryColor: "#0b5cad" } })).toContain("--as-teal:#0b5cad");
  });
  it("takes black when the caller asks for it", () => {
    expect(brihadPalette(API_DEFAULTS, { primaryColor: "#1a1a1a" })?.primary).toEqual([26, 26, 26]);
  });
  it("uses the primary for the gold details, and keeps saffron headings with only a secondary", () => {
    expect(brihadPalette(undefined, { primaryColor: "#0b5cad" })!.accent).toEqual([11, 92, 173]);
    const only = brihad({}, { secondaryColor: "#0b6b36" });
    expect(only).toContain("--as-amber:#0b6b36");
    expect(only).not.toContain("--as-teal:#0b6b36");
  });
  it("stays readable for any brand colour", () => {
    const white: Rgb = [255, 255, 255];
    const fills = ["#fafafa", "#f0fdf4", "#fef2f2", "#fefce8"].map((h) => parseColor(h)!);
    const worst = { text: 21, banner: 21 };
    for (let r = 0; r < 256; r += 15) {
      for (let g = 0; g < 256; g += 15) {
        for (let b = 0; b < 256; b += 15) {
          const hex = toHex([r, g, b]);
          const { primary, accent, muted } = brihadPalette(undefined, { primaryColor: hex, secondaryColor: hex })!;
          for (const ink of [primary!, accent, muted]) {
            worst.banner = Math.min(worst.banner, contrast(ink, white));
            for (const bg of [...fills, tintOnWhite(primary!, 5), tintOnWhite(primary!, 3)]) {
              worst.text = Math.min(worst.text, contrast(ink, bg));
            }
          }
        }
      }
    }
    expect(worst.banner).toBeGreaterThanOrEqual(5.2);
    expect(worst.text).toBeGreaterThanOrEqual(4.5);
  });
});

describe("colours", () => {
  it("reads every accepted CSS form", () => {
    const same: [string, Rgb][] = [
      ["#0B5CAD", [11, 92, 173]], ["#05a", [0, 85, 170]], ["#05af", [0, 85, 170]], ["#0b5cadff", [11, 92, 173]],
      ["RebeccaPurple", [102, 51, 153]], ["rgb(11, 92, 173)", [11, 92, 173]], ["rgb(11 92 173)", [11, 92, 173]],
      ["rgba(0,0,0,0.5)", [128, 128, 128]], ["hsl(210, 100%, 50%)", [0, 128, 255]], ["rgb(100%, 0%, 0%)", [255, 0, 0]],
    ];
    for (const [value, rgb] of same) expect(parseColor(value)).toEqual(rgb);
  });
  it("refuses what cannot be printed", () => {
    for (const value of ["", "  ", "constructor", "toString", "inherit", "transparent", "#0000", "rgb(1,2)", "#12345", "rgb(1.2.3, 4, 5)", "hsl(1,2,3)"]) {
      expect(parseColor(value), value).toBeUndefined();
    }
  });
  it("prints readable colours as given and darkens only pale ones", () => {
    expect(printableColor("rebeccapurple", "#1a1a1a")).toBe("rebeccapurple");
    expect(printableColor("notacolour", "#1a1a1a")).toBe("#1a1a1a");
    expect(contrastOnWhite(parseColor(printableColor("#ffe14d", "#1a1a1a"))!)).toBeGreaterThanOrEqual(4.5);
    expect(render("KundliLite", {}, { primaryColor: "#ffe14d" })).not.toContain("--brand-primary: #ffe14d");
    expect(darkenToContrast([255, 255, 255], 22)).toEqual([0, 0, 0]);
  });
});

describe("values named like Object properties", () => {
  const NAMES = ["constructor", "toString", "__proto__", "valueOf", "hasOwnProperty", "isPrototypeOf"];
  it("are unknown words in every lookup", () => {
    for (const v of NAMES) {
      expect(planetGlyph(v)).toBe("");
      expect(southPlanetToEn(v)).toBe("");
      expect(localizeLord("te", v)).toBe(v);
      expect(localizeLord(v, "Sun")).toBe("Sun");
      expect(localizeWeekday(v, "Sunday")).toBe("Sunday");
      expect(renderNorthChart(v, [], "", "en", "#000")).toBe("");
      expect(renderNorthChart("Aries", [{ name: v, house: 1 }, { name: "Sun", house: v as never }], "", "en", "#000")).not.toMatch(/native code|<tspan fill/);
    }
  });
  it("neither throw nor print code in any renderer", () => {
    const cases: [keyof typeof RENDERERS, (v: string) => object][] = [
      ["MangalDosha", (v) => ({ Status: v, HasDosha: true, HousesOccupied: [7] })],
      ["MatchMaking", (v) => ({ Ashtakoota: { Verdict: v } })],
      ["SadeSati", (v) => ({ CurrentStatus: { status: v } })],
      ["Numerology", (v) => ({ driver: v, driver_factors: { planet: v, day: v } })],
      ["KundliDetailed", (v) => ({ Houses: [{ HouseNum: v }] })],
      ["KundliBrihad", (v) => ({
        Planets: [{ name_en: v, house_num: 1 }], Houses: [{ HouseNum: v }], Remedies: [{ Category: v }],
        maitri: { order: [v], naisargik: [{ planet: "Sun", relations: {} }] },
      })],
    ];
    for (const [name, data] of cases) {
      for (const Locale of LANGS) {
        for (const v of NAMES) {
          expect(render(name, { Locale, ...data(v) }), `${name} ${Locale} ${v}`).not.toMatch(/native code|\[object/);
        }
      }
    }
  });
});

describe("Mangal without a dosha", () => {
  it("has no dash-only house row in any language", () => {
    for (const Locale of LANGS) {
      for (const HousesOccupied of [null, []]) {
        const html = render("MangalDosha", { Locale, HasDosha: false, Status: "none", HousesOccupied });
        expect(html, Locale).not.toContain("<dd>—</dd>");
        expect(html.match(/<dt>/g), Locale).toHaveLength(3);
      }
      expect(render("MangalDosha", { Locale, HasDosha: true, HousesOccupied: [-4] }).match(/<dt>/g)).toHaveLength(4);
    }
  });
});

describe("blank caller branding", () => {
  const blank = { companyName: " ", logoUrl: "\t", primaryColor: "  ", secondaryColor: "\n", footerText: " ", watermarkText: " " };
  const Branding = {
    CompanyName: "Json Co", LogoURL: "https://j/l.png", PrimaryColor: "#0b5cad",
    SecondaryColor: "#0b6b36", FooterText: "Json footer", WatermarkText: "JSON",
  };
  it("is unset in every renderer", () => {
    for (const name of Object.keys(RENDERERS) as (keyof typeof RENDERERS)[]) {
      expect(render(name, { Branding }, blank), name).toBe(render(name, { Branding }));
      expect(render(name, {}, blank), name).toBe(render(name, {}));
    }
  });
  it("is unset in the Brihad running header and footer", async () => {
    const run = async (branding?: pdf.Branding) => {
      const r = recorder();
      await pdf.kundliBrihadPdf({ Branding }, { browser: r.browser, branding });
      return [r.options[0]!.headerTemplate, r.options[0]!.footerTemplate];
    };
    const [header, footer] = await run(blank);
    expect(header).toContain("Json Co");
    expect(footer).toContain("Json footer");
    expect([header, footer]).toEqual(await run());
  });
});

describe("branding text", () => {
  it("prints as the caller wrote it", () => {
    const branding = { companyName: "Acme — Astro", footerText: "© Acme — <private>" };
    expect(render("KundliLite", {}, branding)).toContain('<div class="company">Acme — Astro</div>');
    expect(brihadHeaderTemplate(undefined, branding)).toContain("Acme — Astro");
    expect(brihadFooterTemplate(undefined, branding)).toContain("© Acme — &lt;private&gt;");
  });
  it("gives a protocol-relative logo a scheme, which about:blank lacks", () => {
    expect(pdf.resolveBranding(undefined, { logoUrl: "//cdn.example/l.png" }).logoUrl).toBe("https://cdn.example/l.png");
  });
});

describe("print options", () => {
  it("add nothing by default", async () => {
    expect(printOptionsCss({})).toBe("");
    const r = recorder();
    await pdf.htmlToPdf("<p>x</p>", { browser: r.browser });
    expect(r.html).toEqual(["<p>x</p>"]);
    expect(r.options[0]).not.toHaveProperty("timeout");
  });
  it("make each margin win over @page", () => {
    const css = printOptionsCss({ margin: { top: "40mm", left: "0" } });
    expect(css).toContain("margin-top: 40mm !important;");
    expect(css).toContain("margin-left: 0px !important;");
    expect(css).not.toMatch(/margin-(bottom|right)/);
    expect(printOptionsCss({ margin: { top: "12" } })).toContain("margin-top: 12px");
    expect(printOptionsCss({ margin: { top: "1mm}body{display:none", bottom: " " } })).toBe("");
  });
  it("make format and landscape set the paper, unless the CSS size is asked for", () => {
    expect(printOptionsCss({ format: "Letter" })).toContain("size: 8.5in 11in !important;");
    expect(printOptionsCss({ landscape: true })).toContain("size: 297mm 210mm !important;");
    expect(printOptionsCss({ format: "A5", landscape: true })).toContain("size: 210mm 148mm !important;");
    expect(printOptionsCss({ format: "A5", preferCSSPageSize: true })).toBe("");
    expect(printOptionsCss({ format: "A5", preferCSSPageSize: false })).toBe("");
    expect(printOptionsCss({ format: "constructor" as never })).toBe("");
    expect(printOptionsCss({ format: "A4", landscape: false })).toBe(""); // the default never overrides a CSS size
  });
  it("make printBackground false and a caller's footer work", () => {
    expect(printOptionsCss({ printBackground: false })).toContain("print-color-adjust: economy !important");
    expect(printOptionsCss({ displayHeaderFooter: true, footerTemplate: "<b>x</b>" })).toContain("content: none !important");
    expect(printOptionsCss({ footerTemplate: "<b>x</b>" })).toBe("");
  });
  it("give printing the timeout too", async () => {
    const r = recorder();
    await pdf.kundliLitePdf({}, { browser: r.browser, timeoutMs: 120_000 });
    expect(r.options[0]!.timeout).toBe(120_000);
  });
  it("reach Brihad side by side", async () => {
    const r = recorder();
    await pdf.kundliBrihadPdf({}, {
      browser: r.browser, margin: { top: "40mm", bottom: " " }, format: "A5",
      headerTemplate: "<p>my header</p>", footerTemplate: "<p>my footer</p>",
    });
    expect(r.options[0]).toMatchObject({
      margin: { ...BRIHAD_PDF_MARGIN, top: "40mm" }, headerTemplate: "<p>my header</p>", footerTemplate: "<p>my footer</p>",
    });
    expect(r.html[0]).toContain("size: 148mm 210mm !important;");
    const off = recorder();
    await pdf.kundliBrihadPdf({}, { browser: off.browser, displayHeaderFooter: false });
    expect(off.options[0]).not.toHaveProperty("headerTemplate");
  });
  it("keep the Brihad defaults", () => {
    expect(mergeMargin(BRIHAD_PDF_MARGIN, undefined)).toEqual(BRIHAD_PDF_MARGIN);
  });
});

describe("Brihad pages", () => {
  it("joins a section of a few lines with the next, and only such a section", () => {
    const html = (rows: number) => brihad({
      rajyoga_power: { percent: 50, swarnim_kaal: Array.from({ length: rows }, () => ({ lord: "Moon" })) },
    });
    expect(html(1)).toContain('<section class="section short-section">');
    expect(html(3)).not.toContain('<section class="section short-section">');
    expect(brihad({})).toContain(".short-section + .section { page-break-before: auto;");
  });
  it("keeps the body text size", () => {
    expect(brihad({})).toContain("body { color: var(--as-ink); font-size: 11.5pt; line-height: 1.8; }");
  });
});

describe("Brihad gem note", () => {
  it("sends nobody to an astrologer, in every language", () => {
    for (const Locale of LANGS) {
      const note = /<p class="gems-note">(.*?)<\/p>/.exec(brihad({ Locale, gems: { stones: [{ stone: "x" }] } }))![1];
      expect(note, Locale).toBeTruthy();
      expect(note, Locale).not.toMatch(/astrologer|consult|ज्योतिष/i);
    }
  });
});

describe("Brihad contents", () => {
  it("read each section's page from the links of the first print, with no other package", async () => {
    const obj = (n: number, body: string) => n + " 0 obj\n" + body + "\nendobj\n";
    const link = (n: number, t: number) => obj(n, "<< /Subtype /Link /A << /S /URI /URI (https://toc.lifeastroapi.invalid/T" + t + ") >> >>");
    const source =
      "%PDF-1.4\n" + obj(1, "<< /Type /Catalog /Pages 2 0 R >>") + obj(2, "<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>") +
      obj(3, "<< /Type /Page /Parent 2 0 R >>") + obj(4, "<< /Type /Page /Parent 2 0 R /Annots [5 0 R 6 0 R] >>") +
      link(5, 0) + link(6, 1) + "trailer\n<< /Root 1 0 R >>\nstartxref\n9\n%%EOF\n";
    const bytes = Uint8Array.from(source, (c) => c.charCodeAt(0));
    expect([...linkTargetPages(bytes)]).toEqual([
      ["https://toc.lifeastroapi.invalid/T0", 2], ["https://toc.lifeastroapi.invalid/T1", 2],
    ]);

    const html: string[] = [];
    const browser = {
      newPage: async () => ({
        setContent: async (h: string) => void html.push(h),
        pdf: async () => bytes,
        evaluate: async () => { throw new Error("the estimate must not be needed"); },
        close: async () => {},
      }),
      close: async () => {},
    };
    const out = await pdf.kundliBrihadPdf({ Subject: { Name: "A" } }, { browser });
    expect(html).toHaveLength(2);
    expect(html[0]).toContain('href="https://toc.lifeastroapi.invalid/T1"');
    expect(html[1]).not.toMatch(/toc\.lifeastroapi\.invalid|⟦T/);
    expect(out.length).toBeGreaterThan(bytes.length);
  });
});

describe("print scale", () => {
  it("keeps the ten-column friendship tables inside the paper, so Chrome does not shrink the report", () => {
    const order = ["Sun", "Moon"];
    const row = [{ planet: "Sun", relations: { Moon: "Neutral" } }];
    const html = brihad({ maitri: { order, tatkalik: row } });
    // A part banner may come first when the section opens its part.
    expect(html).toMatch(/<section class="section maitri-section">\n(?:<div class="part-banner">.*<\/div>\n)?<h2>[^<]*Maitri/);
    expect(html).toContain(".section.maitri-section table tbody td { padding-left: 1.2mm; padding-right: 1.2mm; }");
  });
});

describe("English labels for API codes", () => {
  it("prints words, not codes", () => {
    const html = brihad({
      maitri: { order: ["Sun", "Moon"], tatkalik: [{ planet: "Sun", relations: { Sun: "TempFriend", Moon: "TempEnemy" } }] },
      Remedies: [{ Title: "A", Category: "graha_shanti", Description: "D" }, { Title: "B", Category: "charity", Description: "D" }],
    });
    for (const words of ["Temporary friend", "Temporary enemy", "Graha shanti", "Charity"]) expect(html).toContain(`>${words}<`);
    expect(html).not.toMatch(/TempFriend|TempEnemy|graha_shanti/);
  });
});

describe("last print fixes", () => {
  it("leaves nothing painted over the watermark when backgrounds are off", () => {
    expect(printOptionsCss({ printBackground: false })).toContain(
      "body *, body *::before, body *::after { background: transparent !important; box-shadow: none !important; }",
    );
    expect(printOptionsCss({})).toBe("");
  });

  it("prints a lone value where a list was expected, and nothing for an object", () => {
    const html = brihad({ kp: { cusps: [{ house: 1 }], planet_significators: [{ key: "Sun", values: "1, 5" }, { key: "Moon", values: {} }] } });
    expect(html).toContain("<td>1, 5</td>");
    expect(html).not.toContain("[object Object]");
  });
});

describe("a malformed list", () => {
  it.each([
    { gems: { stones: "x" } },
    { narrative_chapters: "x" },
    { chalit: { houses: [{ house: 1 }], planets: "x" } },
    { kp: { cusps: [{ house: 1 }], planet_significators: "x" } },
  ])("loses its block, not the report: %j", (data) => {
    expect(() => brihad(data)).not.toThrow();
  });
});

describe("a null inside a list", () => {
  it.each([
    ["KundliBrihad", { Planets: [null] }],
    ["KundliBrihad", { Planets: ["x", null] }],
    ["KundliBrihad", { Planets: [7, null] }],
    ["KundliBrihad", { narrative_chapters: [{ key: "outlook" }, null] }],
    ["KundliDetailed", { Planets: [{}, null] }],
    ["DashaAnalysis", { AllMahadashas: [null] }],
    ["Horoscope", { slow_movers: [null] }],
  ] as const)("is skipped in %s: %j", (name, data) => {
    expect(() => render(name, data)).not.toThrow();
  });

  it("does not edit the caller's report", () => {
    const data = { Planets: [null, { name: "Sun" }] };
    render("KundliBrihad", data);
    expect(data.Planets).toEqual([null, { name: "Sun" }]);
  });
});
