/**
 * Vedic Birth Chart (Lite) report → HTML.
 *
 * Ported from the LifeAstroAPI server-side Go template
 * (`internal/pdf/kundli_lite.go`). The Lite report is a deliberate subset of
 * the Detailed Kundli: cover page, ascendant + lagna-summary block, and the
 * 9-graha planet positions table. No per-rule narrative sections, panchang,
 * or citations.
 *
 * Consumes the JSON exactly as returned by `client.reports.kundliLite()` and
 * emits a self-contained HTML document ready to convert to PDF.
 */

import {
  esc,
  resolveBranding,
  coverBrandingHtml,
  layoutDocument,
  makeLabeler,
  type Branding,
  type RawBranding,
  safeLocale,
  parseTimestamp,
  withoutNullItems,
} from "../shared.js";

/** A single planetary placement (PascalCase struct, snake_case JSON fields). */
export interface KundliLitePlacement {
  sign?: string;
  dms_within?: string;
  nakshatra?: string;
  pada?: number;
  nak_lord?: string;
}

/** One graha row in the planet table. */
export interface KundliLitePlanet {
  name?: string;
  placement?: KundliLitePlacement;
  house_num?: number;
  retro?: boolean;
}

/** Birth subject (reused shape from the Detailed Kundli). */
export interface KundliLiteSubject {
  Name?: string;
  BirthDate?: string;
  BirthTime?: string;
  BirthPlace?: string;
  Lat?: number;
  Lon?: number;
}

/**
 * The Lite report payload, mirroring Go's `KundliLiteReportData`.
 * Top-level + Subject fields are PascalCase (no Go `json:` tag); nested
 * placement fields are snake_case (tagged in KundliPlacement/KundliPlanet).
 */
export interface KundliLiteData {
  Locale?: string;
  Branding?: RawBranding;
  Subject?: KundliLiteSubject;
  Ascendant?: KundliLitePlacement;
  Planets?: KundliLitePlanet[];
  LagnaSummary?: string;
  GeneratedAt?: string;
}

/**
 * i18n strings for the Lite report — ported verbatim from
 * `kundliLiteLabels` in kundli_lite.go.
 */
const LABELS: Record<string, Record<string, string>> = {
  en: {
    title_lite: "Vedic Birth Chart",
    born: "Born",
    at: "at",
    generated: "Generated on",
    section_ascendant: "Ascendant",
    section_planets: "Planetary Positions",
    ascendant: "Ascendant",
    nakshatra: "Nakshatra",
    pada: "Pada",
    lord: "Lord",
    planet: "Planet",
    sign: "Sign",
    degree: "Degree",
    house: "House",
    upsell:
      "For a detailed reading covering yogas, dashas, and remedies, request the Brihad Kundli or Detailed Kundli report.",
  },
  hi: {
    title_lite: "जन्म कुंडली",
    born: "जन्म",
    at: "समय",
    generated: "तैयार",
    section_ascendant: "लग्न",
    section_planets: "ग्रह स्थिति",
    ascendant: "लग्न",
    nakshatra: "नक्षत्र",
    pada: "पाद",
    lord: "स्वामी",
    planet: "ग्रह",
    sign: "राशि",
    degree: "अंश",
    house: "भाव",
    upsell:
      "योग, दशा एवं उपायों सहित विस्तृत विश्लेषण के लिए विस्तृत कुंडली अथवा बृहद् कुंडली रिपोर्ट प्राप्त कीजिए।",
  },
  mr: {
    title_lite: "जन्म कुंडली",
    born: "जन्म",
    at: "वेळ",
    generated: "तयार",
    section_ascendant: "लग्न",
    section_planets: "ग्रह स्थिती",
    ascendant: "लग्न",
    nakshatra: "नक्षत्र",
    pada: "चरण",
    lord: "अधिपती",
    planet: "ग्रह",
    sign: "राशी",
    degree: "अंश",
    house: "स्थान",
    upsell:
      "योग, दशा आणि उपायांसह तपशीलवार विश्लेषणासाठी तपशीलवार कुंडली किंवा बृहद् कुंडली अहवाल मिळवा.",
  },
  te: {
    title_lite: "జన్మ జాతకం",
    born: "జననం",
    at: "సమయం",
    generated: "రూపొందించిన తేదీ",
    section_ascendant: "లగ్నం",
    section_planets: "గ్రహ స్థితి",
    ascendant: "లగ్నం",
    nakshatra: "నక్షత్రం",
    pada: "పాదం",
    lord: "అధిపతి",
    planet: "గ్రహం",
    sign: "రాశి",
    degree: "భాగలు",
    house: "భావం",
    upsell:
      "యోగాలు, దశలు మరియు పరిహారాలతో కూడిన వివరమైన విశ్లేషణ కోసం వివరణాత్మక జాతకం లేదా బృహత్ జాతకం నివేదికను పొందండి.",
  },
  ta: {
    title_lite: "ஜனன ஜாதகம்",
    born: "பிறப்பு",
    at: "நேரம்",
    generated: "தயாரித்த நாள்",
    section_ascendant: "லக்னம்",
    section_planets: "கிரக நிலை",
    ascendant: "லக்னம்",
    nakshatra: "நட்சத்திரம்",
    pada: "பாதம்",
    lord: "அதிபதி",
    planet: "கிரகம்",
    sign: "ராசி",
    degree: "பாகை",
    house: "வீடு",
    upsell:
      "யோகங்கள், திசைகள், பரிகாரங்கள் அடங்கிய விரிவான பலனுக்கு விரிவான ஜாதகம் அல்லது பிருஹத் ஜாதக அறிக்கையைப் பெறுங்கள்.",
  },
  kn: {
    title_lite: "ಜನ್ಮ ಜಾತಕ",
    born: "ಜನನ",
    at: "ಸಮಯ",
    generated: "ತಯಾರಿಸಿದ ದಿನಾಂಕ",
    section_ascendant: "ಲಗ್ನ",
    section_planets: "ಗ್ರಹ ಸ್ಥಿತಿ",
    ascendant: "ಲಗ್ನ",
    nakshatra: "ನಕ್ಷತ್ರ",
    pada: "ಪಾದ",
    lord: "ಅಧಿಪತಿ",
    planet: "ಗ್ರಹ",
    sign: "ರಾಶಿ",
    degree: "ಅಂಶ",
    house: "ಭಾವ",
    upsell:
      "ಯೋಗ, ದಶೆ ಮತ್ತು ಪರಿಹಾರಗಳನ್ನು ಒಳಗೊಂಡ ವಿವರವಾದ ವಿಶ್ಲೇಷಣೆಗಾಗಿ ವಿಸ್ತೃತ ಜಾತಕ ಅಥವಾ ಬೃಹತ್ ಜಾತಕ ವರದಿಯನ್ನು ಪಡೆಯಿರಿ.",
  },
  ml: {
    title_lite: "ജന്മ ജാതകം",
    born: "ജനനം",
    at: "സമയം",
    generated: "തയ്യാറാക്കിയ തീയതി",
    section_ascendant: "ലഗ്നം",
    section_planets: "ഗ്രഹസ്ഥിതി",
    ascendant: "ലഗ്നം",
    nakshatra: "നക്ഷത്രം",
    pada: "പാദം",
    lord: "അധിപൻ",
    planet: "ഗ്രഹം",
    sign: "രാശി",
    degree: "അംശം",
    house: "ഭാവം",
    upsell:
      "യോഗം, ദശ, പരിഹാരങ്ങൾ എന്നിവ ഉൾപ്പെടുന്ന വിശദമായ വിശകലനത്തിന് വിശദ ജാതകം അല്ലെങ്കിൽ ബൃഹദ് ജാതകം റിപ്പോർട്ട് സ്വന്തമാക്കുക.",
  },
  gu: {
    title_lite: "જન્મ કુંડળી",
    born: "જન્મ",
    at: "સમય",
    generated: "તૈયાર",
    section_ascendant: "લગ્ન",
    section_planets: "ગ્રહ સ્થિતિ",
    ascendant: "લગ્ન",
    nakshatra: "નક્ષત્ર",
    pada: "પાદ",
    lord: "સ્વામી",
    planet: "ગ્રહ",
    sign: "રાશિ",
    degree: "અંશ",
    house: "ભાવ",
    upsell:
      "યોગ, દશા અને ઉપાયો સહિત વિસ્તૃત વિશ્લેષણ માટે વિસ્તૃત કુંડળી અથવા બૃહદ્ કુંડળી રિપોર્ટ મેળવજો.",
  },
  bn: {
    title_lite: "জন্মকুণ্ডলী",
    born: "জন্ম",
    at: "সময়",
    generated: "তৈরি",
    section_ascendant: "লগ্ন",
    section_planets: "গ্রহের অবস্থান",
    ascendant: "লগ্ন",
    nakshatra: "নক্ষত্র",
    pada: "পাদ",
    lord: "অধিপতি",
    planet: "গ্রহ",
    sign: "রাশি",
    degree: "অংশ",
    house: "ভাব",
    upsell: "যোগ, দশা ও প্রতিকারসহ বিস্তারিত বিশ্লেষণের জন্য বিস্তারিত কুণ্ডলী বা বৃহৎ কুণ্ডলী রিপোর্ট নিন।",
  },
  pa: {
    title_lite: "ਜਨਮ ਕੁੰਡਲੀ",
    born: "ਜਨਮ",
    at: "ਸਮਾਂ",
    generated: "ਤਿਆਰ",
    section_ascendant: "ਲਗਨ",
    section_planets: "ਗ੍ਰਹਿ ਸਥਿਤੀ",
    ascendant: "ਲਗਨ",
    nakshatra: "ਨਛੱਤਰ",
    pada: "ਪਦ",
    lord: "ਸੁਆਮੀ",
    planet: "ਗ੍ਰਹਿ",
    sign: "ਰਾਸ਼ੀ",
    degree: "ਅੰਸ਼",
    house: "ਭਾਵ",
    upsell: "ਯੋਗ, ਦਸ਼ਾ ਅਤੇ ਉਪਾਵਾਂ ਸਮੇਤ ਵਿਸਤ੍ਰਿਤ ਵਿਸ਼ਲੇਸ਼ਣ ਲਈ ਵਿਸਤ੍ਰਿਤ ਕੁੰਡਲੀ ਜਾਂ ਬ੍ਰਿਹਤ ਕੁੰਡਲੀ ਰਿਪੋਰਟ ਲਓ।",
  },
};

/**
 * Report-specific CSS. The cover, h2, table, th/td, and footer styles already
 * live in BASE_CSS (same class names + values), so only the Lite-unique
 * blocks are emitted here.
 */
const EXTRA_CSS = `
.lagna-summary {
  margin: 4mm 0;
  padding: 5mm;
  background: #fafafa;
  border-left: 3px solid var(--brand-primary);
  font-size: 11pt;
}
.lagna-meta {
  margin: 2mm 0 4mm;
  color: var(--brand-secondary);
  font-size: 10pt;
}
.upsell {
  margin-top: 10mm;
  padding: 4mm;
  background: linear-gradient(to right, rgba(0,0,0,0.02), transparent);
  border-left: 2px solid var(--brand-secondary);
  font-size: 10pt;
  color: var(--brand-secondary);
  font-style: italic;
}
`;

/**
 * Render the Lite Vedic Birth Chart report as a complete HTML document.
 *
 * @param data     The report JSON from `client.reports.kundliLite()`.
 * @param branding Optional caller branding overrides (win per-field over the
 *                 branding embedded in `data.Branding`).
 */
/**
 * Format an ISO-8601 timestamp into the `YYYY-MM-DD HH:MM UTC` shape the Go
 * template produces via `GeneratedAt.Format("2006-01-02 15:04 MST")`. Falls
 * back to the raw string if it isn't parseable.
 */
function formatGenerated(iso?: string): string {
  if (!iso) return "";
  const d = parseTimestamp(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(
    d.getUTCHours(),
  )}:${p(d.getUTCMinutes())} UTC`;
}

export function renderKundliLiteHtml(data: KundliLiteData, branding?: Branding): string {
  data = withoutNullItems({ ...data, Locale: safeLocale(data.Locale) });
  const b = resolveBranding(data.Branding, branding);
  const locale = data.Locale || "en";
  const label = makeLabeler(LABELS, locale);

  const subject = data.Subject ?? {};
  const asc = data.Ascendant ?? {};

  // Cover page — logo + company from shared helper, then title/subject/meta.
  const coverHtml = `
<section class="cover">
  ${coverBrandingHtml(b)}
  <h1>${esc(label("title_lite"))}</h1>
  <div class="subject">${esc(subject.Name)}</div>
  <div class="meta">
    ${esc(label("born"))} ${esc(subject.BirthDate)} ${esc(label("at"))} ${esc(subject.BirthTime)}<br>
    ${esc(subject.BirthPlace)}
  </div>
  <div class="generated">
    ${esc(label("generated"))} ${esc(formatGenerated(data.GeneratedAt))}
  </div>
</section>`;

  // Ascendant + lagna-summary block. Sign/Nakshatra/Name are already
  // locale-resolved by the server, so fields are read directly.
  const lagnaSummaryHtml = data.LagnaSummary
    ? `<div class="lagna-summary">${esc(data.LagnaSummary)}</div>`
    : "";

  const ascendantHtml = `
<h2>${esc(label("section_ascendant"))}</h2>
<p class="lagna-meta">
  <strong>${esc(label("ascendant"))}:</strong>
  ${esc(asc.sign)} (${esc(asc.dms_within)})<br>
  <strong>${esc(label("nakshatra"))}:</strong>
  ${esc(asc.nakshatra)}, ${esc(label("pada"))} ${esc(asc.pada)},
  ${esc(label("lord"))} ${esc(asc.nak_lord)}
</p>
${lagnaSummaryHtml}`;

  // Planet positions table.
  const planets = Array.isArray(data.Planets) ? data.Planets : [];
  const rows = planets
    .map((pl) => {
      const p = pl.placement ?? {};
      const retro = pl.retro ? " (R)" : "";
      return `    <tr>
      <td>${esc(pl.name)}${retro}</td>
      <td>${esc(p.sign)}</td>
      <td>${esc(p.dms_within)}</td>
      <td>${esc(pl.house_num)}</td>
      <td>${esc(p.nakshatra)} (${esc(p.pada)})</td>
    </tr>`;
    })
    .join("\n");

  const planetsHtml = `
<h2>${esc(label("section_planets"))}</h2>
<table>
  <thead>
    <tr>
      <th>${esc(label("planet"))}</th>
      <th>${esc(label("sign"))}</th>
      <th>${esc(label("degree"))}</th>
      <th>${esc(label("house"))}</th>
      <th>${esc(label("nakshatra"))}</th>
    </tr>
  </thead>
  <tbody>
${rows}
  </tbody>
</table>`;

  // Upsell nudge toward the higher-tier products.
  const upsellHtml = `<div class="upsell">${esc(label("upsell"))}</div>`;

  const bodyHtml = `${coverHtml}
${ascendantHtml}
${planetsHtml}
${upsellHtml}`;

  return layoutDocument({
    lang: locale,
    title: `${label("title_lite")} — ${subject.Name ?? ""}`,
    branding: b,
    bodyHtml,
    extraCss: EXTRA_CSS,
  });
}
