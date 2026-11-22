// Regressions for the PDF defects fixed in 0.14.0.
import { describe, expect, it } from "vitest";
import { addPdfOutline } from "../src/pdf/outline.js";
import { cleanNarrative, coverBrandingHtml, layoutDocument, resolveBranding } from "../src/pdf/shared.js";
import { renderKundliBrihadHtml } from "../src/pdf/templates/kundliBrihad.js";
import { renderMatchMakingHtml } from "../src/pdf/templates/matchMaking.js";
import { renderNumerologyHtml } from "../src/pdf/templates/numerology.js";
import { renderVarshaphalHtml } from "../src/pdf/templates/varshaphal.js";

const MINI_PDF =
  "%PDF-1.4\n%\u0080\u0099\n1 0 obj\n<< /Title (x) >>\nendobj\n" +
  "2 0 obj\n<< /Type /Catalog /Pages 3 0 R >>\nendobj\n" +
  "3 0 obj\n<< /Type /Pages /Kids [4 0 R] /Count 1 >>\nendobj\n" +
  "4 0 obj\n<< /Type /Page /Parent 3 0 R >>\nendobj\n" +
  "trailer\n<< /Size 5 /Root 2 0 R /Info 1 0 R >>\nstartxref\n9\n%%EOF\n";

function outlined(title: string): string {
  const bytes = Uint8Array.from(MINI_PDF, (c) => c.charCodeAt(0));
  return Array.from(addPdfOutline(bytes, [{ title, page: 1, level: 1 }]), (b) => String.fromCharCode(b)).join("");
}

describe("PDF bookmarks", () => {
  it("escapes CR and LF bytes, so Malayalam (U+0Dxx) titles keep their script", () => {
    const title = /\/Title \(þÿ([\s\S]*?)\) \/Parent/.exec(outlined("ലഗ്നം ਕ"))?.[1];
    expect(title).toBeTruthy();
    expect(title).not.toContain("\r");
    expect(title).not.toContain("\n");
    expect(title).toContain("\\r");
    expect(title).toContain("\\n");
  });
  it("keeps /Info in the appended trailer, so the PDF keeps its title", () => {
    expect(outlined("Lagna").split("trailer").pop()).toContain("/Info 1 0 R");
  });
});

describe("escaping", () => {
  const TAG = "<img src=x>";
  it("escapes rajyoga planets", () => {
    expect(renderKundliBrihadHtml({ rajyoga_power: { percent: 5, planets: [TAG] } } as never)).not.toContain(TAG);
  });
  it("leaves a logo URL as written, only HTML-escaped", () => {
    const html = coverBrandingHtml(resolveBranding(undefined, { logoUrl: "https://cdn.example/a,,b->c.png?x=1&y=2" }));
    expect(html).toContain('src="https://cdn.example/a,,b-&gt;c.png?x=1&amp;y=2"');
  });
});

describe("customer HTML", () => {
  it("carries no internal CSS comments", () => {
    expect(renderKundliBrihadHtml({} as never)).not.toContain("/*");
    expect(layoutDocument({ title: "t", branding: resolveBranding(), bodyHtml: "" })).not.toContain("/*");
  });
  it("keeps a watermark that contains comment markers", () => {
    const branding = resolveBranding(undefined, { watermarkText: "A/*B*/C" });
    expect(layoutDocument({ title: "t", branding, bodyHtml: "" })).toContain('content: "A/*B*/C"');
  });
  it("drops Latin letter-spacing in every Indic language", () => {
    const html = layoutDocument({ title: "t", branding: resolveBranding(), bodyHtml: "" });
    const rule = html.split("\n").find((l) => l.includes("letter-spacing: normal"));
    for (const l of ["gu", "bn", "pa"]) expect(rule).toContain(`html:lang(${l})`);
  });
  it("accepts in the footer every colour the headings accept", () => {
    const html = layoutDocument({ title: "t", branding: resolveBranding(undefined, { secondaryColor: "rgb(1 2 3 / 50%)" }), bodyHtml: "" });
    expect(html).toContain("color: rgb(1 2 3 / 50%);");
  });
});

describe("numerology", () => {
  it("prints the name the API sends at the top level", () => {
    expect(renderNumerologyHtml({ name: "Arjun Mehta", driver: 6 } as never)).toContain('<div class="subject">Arjun Mehta</div>');
  });
  it("lays each label above its own value", () => {
    expect(renderNumerologyHtml({ driver: 6 })).toContain("grid-auto-flow: column");
  });
});

describe("varshaphal solar return", () => {
  it("prefers the report's local time", () => {
    const html = renderVarshaphalHtml({ SolarReturnISO: "2027-01-15T16:39:17Z", SolarReturnLocal: "2027-01-15 22:09 IST" } as never);
    expect(html).toContain("2027-01-15 22:09 IST");
    expect(html).not.toContain("16:39:17Z");
  });
  it("prints readable UTC when only the ISO value is there", () => {
    const html = renderVarshaphalHtml({ SolarReturnISO: "2027-01-15T16:39:17Z" } as never);
    expect(html).toContain("2027-01-15 16:39 UTC");
  });
});

describe("match making", () => {
  it("says 36 guna, not 8", () => {
    for (const [Locale, wrong] of [["hi", "8 गुण"], ["mr", "8 गुण"], ["gu", "8 ગુણ"], ["bn", "8 গুণ"], ["pa", "8 ਗੁਣ"]] as const) {
      const html = renderMatchMakingHtml({ Locale, Ashtakoota: { Kootas: [{ name: "Varna", score: 1, max: 1 }], Total: 1, Max: 36 } } as never);
      expect(html).not.toContain(wrong);
    }
  });
});

describe("cleanNarrative", () => {
  it("is linear on long text without a danda", () => {
    const t0 = Date.now();
    cleanNarrative("planet in the house of gains ".repeat(8000), "en");
    expect(Date.now() - t0).toBeLessThan(1500);
  });
});

describe("Brihad layout", () => {
  it("starts Part 1 on a page of its own after the contents", () => {
    expect(renderKundliBrihadHtml({} as never)).toMatch(/\.toc-section \{[^}]*page-break-after: always/);
  });
  it("does not add the shared heading padding to its ~300 pages", () => {
    expect(renderKundliBrihadHtml({} as never)).toContain("h2, h3 { padding-top: 0; }");
  });
});

describe("robust input", () => {
  it("renders English for a locale that names an Object property", () => {
    for (const Locale of ["toString", "constructor", "__proto__"]) {
      const html = renderMatchMakingHtml({ Locale, Ashtakoota: { Kootas: [], Total: 20, Max: 36 } } as never);
      expect(html).toContain('<html lang="en">');
    }
  });
  it("reads a timestamp without a zone as UTC", () => {
    expect(renderVarshaphalHtml({ SolarReturnISO: "2027-01-15T16:39:17" } as never)).toContain("2027-01-15 16:39 UTC");
  });
});

import { renderNorthChart } from "../src/pdf/templates/kundliBrihadSections.js";
import { planetGlyph } from "../src/pdf/templates/planetGlyphs.js";

describe("Marathi planet names", () => {
  const MR = [["मंगळ", "Mars"], ["बृहस्पती", "Jupiter"], ["शनी", "Saturn"], ["राहू", "Rahu"], ["केतू", "Ketu"]] as const;
  it("resolve in divisional charts and glyph cards", () => {
    for (const [name, en] of MR) {
      expect(renderNorthChart("मेष", [{ name, house: 1 }], "", "mr", "#000")).toContain("<tspan fill=");
      expect(planetGlyph(name)).toBe(planetGlyph(en));
    }
  });
  it("read a space-separated timestamp without a zone as UTC", () => {
    expect(renderVarshaphalHtml({ SolarReturnISO: "2027-01-15 16:39" } as never)).toContain("2027-01-15 16:39 UTC");
  });
});
