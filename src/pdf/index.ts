/**
 * `lifeastroapi/pdf` — turn LifeAstroAPI report JSON into branded, print-ready
 * PDFs (or HTML).
 *
 * Two layers:
 *  1. `render*Html(data, branding?)` — pure, zero-dependency functions that
 *     turn the JSON from `client.reports.*` into a self-contained, branded
 *     HTML document. Run anywhere (Node, edge, browser).
 *  2. `htmlToPdf(html, opts?)` + the `*Pdf(...)` convenience wrappers —
 *     produce PDF bytes via the optional `puppeteer` peer dependency.
 *
 * @example
 * ```ts
 * import { LifeAstro } from "lifeastroapi";
 * import { kundliDetailedPdf } from "lifeastroapi/pdf";
 *
 * const client = new LifeAstro({ apiKey: process.env.LIFEASTRO_API_KEY });
 * const report = await client.reports.kundliDetailed({
 *   date: "1990-01-15", time: "10:30", tz: "Asia/Kolkata", lat: 19.07, lon: 72.87,
 * });
 * const pdf = await kundliDetailedPdf(report, {
 *   branding: { companyName: "Acme Astro", logoUrl: "https://…/logo.png", primaryColor: "#6b21a8" },
 * });
 * ```
 */
import { renderKundliLiteHtml } from "./templates/kundliLite.js";
import { renderKundliDetailedHtml } from "./templates/kundliDetailed.js";
import { renderKundliBrihadHtml } from "./templates/kundliBrihad.js";
import { renderMatchMakingHtml } from "./templates/matchMaking.js";
import { renderDashaAnalysisHtml } from "./templates/dashaAnalysis.js";
import { renderNumerologyHtml } from "./templates/numerology.js";
import { renderSadeSatiHtml } from "./templates/sadeSati.js";
import { renderVarshaphalHtml } from "./templates/varshaphal.js";
import { renderHoroscopeHtml } from "./templates/horoscope.js";
import { renderMangalDoshaHtml } from "./templates/mangalDosha.js";
import {
  htmlToPdf,
  measureTocEntries,
  mergeMargin,
  tocPagesFromPdf,
  type HtmlToPdfOptions,
} from "./render.js";
import { addPdfOutline, linkTargetPages, type OutlineItem } from "./outline.js";
import type { Branding, RawBranding } from "./shared.js";
import { own, PART_PREFIX_RE, TOC_HEADING } from "./locales.js";
import {
  brihadHeaderTemplate,
  brihadFooterTemplate,
  buildBrihadToc,
  tagBrihadSectionsForToc,
  BRIHAD_PDF_MARGIN,
} from "./templates/kundliBrihadSections.js";
import { safeLocale } from "./shared.js";

// ── Branding + HTML renderers: the same exports as `lifeastroapi/pdf-html` ──
export * from "./html.js";

// ── PDF rendering (optional puppeteer) ──────────────────────────────────────
export { htmlToPdf } from "./render.js";
export type { HtmlToPdfOptions, PuppeteerBrowserLike, PuppeteerModuleLike } from "./render.js";
export { addPdfOutline, type OutlineItem } from "./outline.js";

/** Options for the one-call `*Pdf` convenience wrappers. */
export type ReportPdfOptions = HtmlToPdfOptions & {
  /** Branding overrides (logo, colors, company name, footer, watermark). */
  branding?: Branding;
};

/** Build a PDF from a single `render*Html` function + report data. */
function toPdf<D>(
  render: (data: D, branding?: Branding) => string,
  data: D,
  opts?: ReportPdfOptions,
): Promise<Uint8Array> {
  return htmlToPdf(render(data, opts?.branding), opts);
}

/** Detailed Kundli → PDF. */
export const kundliDetailedPdf = (data: Parameters<typeof renderKundliDetailedHtml>[0], opts?: ReportPdfOptions) =>
  toPdf(renderKundliDetailedHtml, data, opts);
/** Lite Kundli → PDF. */
export const kundliLitePdf = (data: Parameters<typeof renderKundliLiteHtml>[0], opts?: ReportPdfOptions) =>
  toPdf(renderKundliLiteHtml, data, opts);
/** Brihad (comprehensive) Kundli → PDF. Uses a running header (amber page
 *  tab + company) and footer (dotted url) rendered in the page margin so the
 *  chrome never overlaps body content, and a generated विषय-सूची / table of
 *  contents with accurate, color-coded page numbers (resolved via a 2-pass
 *  render). */
export const kundliBrihadPdf = async (
  data: Parameters<typeof renderKundliBrihadHtml>[0],
  opts?: ReportPdfOptions,
): Promise<Uint8Array> => {
  // Header and footer resolve branding like the pages do: the caller's fields, unless blank, over the report's.
  const report = (data as { Branding?: RawBranding }).Branding;
  const pdfOpts: HtmlToPdfOptions = {
    ...opts,
    displayHeaderFooter: opts?.displayHeaderFooter ?? true,
    headerTemplate: opts?.headerTemplate || brihadHeaderTemplate(report, opts?.branding),
    footerTemplate: opts?.footerTemplate || brihadFooterTemplate(report, opts?.branding),
    margin: mergeMargin(BRIHAD_PDF_MARGIN, opts?.margin),
  };

  const baseHtml = renderKundliBrihadHtml(data, opts?.branding);
  const { html: tagged, titles } = tagBrihadSectionsForToc(baseHtml);

  // No sections found (shouldn't happen) → render without a TOC.
  if (titles.length === 0) return htmlToPdf(baseHtml, pdfOpts);

  const tocHeading = pickTocHeading(data);

  // Pass 1: insert a placeholder TOC (right row count, so pagination already
  // accounts for the TOC's own height) and render. The body carries invisible
  // ⟦T<idx>⟧ markers at each section start.
  const placeholder = buildBrihadToc(
    titles.map((t, i) => ({ title: t, page: i + 1 })),
    tocHeading,
  );
  // In pass 1 each marker is also a link, so the PDF itself says which page every section landed on.
  const withPlaceholder = insertTocAfterCover(linkMarkers(tagged), placeholder);

  let pass1: Uint8Array;
  try {
    pass1 = await htmlToPdf(withPlaceholder, pdfOpts);
  } catch (cause) {
    // Rendering failed at pass 1 → nothing more to do.
    throw new Error("kundliBrihadPdf: pass-1 render failed", { cause });
  }

  // Resolve exact section pages from the rendered PDF (reads real pagination): from its links, else from its
  // text with the optional pdfjs-dist.
  let entries: { title: string; page: number }[] = [];
  try {
    let pageOf = pagesFromLinks(pass1, titles.length);
    if (Object.keys(pageOf).length < titles.length) pageOf = await tocPagesFromPdf(pass1);
    if (Object.keys(pageOf).length > 0) {
      entries = titles
        .map((t, i) => ({ title: t, page: pageOf[i] }))
        .filter((e): e is { title: string; page: number } => typeof e.page === "number");
    }
  } catch {
    entries = [];
  }

  // Fall back to the screen-DOM estimate if neither could be read.
  if (entries.length === 0) {
    try {
      entries = await measureTocEntries(withPlaceholder, 965, pdfOpts);
    } catch {
      return pass1; // ship pass-1 with the placeholder TOC
    }
  }
  if (entries.length === 0) return pass1;

  // Pass 2: rebuild the TOC with exact page numbers and render final.
  const finalToc = buildBrihadToc(entries, tocHeading);
  // The locator markers did their job in pass 1; a no-break space keeps the same line box without the token.
  const finalHtml = insertTocAfterCover(tagged.replace(/⟦T\d+⟧/g, "&nbsp;"), finalToc);
  const finalPdf = await htmlToPdf(finalHtml, pdfOpts);

  // Append a navigable PDF outline (bookmark sidebar) from the same resolved
  // entries. Chromium can't emit this itself; addPdfOutline injects an
  // /Outlines tree via an incremental update (zero-dependency). The printed
  // TOC and the bookmarks now share one source of truth. Best-effort: if the
  // injection fails for any reason, ship the PDF without bookmarks rather than
  // breaking PDF generation.
  try {
    const outlineItems: OutlineItem[] = entries.map((e) => ({
      title: e.title,
      page: e.page,
      level: brihadOutlineLevel(e.title),
    }));
    return addPdfOutline(finalPdf, outlineItems);
  } catch {
    return finalPdf;
  }
};

/**
 * Bookmark nesting level for a Brihad section title. Top-level "Parts" (titles
 * the renderer marks with a part prefix) become level 1; everything else nests
 * under the most recent part at level 2. Until the Part-grouped layout lands,
 * all sections resolve to level 1 — still a flat, fully navigable sidebar.
 */
function brihadOutlineLevel(title: string): number {
  // A Part heading is emitted as "Part N: …" / "भाग N: …" / "భాగం N: …" /
  // "பகுதி N: …" / "ಭಾಗ N: …" by the renderer (see PART_PREFIX_RE).
  return PART_PREFIX_RE.test(title.trim()) ? 1 : 2;
}

/** Locale-aware TOC heading. */
function pickTocHeading(data: unknown): string {
  const loc = safeLocale((data as { Locale?: string }).Locale) ?? "en";
  return own(TOC_HEADING, loc) ?? (TOC_HEADING.en as string);
}

const MARKER_URL = "https://toc.lifeastroapi.invalid/T";

/** Pass 1 only: every page-locator marker as a link. */
function linkMarkers(html: string): string {
  return html.replace(
    /<span style="color:#fff;font-size:1px;">⟦T([0-9]+)⟧<\/span>/g,
    (_m, i: string) =>
      `<span style="color:#fff;font-size:1px;"><a href="${MARKER_URL}${i}" style="color:#fff;text-decoration:none;">⟦T${i}⟧</a></span>`,
  );
}

/** Marker index → the page its link is on; {} when the PDF cannot be read. */
function pagesFromLinks(pdf: Uint8Array, count: number): Record<number, number> {
  const out: Record<number, number> = {};
  try {
    const pages = linkTargetPages(pdf);
    for (let i = 0; i < count; i++) {
      const page = pages.get(`${MARKER_URL}${i}`);
      if (page !== undefined) out[i] = page;
    }
  } catch {
    return {};
  }
  return out;
}

/** Insert a TOC section immediately after the cover section. */
function insertTocAfterCover(html: string, toc: string): string {
  const coverEnd = html.indexOf("</section>");
  if (coverEnd === -1) return toc + html;
  const at = coverEnd + "</section>".length;
  return html.slice(0, at) + "\n" + toc + "\n" + html.slice(at);
}
/** Match-making (Kundli Milan) → PDF. */
export const matchMakingPdf = (data: Parameters<typeof renderMatchMakingHtml>[0], opts?: ReportPdfOptions) =>
  toPdf(renderMatchMakingHtml, data, opts);
/** Dasha analysis → PDF. */
export const dashaAnalysisPdf = (data: Parameters<typeof renderDashaAnalysisHtml>[0], opts?: ReportPdfOptions) =>
  toPdf(renderDashaAnalysisHtml, data, opts);
/** Numerology → PDF. */
export const numerologyPdf = (data: Parameters<typeof renderNumerologyHtml>[0], opts?: ReportPdfOptions) =>
  toPdf(renderNumerologyHtml, data, opts);
/** Sade Sati → PDF. */
export const sadeSatiPdf = (data: Parameters<typeof renderSadeSatiHtml>[0], opts?: ReportPdfOptions) =>
  toPdf(renderSadeSatiHtml, data, opts);
/** Varshaphal (annual) → PDF. */
export const varshaphalPdf = (data: Parameters<typeof renderVarshaphalHtml>[0], opts?: ReportPdfOptions) =>
  toPdf(renderVarshaphalHtml, data, opts);
/** Horoscope (daily/weekly/monthly) → PDF. */
export const horoscopePdf = (data: Parameters<typeof renderHoroscopeHtml>[0], opts?: ReportPdfOptions) =>
  toPdf(renderHoroscopeHtml, data, opts);
/** Mangal Dosha (Manglik) → PDF. */
export const mangalDoshaPdf = (data: Parameters<typeof renderMangalDoshaHtml>[0], opts?: ReportPdfOptions) =>
  toPdf(renderMangalDoshaHtml, data, opts);
