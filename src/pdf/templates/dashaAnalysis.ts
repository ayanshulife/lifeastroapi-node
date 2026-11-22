/**
 * Dasha Analysis report → HTML.
 *
 * Ported from the server-side Go template `internal/pdf/dasha_analysis.go`
 * (the 20-page Vimshottari deep-dive). Section render order mirrors the Go
 * template exactly:
 *   1. Cover
 *   2. Currently Active Dasha Stack (5-level MD/AD/PD/SD/Prana)
 *   3. Predictions for the active sub-periods (MD + AD prose) — suppressed
 *      entirely when there is no active path
 *   4. All 9 Mahadashas (120-year cycle)
 *   5. Past 20-Year Review
 *   6. Next 10-Year Preview
 *   7. Yogini Dasha (optional secondary system; suppressed when empty)
 *
 * Consumes the JSON exactly as returned by `client.reports.dashaAnalysis`.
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
import { lordLabel, own } from "../locales.js";

/**
 * One dasha period at any depth (Mahadasha, Antardasha, or Yogini period).
 * Mirrors the Go `DashaPeriodView` struct — all keys PascalCase (no json tags).
 */
export interface DashaPeriodView {
  /** Canonical English lord name, e.g. "Saturn". */
  Lord?: string;
  /** Devanagari lord name, e.g. "शनि" (used for hi/mr). */
  LordHI?: string;
  /** Lord in the request locale (any non-en locale; omitted for en). Preferred when present. */
  LordLocal?: string;
  /** Pre-formatted start date "YYYY-MM-DD". */
  StartDate?: string;
  /** Pre-formatted end date "YYYY-MM-DD". */
  EndDate?: string;
  /** Rounded year count; 0 for sub-year periods. */
  DurationY?: number;
  /** Exact day count for sub-year reporting. */
  DurationD?: number;
  /** Optional locale-resolved one-line note. */
  Body?: string;
}

/**
 * The active 5-level Vimshottari stack at the report's "now".
 * Mirrors the Go `DashaActivePath` struct.
 */
export interface DashaActivePath {
  Maha?: DashaPeriodView;
  Antar?: DashaPeriodView;
  Pratyantar?: DashaPeriodView;
  Sookshma?: DashaPeriodView;
  Prana?: DashaPeriodView;
  /** Longer-form prose summary for the Mahadasha level. */
  MahaBody?: string;
  /** Longer-form prose summary for the Antardasha level. */
  AntarBody?: string;
}

/** Subject block (shared `KundliSubject` shape, PascalCase). */
export interface DashaAnalysisSubject {
  Name?: string;
  BirthDate?: string;
  BirthTime?: string;
  BirthPlace?: string;
  Lat?: number;
  Lon?: number;
}

/** The Dasha Analysis report JSON (`data` from the API), PascalCase keys. */
export interface DashaAnalysisData {
  Locale?: string;
  Branding?: RawBranding;
  Subject?: DashaAnalysisSubject;
  /** Currently-running 5-level Vimshottari stack. May be absent/null. */
  ActivePath?: DashaActivePath | null;
  /** All 9 Vimshottari Mahadashas, chronological. */
  AllMahadashas?: DashaPeriodView[];
  /** Mahadashas overlapping the last 20 years. */
  PastReview?: DashaPeriodView[];
  /** Antardashas overlapping the next 10 years. */
  FuturePreview?: DashaPeriodView[];
  /** Optional Yogini-system periods. */
  YoginiDashas?: DashaPeriodView[];
  /** ISO timestamp; pre-formatted on the server. */
  GeneratedAt?: string;
}

/**
 * i18n strings, ported verbatim from `dashaAnalysisLabels` in the Go file.
 */
const LABELS: Record<string, Record<string, string>> = {
  en: {
    title_dasha: "Dasha Analysis",
    subtitle_dasha: "Vimshottari deep-dive — past, present, and future periods",
    born: "Born",
    at: "at",
    generated: "Generated on",
    section_active: "Currently Active Dasha Stack",
    section_predictions: "Predictions for the Active Sub-Periods",
    section_all_md: "All 9 Mahadashas (120-year cycle)",
    section_past: "Past 20-Year Review",
    section_future: "Next 10-Year Preview",
    section_yogini: "Yogini Dasha (Secondary System)",
    active_intro:
      "These five levels of dasha are running concurrently right now. The outer Mahadasha sets the broad theme; each inner level adds finer-grained timing.",
    active_unavailable:
      "The active dasha stack is not available for this chart configuration.",
    past_intro:
      "Mahadasha periods that overlapped the last 20 years — useful for retrospective context.",
    past_none:
      "No Mahadasha period from the last 20 years is available for this chart.",
    future_intro:
      "Antardasha periods inside the upcoming 10 years — finer granularity than the Mahadasha view for near-term planning.",
    future_none: "No future dasha periods are available for the next 10 years.",
    yogini_intro:
      "Yogini Dasha is an 8-period secondary system used alongside Vimshottari for cross-validation of timing.",
    md_unavailable: "The Mahadasha sequence is not available for this chart.",
    lvl_maha: "Mahadasha",
    lvl_antar: "Antardasha",
    lvl_pratyantar: "Pratyantardasha",
    lvl_sookshma: "Sookshma Dasha",
    lvl_prana: "Prana Dasha",
    th_lord: "Lord",
    th_start: "Start",
    th_end: "End",
    th_duration: "Duration",
    years: "years",
  },
  hi: {
    title_dasha: "दशा विश्लेषण",
    subtitle_dasha: "विंशोत्तरी गहन विवरण — भूत, वर्तमान एवं भविष्य की दशाएँ",
    born: "जन्म",
    at: "समय",
    generated: "तैयार",
    section_active: "वर्तमान सक्रिय दशा-स्तर",
    section_predictions: "सक्रिय उप-दशाओं के लिए भविष्यवाणी",
    section_all_md: "सभी 9 महादशाएँ (120-वर्षीय चक्र)",
    section_past: "विगत 20-वर्षीय समीक्षा",
    section_future: "आगामी 10-वर्षीय पूर्वावलोकन",
    section_yogini: "योगिनी दशा (द्वितीयक प्रणाली)",
    active_intro:
      "इस समय ये पाँच दशा-स्तर एक साथ चल रहे हैं। बाहरी महादशा व्यापक भाव निर्धारित करती है; प्रत्येक भीतरी स्तर सूक्ष्मतर समय-निर्धारण देता है।",
    active_unavailable: "इस कुंडली के लिए सक्रिय दशा-स्तर उपलब्ध नहीं है।",
    past_intro: "विगत 20 वर्षों में आ चुकी महादशाएँ — पूर्वावलोकन के लिए उपयोगी।",
    past_none: "इस कुंडली के लिए विगत 20 वर्षों की कोई महादशा उपलब्ध नहीं है।",
    future_intro:
      "आगामी 10 वर्षों की अंतर्दशाएँ — समीप-समय की योजना के लिए महादशा से अधिक सूक्ष्म दृष्टि।",
    future_none: "आगामी 10 वर्षों की कोई दशा उपलब्ध नहीं है।",
    yogini_intro:
      "योगिनी दशा एक 8-काल वाली द्वितीयक प्रणाली है, जिसका उपयोग विंशोत्तरी के साथ समय-निर्धारण की पुष्टि के लिए किया जाता है।",
    md_unavailable: "इस कुंडली के लिए महादशा क्रम उपलब्ध नहीं है।",
    lvl_maha: "महादशा",
    lvl_antar: "अंतर्दशा",
    lvl_pratyantar: "प्रत्यंतर्दशा",
    lvl_sookshma: "सूक्ष्म दशा",
    lvl_prana: "प्राण दशा",
    th_lord: "स्वामी",
    th_start: "प्रारम्भ",
    th_end: "समाप्ति",
    th_duration: "अवधि",
    years: "वर्ष",
  },
  mr: {
    title_dasha: "दशा विश्लेषण",
    subtitle_dasha: "विंशोत्तरी सखोल विवेचन — भूत, वर्तमान आणि भविष्य काल",
    born: "जन्म",
    at: "वेळ",
    generated: "तयार",
    section_active: "सध्याची सक्रिय दशा-पातळी",
    section_predictions: "सक्रिय उप-दशांसाठी भाकीत",
    section_all_md: "सर्व 9 महादशा (120-वर्ष चक्र)",
    section_past: "मागील 20-वर्ष आढावा",
    section_future: "पुढील 10-वर्ष पूर्वावलोकन",
    section_yogini: "योगिनी दशा (दुय्यम प्रणाली)",
    active_intro:
      "सध्या या पाच दशा-पातळ्या एकत्र चालू आहेत. बाह्य महादशा सर्वसाधारण भाव ठरवते; प्रत्येक आतील पातळी अधिक सूक्ष्म वेळ देते.",
    active_unavailable: "या कुंडलीसाठी सक्रिय दशा-पातळी उपलब्ध नाही.",
    past_intro: "मागील 20 वर्षांत आलेल्या महादशा — पूर्वावलोकनासाठी उपयुक्त.",
    past_none: "या कुंडलीसाठी मागील 20 वर्षांची कोणतीही महादशा उपलब्ध नाही.",
    future_intro:
      "पुढील 10 वर्षांच्या अंतर्दशा — जवळच्या काळाच्या नियोजनासाठी महादशेपेक्षा अधिक सूक्ष्म दृष्टी.",
    future_none: "पुढील 10 वर्षांची कोणतीही दशा उपलब्ध नाही.",
    yogini_intro:
      "योगिनी दशा ही 8-कालिक दुय्यम प्रणाली आहे, जी विंशोत्तरीसोबत वेळेच्या पडताळणीसाठी वापरली जाते.",
    md_unavailable: "या कुंडलीसाठी महादशा क्रम उपलब्ध नाही.",
    lvl_maha: "महादशा",
    lvl_antar: "अंतर्दशा",
    lvl_pratyantar: "प्रत्यंतर्दशा",
    lvl_sookshma: "सूक्ष्म दशा",
    lvl_prana: "प्राण दशा",
    th_lord: "अधिपती",
    th_start: "प्रारंभ",
    th_end: "समाप्ती",
    th_duration: "कालावधी",
    years: "वर्षे",
  },
  te: {
    title_dasha: "దశా విశ్లేషణ",
    subtitle_dasha: "వింశోత్తరి లోతైన వివరణ: గత, ప్రస్తుత మరియు రాబోయే దశలు",
    born: "జననం",
    at: "సమయం",
    generated: "రూపొందించిన తేదీ",
    section_active: "ప్రస్తుతం నడుస్తున్న దశా స్థాయిలు",
    section_predictions: "నడుస్తున్న ఉప దశల ఫలితాలు",
    section_all_md: "మొత్తం 9 మహాదశలు (120 సంవత్సరాల చక్రం)",
    section_past: "గత 20 సంవత్సరాల సమీక్ష",
    section_future: "రాబోయే 10 సంవత్సరాల ముందుచూపు",
    section_yogini: "యోగిని దశ (రెండవ పద్ధతి)",
    active_intro:
      "ఈ ఐదు దశా స్థాయిలు ఇప్పుడు ఒకేసారి నడుస్తున్నాయి. బయటి మహాదశ విస్తృత భావాన్ని నిర్ణయిస్తుంది; లోపలి ప్రతి స్థాయి మరింత సూక్ష్మమైన సమయ సూచన ఇస్తుంది.",
    active_unavailable: "ఈ జాతకానికి నడుస్తున్న దశా స్థాయిలు అందుబాటులో లేవు.",
    past_intro: "గత 20 సంవత్సరాలలో వచ్చిన మహాదశలు; వెనక్కి తిరిగి చూసుకోవడానికి ఉపయోగపడతాయి.",
    past_none: "ఈ జాతకానికి గత 20 సంవత్సరాల మహాదశలు ఏవీ అందుబాటులో లేవు.",
    future_intro:
      "రాబోయే 10 సంవత్సరాలలోని అంతర్దశలు; దగ్గరి కాలపు ప్రణాళికకు మహాదశ కంటే మరింత సూక్ష్మ దృష్టి.",
    future_none: "రాబోయే 10 సంవత్సరాలకు దశలు ఏవీ అందుబాటులో లేవు.",
    yogini_intro:
      "యోగిని దశ ఎనిమిది కాలాల రెండవ పద్ధతి; సమయ నిర్ణయాన్ని ధృవీకరించడానికి వింశోత్తరితో పాటు దీనిని ఉపయోగిస్తారు.",
    md_unavailable: "ఈ జాతకానికి మహాదశల క్రమం అందుబాటులో లేదు.",
    lvl_maha: "మహాదశ",
    lvl_antar: "అంతర్దశ",
    lvl_pratyantar: "ప్రత్యంతర్దశ",
    lvl_sookshma: "సూక్ష్మ దశ",
    lvl_prana: "ప్రాణ దశ",
    th_lord: "అధిపతి",
    th_start: "ప్రారంభం",
    th_end: "ముగింపు",
    th_duration: "కాలం",
    years: "సంవత్సరాలు",
  },
  // Tamil names the levels the way Tamil readers say them: திசை, புக்தி,
  // அந்தரம் (not மகாதசா / அந்தர்தசா).
  ta: {
    title_dasha: "திசா பகுப்பாய்வு",
    subtitle_dasha: "விம்சோத்தரி ஆழ்ந்த விளக்கம்: கடந்த, நடப்பு, வரவிருக்கும் திசைகள்",
    born: "பிறப்பு",
    at: "நேரம்",
    generated: "தயாரித்த நாள்",
    section_active: "தற்போது நடக்கும் திசை நிலைகள்",
    section_predictions: "நடக்கும் உப காலங்களுக்கான பலன்கள்",
    section_all_md: "அனைத்து 9 திசைகள் (120 ஆண்டு சுழற்சி)",
    section_past: "கடந்த 20 ஆண்டுகளின் மீளாய்வு",
    section_future: "அடுத்த 10 ஆண்டுகளின் முன்னோட்டம்",
    section_yogini: "யோகினி திசை (இரண்டாம் முறை)",
    active_intro:
      "இந்த ஐந்து திசை நிலைகளும் இப்போது ஒரே நேரத்தில் நடக்கின்றன. வெளியே உள்ள திசை பொதுவான போக்கை அமைக்கிறது; உள்ளே உள்ள ஒவ்வொரு நிலையும் இன்னும் நுட்பமான கால அறிகுறியைத் தருகிறது.",
    active_unavailable: "இந்த ஜாதகத்துக்கு நடக்கும் திசை நிலைகள் கிடைக்கவில்லை.",
    past_intro: "கடந்த 20 ஆண்டுகளில் நடந்த திசைகள்; திரும்பிப் பார்த்துப் புரிந்துகொள்ள உதவும்.",
    past_none: "இந்த ஜாதகத்துக்கு கடந்த 20 ஆண்டுகளின் திசை எதுவும் கிடைக்கவில்லை.",
    future_intro:
      "அடுத்த 10 ஆண்டுகளில் வரும் புக்திகள்; அருகிலுள்ள காலத் திட்டமிடலுக்கு திசையை விட நுட்பமான பார்வை.",
    future_none: "அடுத்த 10 ஆண்டுகளுக்கு திசை எதுவும் கிடைக்கவில்லை.",
    yogini_intro:
      "யோகினி திசை எட்டு காலங்கள் கொண்ட இரண்டாம் முறை; கால நிர்ணயத்தை உறுதிப்படுத்த விம்சோத்தரியுடன் சேர்த்துப் பயன்படுத்தப்படுகிறது.",
    md_unavailable: "இந்த ஜாதகத்துக்கு திசை வரிசை கிடைக்கவில்லை.",
    lvl_maha: "திசை",
    lvl_antar: "புக்தி",
    lvl_pratyantar: "அந்தரம்",
    lvl_sookshma: "சூட்சுமம்",
    lvl_prana: "பிராணம்",
    th_lord: "அதிபதி",
    th_start: "தொடக்கம்",
    th_end: "முடிவு",
    th_duration: "காலம்",
    years: "ஆண்டுகள்",
  },
  kn: {
    title_dasha: "ದಶಾ ವಿಶ್ಲೇಷಣೆ",
    subtitle_dasha: "ವಿಂಶೋತ್ತರಿ ಆಳವಾದ ವಿವರಣೆ: ಹಿಂದಿನ, ಪ್ರಸ್ತುತ ಮತ್ತು ಮುಂಬರುವ ದಶೆಗಳು",
    born: "ಜನನ",
    at: "ಸಮಯ",
    generated: "ತಯಾರಿಸಿದ ದಿನಾಂಕ",
    section_active: "ಈಗ ನಡೆಯುತ್ತಿರುವ ದಶಾ ಹಂತಗಳು",
    section_predictions: "ನಡೆಯುತ್ತಿರುವ ಉಪ ದಶೆಗಳ ಫಲಗಳು",
    section_all_md: "ಎಲ್ಲಾ 9 ಮಹಾದಶೆಗಳು (120 ವರ್ಷಗಳ ಚಕ್ರ)",
    section_past: "ಕಳೆದ 20 ವರ್ಷಗಳ ಅವಲೋಕನ",
    section_future: "ಮುಂದಿನ 10 ವರ್ಷಗಳ ಮುನ್ನೋಟ",
    section_yogini: "ಯೋಗಿನಿ ದಶೆ (ಎರಡನೇ ಪದ್ಧತಿ)",
    active_intro:
      "ಈ ಐದು ದಶಾ ಹಂತಗಳು ಈಗ ಒಟ್ಟಿಗೆ ನಡೆಯುತ್ತಿವೆ. ಹೊರಗಿನ ಮಹಾದಶೆ ವಿಶಾಲ ಭಾವವನ್ನು ನಿರ್ಧರಿಸುತ್ತದೆ; ಒಳಗಿನ ಪ್ರತಿಯೊಂದು ಹಂತವೂ ಇನ್ನಷ್ಟು ಸೂಕ್ಷ್ಮ ಸಮಯ ಸೂಚನೆ ನೀಡುತ್ತದೆ.",
    active_unavailable: "ಈ ಜಾತಕಕ್ಕೆ ನಡೆಯುತ್ತಿರುವ ದಶಾ ಹಂತಗಳು ಲಭ್ಯವಿಲ್ಲ.",
    past_intro: "ಕಳೆದ 20 ವರ್ಷಗಳಲ್ಲಿ ಬಂದ ಮಹಾದಶೆಗಳು; ಹಿನ್ನೋಟಕ್ಕೆ ಉಪಯುಕ್ತ.",
    past_none: "ಈ ಜಾತಕಕ್ಕೆ ಕಳೆದ 20 ವರ್ಷಗಳ ಯಾವುದೇ ಮಹಾದಶೆ ಲಭ್ಯವಿಲ್ಲ.",
    future_intro:
      "ಮುಂದಿನ 10 ವರ್ಷಗಳ ಅಂತರ್ದಶೆಗಳು; ಹತ್ತಿರದ ಕಾಲದ ಯೋಜನೆಗೆ ಮಹಾದಶೆಗಿಂತ ಹೆಚ್ಚು ಸೂಕ್ಷ್ಮ ದೃಷ್ಟಿ.",
    future_none: "ಮುಂದಿನ 10 ವರ್ಷಗಳಿಗೆ ಯಾವುದೇ ದಶೆ ಲಭ್ಯವಿಲ್ಲ.",
    yogini_intro:
      "ಯೋಗಿನಿ ದಶೆ ಎಂಟು ಕಾಲಗಳ ಎರಡನೇ ಪದ್ಧತಿ; ಸಮಯ ನಿರ್ಣಯವನ್ನು ದೃಢಪಡಿಸಲು ವಿಂಶೋತ್ತರಿಯ ಜೊತೆಗೆ ಇದನ್ನು ಬಳಸಲಾಗುತ್ತದೆ.",
    md_unavailable: "ಈ ಜಾತಕಕ್ಕೆ ಮಹಾದಶೆಗಳ ಕ್ರಮ ಲಭ್ಯವಿಲ್ಲ.",
    lvl_maha: "ಮಹಾದಶೆ",
    lvl_antar: "ಅಂತರ್ದಶೆ",
    lvl_pratyantar: "ಪ್ರತ್ಯಂತರ ದಶೆ",
    lvl_sookshma: "ಸೂಕ್ಷ್ಮ ದಶೆ",
    lvl_prana: "ಪ್ರಾಣ ದಶೆ",
    th_lord: "ಅಧಿಪತಿ",
    th_start: "ಆರಂಭ",
    th_end: "ಅಂತ್ಯ",
    th_duration: "ಅವಧಿ",
    years: "ವರ್ಷಗಳು",
  },
  // Malayalam keeps the Hindi level names and adds the Kerala names
  // (അപഹാരം, ഛിദ്രം) that Malayalam readers use for antar / pratyantar.
  ml: {
    title_dasha: "ദശാ വിശകലനം",
    subtitle_dasha: "വിംശോത്തരി വിശദ വിവരണം: കഴിഞ്ഞ, ഇപ്പോഴത്തെ, വരാനിരിക്കുന്ന ദശകൾ",
    born: "ജനനം",
    at: "സമയം",
    generated: "തയ്യാറാക്കിയ തീയതി",
    section_active: "ഇപ്പോൾ നടക്കുന്ന ദശാതലങ്ങൾ",
    section_predictions: "നടക്കുന്ന ഉപദശകളുടെ ഫലങ്ങൾ",
    section_all_md: "എല്ലാ 9 മഹാദശകളും (120 വർഷ ചക്രം)",
    section_past: "കഴിഞ്ഞ 20 വർഷങ്ങളുടെ അവലോകനം",
    section_future: "അടുത്ത 10 വർഷങ്ങളുടെ മുന്നോട്ടുള്ള കാഴ്ച",
    section_yogini: "യോഗിനി ദശ (രണ്ടാം പദ്ധതി)",
    active_intro:
      "ഈ അഞ്ച് ദശാതലങ്ങളും ഇപ്പോൾ ഒരേ സമയം നടക്കുന്നു. പുറമേയുള്ള മഹാദശ പൊതുവായ ഭാവം നിശ്ചയിക്കുന്നു; ഉള്ളിലെ ഓരോ തലവും കൂടുതൽ സൂക്ഷ്മമായ സമയസൂചന നൽകുന്നു.",
    active_unavailable: "ഈ ജാതകത്തിന് നടക്കുന്ന ദശാതലങ്ങൾ ലഭ്യമല്ല.",
    past_intro: "കഴിഞ്ഞ 20 വർഷങ്ങളിൽ കടന്നുപോയ മഹാദശകൾ; തിരിഞ്ഞുനോക്കി മനസ്സിലാക്കാൻ ഉപകാരപ്പെടും.",
    past_none: "ഈ ജാതകത്തിന് കഴിഞ്ഞ 20 വർഷങ്ങളിലെ മഹാദശകളൊന്നും ലഭ്യമല്ല.",
    future_intro:
      "അടുത്ത 10 വർഷങ്ങളിലെ അന്തർദശകൾ; അടുത്ത കാലത്തേക്കുള്ള ആസൂത്രണത്തിന് മഹാദശയെക്കാൾ സൂക്ഷ്മമായ കാഴ്ച.",
    future_none: "അടുത്ത 10 വർഷങ്ങളിലേക്ക് ദശകളൊന്നും ലഭ്യമല്ല.",
    yogini_intro:
      "യോഗിനി ദശ എട്ട് കാലങ്ങളുള്ള രണ്ടാം പദ്ധതിയാണ്; സമയനിർണയം ഉറപ്പിക്കാൻ വിംശോത്തരിയോടൊപ്പം ഇത് ഉപയോഗിക്കുന്നു.",
    md_unavailable: "ഈ ജാതകത്തിന് മഹാദശകളുടെ ക്രമം ലഭ്യമല്ല.",
    lvl_maha: "മഹാദശ",
    lvl_antar: "അന്തർദശ (അപഹാരം)",
    lvl_pratyantar: "പ്രത്യന്തർദശ (ഛിദ്രം)",
    lvl_sookshma: "സൂക്ഷ്മദശ",
    lvl_prana: "പ്രാണദശ",
    th_lord: "അധിപൻ",
    th_start: "ആരംഭം",
    th_end: "അവസാനം",
    th_duration: "കാലയളവ്",
    years: "വർഷം",
  },
  gu: {
    title_dasha: "દશા વિશ્લેષણ",
    subtitle_dasha: "વિંશોત્તરીનું વિસ્તૃત વિવરણ: ભૂત, વર્તમાન અને ભવિષ્યની દશાઓ",
    born: "જન્મ",
    at: "સમય",
    generated: "તૈયાર",
    section_active: "હાલ સક્રિય દશા-સ્તર",
    section_predictions: "સક્રિય ઉપદશાઓ માટે ભવિષ્યકથન",
    section_all_md: "તમામ 9 મહાદશાઓ (120 વર્ષનું ચક્ર)",
    section_past: "છેલ્લાં 20 વર્ષની સમીક્ષા",
    section_future: "આગામી 10 વર્ષનું પૂર્વાવલોકન",
    section_yogini: "યોગિની દશા (દ્વિતીયક પદ્ધતિ)",
    active_intro:
      "આ સમયે આ પાંચ દશા-સ્તર એકસાથે ચાલી રહ્યાં છે. બાહ્ય મહાદશા વ્યાપક ભાવ નક્કી કરે છે; દરેક આંતરિક સ્તર વધુ સૂક્ષ્મ સમય-નિર્ધારણ આપે છે.",
    active_unavailable: "આ કુંડળી માટે સક્રિય દશા-સ્તર ઉપલબ્ધ નથી.",
    past_intro: "છેલ્લાં 20 વર્ષમાં આવી ગયેલી મહાદશાઓ; પાછળ વળીને સમજવા માટે ઉપયોગી.",
    past_none: "આ કુંડળી માટે છેલ્લાં 20 વર્ષની કોઈ મહાદશા ઉપલબ્ધ નથી.",
    future_intro:
      "આગામી 10 વર્ષની અંતર્દશાઓ; નજીકના સમયના આયોજન માટે મહાદશા કરતાં વધુ સૂક્ષ્મ દૃષ્ટિ.",
    future_none: "આગામી 10 વર્ષની કોઈ દશા ઉપલબ્ધ નથી.",
    yogini_intro:
      "યોગિની દશા આઠ કાળવાળી દ્વિતીયક પદ્ધતિ છે, જેનો ઉપયોગ વિંશોત્તરી સાથે સમય-નિર્ધારણની પુષ્ટિ માટે થાય છે.",
    md_unavailable: "આ કુંડળી માટે મહાદશાનો ક્રમ ઉપલબ્ધ નથી.",
    lvl_maha: "મહાદશા",
    lvl_antar: "અંતર્દશા",
    lvl_pratyantar: "પ્રત્યંતર દશા",
    lvl_sookshma: "સૂક્ષ્મ દશા",
    lvl_prana: "પ્રાણ દશા",
    th_lord: "સ્વામી",
    th_start: "આરંભ",
    th_end: "સમાપ્તિ",
    th_duration: "અવધિ",
    years: "વર્ષ",
  },
  bn: {
    title_dasha: "দশা বিশ্লেষণ",
    subtitle_dasha: "বিংশোত্তরী দশার গভীর বিবরণ: অতীত, বর্তমান ও ভবিষ্যতের দশা",
    born: "জন্ম",
    at: "সময়",
    generated: "তৈরি",
    section_active: "এখন সক্রিয় দশার স্তর",
    section_predictions: "সক্রিয় উপদশাগুলোর ভবিষ্যফল",
    section_all_md: "সব 9টি মহাদশা (120 বছরের চক্র)",
    section_past: "বিগত 20 বছরের পর্যালোচনা",
    section_future: "আগামী 10 বছরের পূর্বাভাস",
    section_yogini: "যোগিনী দশা (সহায়ক পদ্ধতি)",
    active_intro: "এই মুহূর্তে এই পাঁচটি দশার স্তর একসঙ্গে চলছে। বাইরের মহাদশা মূল সুর ঠিক করে; ভেতরের প্রতিটি স্তর আরও সূক্ষ্মভাবে সময় নির্ধারণ করে।",
    active_unavailable: "এই কুণ্ডলীর জন্য সক্রিয় দশার স্তর পাওয়া যায়নি।",
    past_intro: "বিগত 20 বছরে যে মহাদশাগুলো পেরিয়ে এসেছে; পিছন ফিরে দেখার জন্য উপযোগী।",
    past_none: "এই কুণ্ডলীর জন্য বিগত 20 বছরের কোনো মহাদশা পাওয়া যায়নি।",
    future_intro: "আগামী 10 বছরের অন্তর্দশা; কাছের সময়ের পরিকল্পনায় মহাদশার চেয়ে সূক্ষ্মতর দৃষ্টি।",
    future_none: "আগামী 10 বছরের কোনো দশা পাওয়া যায়নি।",
    yogini_intro: "যোগিনী দশা 8টি পর্বের একটি সহায়ক পদ্ধতি, যা বিংশোত্তরীর সঙ্গে মিলিয়ে সময় নির্ধারণ যাচাই করতে কাজে লাগে।",
    md_unavailable: "এই কুণ্ডলীর জন্য মহাদশার ক্রম পাওয়া যায়নি।",
    lvl_maha: "মহাদশা",
    lvl_antar: "অন্তর্দশা",
    lvl_pratyantar: "প্রত্যন্তর দশা",
    lvl_sookshma: "সূক্ষ্ম দশা",
    lvl_prana: "প্রাণ দশা",
    th_lord: "অধিপতি",
    th_start: "শুরু",
    th_end: "শেষ",
    th_duration: "সময়কাল",
    years: "বছর",
  },
  pa: {
    title_dasha: "ਦਸ਼ਾ ਵਿਸ਼ਲੇਸ਼ਣ",
    subtitle_dasha: "ਵਿੰਸ਼ੋਤਰੀ ਦਸ਼ਾ ਦਾ ਡੂੰਘਾ ਵੇਰਵਾ: ਬੀਤੀਆਂ, ਮੌਜੂਦਾ ਅਤੇ ਆਉਣ ਵਾਲੀਆਂ ਦਸ਼ਾਵਾਂ",
    born: "ਜਨਮ",
    at: "ਸਮਾਂ",
    generated: "ਤਿਆਰ",
    section_active: "ਇਸ ਸਮੇਂ ਸਰਗਰਮ ਦਸ਼ਾ ਦੇ ਪੱਧਰ",
    section_predictions: "ਸਰਗਰਮ ਉਪ-ਦਸ਼ਾਵਾਂ ਦਾ ਭਵਿੱਖਫਲ",
    section_all_md: "ਸਾਰੀਆਂ 9 ਮਹਾਦਸ਼ਾਵਾਂ (120 ਸਾਲਾਂ ਦਾ ਚੱਕਰ)",
    section_past: "ਪਿਛਲੇ 20 ਸਾਲਾਂ ਦੀ ਸਮੀਖਿਆ",
    section_future: "ਅਗਲੇ 10 ਸਾਲਾਂ ਦੀ ਝਲਕ",
    section_yogini: "ਯੋਗਿਨੀ ਦਸ਼ਾ (ਸਹਾਇਕ ਪ੍ਰਣਾਲੀ)",
    active_intro: "ਇਸ ਸਮੇਂ ਦਸ਼ਾ ਦੇ ਇਹ ਪੰਜ ਪੱਧਰ ਇਕੱਠੇ ਚੱਲ ਰਹੇ ਹਨ। ਬਾਹਰਲੀ ਮਹਾਦਸ਼ਾ ਸਮੁੱਚਾ ਰੰਗ ਤੈਅ ਕਰਦੀ ਹੈ; ਹਰ ਅੰਦਰਲਾ ਪੱਧਰ ਸਮੇਂ ਨੂੰ ਹੋਰ ਬਰੀਕੀ ਨਾਲ ਦੱਸਦਾ ਹੈ।",
    active_unavailable: "ਇਸ ਕੁੰਡਲੀ ਲਈ ਸਰਗਰਮ ਦਸ਼ਾ ਦੇ ਪੱਧਰ ਉਪਲਬਧ ਨਹੀਂ ਹਨ।",
    past_intro: "ਪਿਛਲੇ 20 ਸਾਲਾਂ ਵਿੱਚ ਲੰਘ ਚੁੱਕੀਆਂ ਮਹਾਦਸ਼ਾਵਾਂ, ਪਿੱਛੇ ਮੁੜ ਕੇ ਦੇਖਣ ਲਈ ਲਾਭਦਾਇਕ।",
    past_none: "ਇਸ ਕੁੰਡਲੀ ਲਈ ਪਿਛਲੇ 20 ਸਾਲਾਂ ਦੀ ਕੋਈ ਮਹਾਦਸ਼ਾ ਉਪਲਬਧ ਨਹੀਂ ਹੈ।",
    future_intro: "ਅਗਲੇ 10 ਸਾਲਾਂ ਦੀਆਂ ਅੰਤਰਦਸ਼ਾਵਾਂ, ਨੇੜਲੇ ਸਮੇਂ ਦੀ ਯੋਜਨਾ ਲਈ ਮਹਾਦਸ਼ਾ ਨਾਲੋਂ ਵੱਧ ਬਰੀਕ ਨਜ਼ਰ।",
    future_none: "ਅਗਲੇ 10 ਸਾਲਾਂ ਦੀ ਕੋਈ ਦਸ਼ਾ ਉਪਲਬਧ ਨਹੀਂ ਹੈ।",
    yogini_intro: "ਯੋਗਿਨੀ ਦਸ਼ਾ 8 ਦੌਰਾਂ ਵਾਲੀ ਇੱਕ ਸਹਾਇਕ ਪ੍ਰਣਾਲੀ ਹੈ, ਜਿਸ ਨੂੰ ਵਿੰਸ਼ੋਤਰੀ ਦੇ ਨਾਲ ਸਮੇਂ ਦੀ ਪੁਸ਼ਟੀ ਲਈ ਵਰਤਿਆ ਜਾਂਦਾ ਹੈ।",
    md_unavailable: "ਇਸ ਕੁੰਡਲੀ ਲਈ ਮਹਾਦਸ਼ਾ ਦਾ ਕ੍ਰਮ ਉਪਲਬਧ ਨਹੀਂ ਹੈ।",
    lvl_maha: "ਮਹਾਦਸ਼ਾ",
    lvl_antar: "ਅੰਤਰਦਸ਼ਾ",
    lvl_pratyantar: "ਪ੍ਰਤਿਅੰਤਰ ਦਸ਼ਾ",
    lvl_sookshma: "ਸੂਖਮ ਦਸ਼ਾ",
    lvl_prana: "ਪ੍ਰਾਣ ਦਸ਼ਾ",
    th_lord: "ਸੁਆਮੀ",
    th_start: "ਸ਼ੁਰੂ",
    th_end: "ਅੰਤ",
    th_duration: "ਮਿਆਦ",
    years: "ਸਾਲ",
  },
};

/** Report-specific CSS, ported from the Go template's <style> block. */
const EXTRA_CSS = `
.cover h1 { font-size: 32pt; font-weight: 700; letter-spacing: 1pt; margin: 0 0 4mm; }
.cover .subtitle { color: var(--brand-secondary); font-size: 14pt; margin-bottom: 14mm; font-style: italic; }
.cover .subject { font-size: 18pt; margin-bottom: 4mm; font-weight: 600; }
.section { page-break-before: always; margin-top: 4mm; }
.section.first { page-break-before: auto; }
.stack-row {
  display: flex; justify-content: space-between; align-items: baseline;
  padding: 3mm 4mm; margin: 2mm 0; background: #f5f7fa;
  border-left: 4px solid var(--brand-primary);
}
.stack-row.level-1 { background: #e0f2fe; border-left-color: #0369a1; }
.stack-row.level-2 { background: #ecfccb; border-left-color: #65a30d; }
.stack-row.level-3 { background: #fef9c3; border-left-color: #ca8a04; }
.stack-row.level-4 { background: #fed7aa; border-left-color: #ea580c; }
.stack-row.level-5 { background: #fecaca; border-left-color: #dc2626; }
.stack-row .level-label { font-weight: 600; width: 40mm; padding-right: 3mm; flex-shrink: 0; }
.stack-row .lord-name { font-weight: 700; font-size: 12pt; flex: 1; }
.stack-row .dates { color: var(--brand-secondary); font-size: 10pt; text-align: right; }
.prediction-block {
  margin: 4mm 0; padding: 4mm 5mm; background: #f0fdf4;
  border-left: 4px solid #16a34a; page-break-inside: avoid;
}
.prediction-block .lord-line { font-size: 13pt; font-weight: 700; color: var(--brand-primary); margin-bottom: 2mm; }
.timeline-block {
  margin: 3mm 0; padding: 3mm 4mm; background: #fafafa;
  border-left: 3px solid var(--brand-secondary); page-break-inside: avoid;
}
.timeline-block.current { background: #f0fdf4; border-left-color: #16a34a; }
.timeline-block .header { display: flex; justify-content: space-between; align-items: baseline; }
.timeline-block .lord { font-weight: 700; font-size: 12pt; color: var(--brand-primary); }
.timeline-block .dates { color: var(--brand-secondary); font-size: 10pt; }
.timeline-block .body { margin-top: 1mm; font-size: 10pt; }
.empty-list { margin: 3mm 0; color: var(--brand-secondary); font-style: italic; }
`;

/**
 * Resolve a period's lord name for the locale: the API's LordLocal when present
 * (any non-en locale), else LordHI for hi/mr, the engine's native planet /
 * Yogini name for te/ta/kn/ml/gu (older API builds sent only Lord + LordHI).
 */
function periodLord(period: DashaPeriodView | undefined, locale: string): string {
  if (!period) return "";
  if (period.LordLocal) return period.LordLocal;
  return lordLabel(locale, period.Lord, period.LordHI);
}

/** One row of the active 5-level stack. */
function stackRow(
  level: number,
  label: string,
  period: DashaPeriodView | undefined,
  locale: string,
): string {
  return `<div class="stack-row level-${level}">
  <span class="level-label">${esc(label)}</span>
  <span class="lord-name">${esc(periodLord(period, locale))}</span>
  <span class="dates">${esc(period?.StartDate)} → ${esc(period?.EndDate)}</span>
</div>`;
}

/** A Mahadasha/Yogini period table (Lord / Start / End / Duration). */
function periodTable(
  rows: DashaPeriodView[],
  locale: string,
  label: (key: string) => string,
): string {
  const body = rows
    .map(
      (p) => `<tr>
  <td>${esc(periodLord(p, locale))}</td>
  <td>${esc(p.StartDate)}</td>
  <td>${esc(p.EndDate)}</td>
  <td>${esc(p.DurationY ?? 0)} ${esc(label("years"))}</td>
</tr>`,
    )
    .join("\n");
  return `<table>
  <thead>
    <tr>
      <th>${esc(label("th_lord"))}</th>
      <th>${esc(label("th_start"))}</th>
      <th>${esc(label("th_end"))}</th>
      <th>${esc(label("th_duration"))}</th>
    </tr>
  </thead>
  <tbody>
${body}
  </tbody>
</table>`;
}

/** A timeline block list (Past Review / Future Preview). */
function timelineBlocks(rows: DashaPeriodView[], locale: string): string {
  return rows
    .map((p) => {
      const bodyHtml = p.Body ? `<div class="body">${esc(p.Body)}</div>` : "";
      return `<div class="timeline-block">
  <div class="header">
    <span class="lord">${esc(periodLord(p, locale))}</span>
    <span class="dates">${esc(p.StartDate)} → ${esc(p.EndDate)}</span>
  </div>
  ${bodyHtml}
</div>`;
    })
    .join("\n");
}

/**
 * Render the Dasha Analysis report as a complete, self-contained HTML document
 * ready to convert to PDF.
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

export function renderDashaAnalysisHtml(
  data: DashaAnalysisData,
  branding?: Branding,
): string {
  data = withoutNullItems({ ...data, Locale: safeLocale(data.Locale) });
  const locale =
    data.Locale && own(LABELS, data.Locale) ? data.Locale : "en";
  const label = makeLabeler(LABELS, locale);
  const b = resolveBranding(data.Branding, branding);
  const subject = data.Subject ?? {};
  const active = data.ActivePath ?? undefined;

  // --- Cover ---
  const generatedLine = data.GeneratedAt
    ? `<div class="generated">${esc(label("generated"))} ${esc(formatGenerated(data.GeneratedAt))}</div>`
    : "";
  const cover = `<section class="cover">
${coverBrandingHtml(b)}
  <h1>${esc(label("title_dasha"))}</h1>
  <div class="subtitle">${esc(label("subtitle_dasha"))}</div>
  <div class="subject">${esc(subject.Name)}</div>
  <div class="meta">
    ${esc(label("born"))} ${esc(subject.BirthDate)} ${esc(label("at"))} ${esc(subject.BirthTime)}<br>
    ${esc(subject.BirthPlace)}
  </div>
  ${generatedLine}
</section>`;

  // --- Section 1: Active Stack ---
  let activeSection: string;
  if (active) {
    activeSection = `<section class="section first">
  <h2>${esc(label("section_active"))}</h2>
  <p>${esc(label("active_intro"))}</p>
${stackRow(1, label("lvl_maha"), active.Maha, locale)}
${stackRow(2, label("lvl_antar"), active.Antar, locale)}
${stackRow(3, label("lvl_pratyantar"), active.Pratyantar, locale)}
${stackRow(4, label("lvl_sookshma"), active.Sookshma, locale)}
${stackRow(5, label("lvl_prana"), active.Prana, locale)}
</section>`;
  } else {
    activeSection = `<section class="section first">
  <h2>${esc(label("section_active"))}</h2>
  <p class="empty-list">${esc(label("active_unavailable"))}</p>
</section>`;
  }

  // --- Section 2: Predictions (only when an active path exists) ---
  let predictionsSection = "";
  if (active) {
    const blocks: string[] = [];
    if (active.MahaBody) {
      blocks.push(`<div class="prediction-block">
  <div class="lord-line">${esc(label("lvl_maha"))}: ${esc(periodLord(active.Maha, locale))}</div>
  <p>${esc(active.MahaBody)}</p>
</div>`);
    }
    if (active.AntarBody) {
      blocks.push(`<div class="prediction-block">
  <div class="lord-line">${esc(label("lvl_antar"))}: ${esc(periodLord(active.Antar, locale))}</div>
  <p>${esc(active.AntarBody)}</p>
</div>`);
    }
    predictionsSection = `<section class="section">
  <h2>${esc(label("section_predictions"))}</h2>
${blocks.join("\n")}
</section>`;
  }

  // --- Section 3: All Mahadashas ---
  const allMd = Array.isArray(data.AllMahadashas) ? data.AllMahadashas : [];
  const allMdSection = `<section class="section">
  <h2>${esc(label("section_all_md"))}</h2>
  ${
    allMd.length
      ? periodTable(allMd, locale, label)
      : `<p class="empty-list">${esc(label("md_unavailable"))}</p>`
  }
</section>`;

  // --- Section 4: Past Review ---
  const past = Array.isArray(data.PastReview) ? data.PastReview : [];
  const pastSection = `<section class="section">
  <h2>${esc(label("section_past"))}</h2>
  ${
    past.length
      ? `<p>${esc(label("past_intro"))}</p>\n${timelineBlocks(past, locale)}`
      : `<p class="empty-list">${esc(label("past_none"))}</p>`
  }
</section>`;

  // --- Section 5: Future Preview ---
  const future = Array.isArray(data.FuturePreview) ? data.FuturePreview : [];
  const futureSection = `<section class="section">
  <h2>${esc(label("section_future"))}</h2>
  ${
    future.length
      ? `<p>${esc(label("future_intro"))}</p>\n${timelineBlocks(future, locale)}`
      : `<p class="empty-list">${esc(label("future_none"))}</p>`
  }
</section>`;

  // --- Section 6: Yogini (only when non-empty) ---
  const yogini = Array.isArray(data.YoginiDashas) ? data.YoginiDashas : [];
  const yoginiSection = yogini.length
    ? `<section class="section">
  <h2>${esc(label("section_yogini"))}</h2>
  <p>${esc(label("yogini_intro"))}</p>
${periodTable(yogini, locale, label)}
</section>`
    : "";

  const bodyHtml = [
    cover,
    activeSection,
    predictionsSection,
    allMdSection,
    pastSection,
    futureSection,
    yoginiSection,
  ]
    .filter((s) => s !== "")
    .join("\n");

  return layoutDocument({
    lang: locale,
    title: `${label("title_dasha")} — ${subject.Name ?? ""}`,
    branding: b,
    bodyHtml,
    extraCss: EXTRA_CSS,
  });
}
