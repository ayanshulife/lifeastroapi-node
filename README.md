# lifeastroapi

Official **Node.js / TypeScript SDK** for [LifeAstroAPI](https://lifeastroapi.com) — a REST
[astrology API](https://lifeastroapi.com/apis/) for Vedic astrology, panchang, Hindu festivals,
kundli, muhurat and Western charts, with location-aware calculations and pay-per-call billing.
Free tier: 1,500 credits a month, no card — [get a key](https://lifeastroapi.com/signup/).

- ✅ **All 333 endpoints**, fully typed, across 23 namespaces — panchang, charts, dashas,
  matchmaking, transits, horoscopes, numerology, tarot, muhurta, reports, narratives,
  and a complete Western (tropical) module.
- ✅ **Zero runtime dependencies** — uses the platform `fetch` (Node 18+, Bun, Deno,
  and edge / serverless runtimes). Server-side by design — see [Authentication](#authentication).
- ✅ **ESM + CommonJS** with bundled `.d.ts` types.
- ✅ Typed errors, automatic retries (429/5xx) with `Retry-After`, timeouts, and a
  generic escape hatch for any endpoint.
- ✅ **Branded PDF reports** (optional) — turn report JSON into white-label,
  print-ready kundli / matchmaking / numerology / horoscope PDFs. Rendering needs
  Puppeteer (a headless Chrome), installed separately — see
  [Branded PDF reports](#branded-pdf-reports).
- ✅ **React Native and Expo**: the same client, and report PDFs printed on the
  device from `lifeastroapi/pdf-html` — see [React Native and Expo](#react-native-and-expo).

```bash
npm install lifeastroapi
```

Get an API key at **https://lifeastroapi.com/dashboard/keys**.

## Quick start

The example uses `import` and top-level `await`: save it as a `.mjs` file, or set `"type": "module"` in your
`package.json`.

```ts
import { LifeAstro } from "lifeastroapi";

const client = new LifeAstro({ apiKey: "dv_live_..." });
// or: new LifeAstro({ apiKey: process.env.LIFEASTRO_API_KEY })
// or just: new LifeAstro("dv_live_...")

// Today's panchang for a location
const tithi = await client.panchang.tithi({
  lat: 28.6139,
  lon: 77.209,
  tz: "Asia/Kolkata",
});

// A Vedic birth chart
const planets = await client.chart.planets({
  date: "1990-01-15",
  time: "10:30",
  tz: "Asia/Kolkata",
  lat: 19.076,
  lon: 72.8777,
});

// Kundli matchmaking score
const match = await client.milan.ashtakootaTotal({
  boy:  { date: "1988-05-04", time: "06:15", tz: "Asia/Kolkata", lat: 28.61, lon: 77.20 },
  girl: { date: "1992-03-20", time: "21:40", tz: "Asia/Kolkata", lat: 19.07, lon: 72.87 },
});
```

> CommonJS works too: `const { LifeAstro } = require("lifeastroapi");`

## Examples

- [**Hindu calendar for any city**](examples/hindu-calendar/) — today's panchang, the month's festivals with the window that decided each date, the next Ekadashis with parana, and an HTML month grid. `npm start -- --city Toronto`.

## Authentication

Your API key (`dv_live_…`) authenticates every request and is sent as a
`Authorization: Bearer …` header. Provide it in any of three ways:

```ts
new LifeAstro({ apiKey: "dv_live_..." });   // 1. explicit (recommended)
new LifeAstro("dv_live_...");                // 2. shorthand
new LifeAstro();                             // 3. reads process.env.LIFEASTRO_API_KEY
```

If no key is found (neither argument nor env var), the constructor throws a clear
error. Get a key at **https://lifeastroapi.com/dashboard/keys**.

> ### 🔒 Keep your key secret — use the SDK server-side
> A `dv_live_…` key carries your account's **full billing access**. Use this SDK from a
> **server, serverless function, or edge runtime** — and load the key from an environment
> variable / secrets manager, never hard-coded. **Do not embed the key in browser, mobile,
> desktop, or any client-side code**, where end users could extract it and run up your bill.
> For client apps, call LifeAstroAPI from your own backend and forward the results.
>
> (Need PDFs in a browser or a mobile app? The dependency-free `render*Html` functions of
> `lifeastroapi/pdf-html` take **no key** and are safe to run anywhere — see
> [React Native and Expo](#react-native-and-expo).)

## Configuration

```ts
const client = new LifeAstro({
  apiKey: "dv_live_...",          // or set LIFEASTRO_API_KEY
  baseUrl: "https://api.lifeastroapi.com", // override for local dev (http://localhost:8080)
  timeoutMs: 30_000,              // per-request timeout (default 30s)
  maxRetries: 2,                  // retries on 429 / 5xx / network (default 2)
  defaultHeaders: {},             // extra headers on every request
  fetch: myFetch,                 // inject a custom fetch (older runtimes / proxies / tests)
});
```

## Input shapes

Most methods accept one of a few ergonomic input objects. The SDK maps these to the
exact wire parameters the API expects (`birth.lat`, `boy.date`, `start_date`, …) for you.

| Shape | Used by | Example fields |
|-------|---------|----------------|
| **Moment** | `panchang.*`, `muhurta.*` (single date), `prashna.*`, `narrative.prashna` | `{ lat, lon, tz, date?, time? }` |
| **Instant** | `transit.positions`, `transit.doubleTransit`, `meta.ayanamsas` | `{ date?, time?, tz? }` |
| **Birth** | `chart.*`, `dasha.*`, `numerology`, narratives, reports | `{ date, time, tz, lat, lon }` |
| **Boy/Girl** | `milan.*`, `reports.matchMaking` | `{ boy: Birth, girl: Birth }` |
| **Two-person** | `western.synastry.*`, `western.composite.*` | `{ personA: Birth, personB: Birth }` |
| **Rashi** | `horoscope.*` | `{ rashi: "aries", date?, lang? }` |
| **Date range** | `eclipses.*`, `western.ingresses` | `{ startDate, endDate }` |
| **Muhurta (search)** | `muhurta.bestTime` | `{ lat, lon, tz, startDate, endDate, purpose?, topN?, birthDate?, direction? }` |
| **Natal + window** | `transit.sadeSatiWindows`, `transit.windows` (`birth` optional) | `{ birth: Birth, from?, tz? }` |
| **Natal + transit** | `transit.tarabala`, `transit.vedha`, `transit.smallPanoti`, `ashtakavarga.kaksha`, `ashtakavarga.transitScore`, `western.transits.toNatal`, `narrative.transitPhal`, `narrative.dashaPhal`, `narrative.transitDouble`, `narrative.sadeSatiStatus` / `Phase` / `History` | `{ birth: Birth, date, time, tz }` |

**Dates.** The API requires a `date` on every moment endpoint — it has no "today"
default. Where a shape marks `date?` optional, the SDK sends today's date in the `tz`
you gave. The per-purpose muhurta methods (`muhurta.vivah`, `grahaPravesh`, …) score
**one** date per call; to search a range for the best dates use `muhurta.bestTime`.

**Personalised horoscopes** (`narrative.horoscopeDailyByLagna`, `…ByMoon`, `…Tamil`,
`horoscopeWeeklyBy…`) take the **birth** chart as their input; pass `onDate`
(`YYYY-MM-DD`) to read a day other than today.

Vedic endpoints also accept optional calculation settings: `ayanamsa`
(`"lahiri"` default, `"krishnamurti"`, `"raman"`, …) and `houseSystem`.

```ts
await client.chart.planets({ ...birth, ayanamsa: "krishnamurti", houseSystem: "placidus" });
```

**Data endpoints** (`chart.kundliFacts`, `chart.yogas`, `chart.doshas`, `chart.sensitivity`,
`transit.sadeSatiWindows`, `transit.windows`, `remedies.forGraha`, `milan.overlay`,
`milan.summary`) return ids and numbers, no prose: planet ids `sun` … `ketu`, `sign_index`
0-based (0 = Aries), `house` 1-based whole-sign from the lagna, nakshatra index 0-based
(0 = Ashwini), every instant as `*_local` (RFC 3339) plus `*_jd` (Julian Day, UT), and a
`skipped` object naming anything that could not be computed. Map ids to names in your app
(`chart.kundliFacts` and `milan.summary` also take `lang`: term fields such as avastha
names and koota details follow it).

```ts
const facts = await client.chart.kundliFacts({ ...birth, include: "all" });
const sadeSati = await client.transit.sadeSatiWindows({ birth, years: 30 });
const match = await client.milan.summary({ boy: birth, girl: { date: "1992-03-20", time: "08:15", tz: "Asia/Kolkata", lat: 28.6139, lon: 77.209 } });
```

## Languages

Every Vedic method whose response carries names or text takes an optional `lang`.
The same fields come back in that language; ids, dates, numbers and explicit
`*_en` / `*_hi` fields do not change.

```ts
const day = await client.panchang.basic({
  lat: 19.076, lon: 72.8777, tz: "Asia/Kolkata", date: "2027-01-15",
  lang: "gu",
});
// tithi, nakshatra, yoga, karana and vara names are in Gujarati

const chart = await client.chart.planets({
  date: "1990-01-15", time: "10:30", tz: "Asia/Kolkata", lat: 19.076, lon: 72.8777,
  lang: "ta",
});
```

| `lang` | Language | Coverage |
|--------|----------|----------|
| `en` | English (default) | complete |
| `hi` | Hindi | complete |
| `mr` | Marathi | complete |
| `te` | Telugu | complete |
| `ta` | Tamil | complete |
| `kn` | Kannada | complete |
| `ml` | Malayalam | complete |
| `gu` | Gujarati | complete |
| `bn` | Bengali | complete |
| `pa` | Punjabi | complete |

- **Where it works:** `panchang`, `calendar`, `festivals`, `eclipses`, `planetMoments`,
  `transit`, `milan`, `muhurta`, `chart`, `prashna`, `numerology`, `dasha`, `varshaphal`,
  `ashtakavarga`, `lalkitab`, `horoscope`, `reports`, `narrative` and `remedies`.
  The `Locale` type lists the values. `festivals.*`, `panchang.monthly` and some
  `remedies.*` methods also still accept the older `locale` input; `lang` wins when
  both are given.
- **Methods without `lang`:** those that return only times, numbers or ids, such as
  `panchang.rahuKaal`, `panchang.sunriseSunset`, `chart.yogas`, `chart.doshas`,
  `transit.windows` and `milan.overlay`. There is nothing in them to translate.
- **English only:** `western.*`, `tarot.*`, `geo.*` and `meta.*`. The
  `western.narrative.*` methods take `lang` for `en`, `hi` and `mr`.
- **Stable keys under a language.** Muhurta `factors[]` items carry an English `id`
  (`Tithi`, `RahuKaal`, …) next to the localized `name`, so match on `id`. Muhurta
  `result.prohibited_by` lists the classical prohibitions that apply as English ids
  (`Bhadra`, `GuruShukraAsta`, `AdhikaMasa`, …); when it is not empty, `grade` is
  `inauspicious` and `is_acceptable` is false.
  `panchang.panchaka` returns `avoidance` (ids, comma-separated) and `avoidance_text`
  (the same list as reader text in `lang`).

## Namespaces

`client.<namespace>.<method>(input)` — every method returns the response payload.

| Namespace | What it covers |
|-----------|----------------|
| `panchang` | tithi, nakshatra, yoga, karana, vara, sunrise/sunset, rahu-kaal, choghadiya, hora, muhurtas, monthly calendar, composite `basic`/`advanced` |
| `chart` | planets, ascendant, houses, divisional (D1–D60), dignity, aspects, shadbala, ashtakvarga, avakhada, KP (sub lords, ruling planets, significators, 4-step chain), astro-details; Jaimini `arudhaPadas`, `upapada`, `argala`; data bundles `kundliFacts`, `yogas`, `doshas`, birth-time `sensitivity` |
| `dasha` | full + current Vimshottari (5-level drill-down), Yogini, Char and Ashtottari (`ashtottari`, `ashtottariCurrent`) |
| `milan` | Ashtakoota (total / full / per-koota), mangal/nadi/shani dosha, navamsa & dasha compatibility (`dashaSync` with an aligned MD/AD `timeline` and `marriageWindows`), chart `overlay`, one-call `summary` |
| `transit` | positions, sade-sati, ashtakavarga, tarabala, vedha, double-transit, small-panoti; dated `sadeSatiWindows` and per-planet sign `windows` |
| `horoscope` | daily / weekly / monthly by rashi |
| `numerology` | driver, conductor, soul, personality, destiny, full, advanced, challenges, personalPeriods |
| `muhurta` | score a moment: vivah, naamkaran, griha-pravesh, vyapar, yatra, vahan, bhoomi-pujan, upanayan, annaprashan, vidyarambh, karnavedha; best-time windows in a date range; tara/chandra bala, … |
| `varshaphal` | annual chart, lord, muntha, mudda-dasha, harsha-bala, tajika yogas |
| `prashna` | horary answer, chart, arudha, significators, KP horary (1–249) |
| `eclipses` | solar / lunar / all (date range, optional visibility) |
| `calendar` | Hindu month, ritu, samvatsara, adhik-maas |
| `festivals` | full Hindu festival calendar by month / on a date — location-aware, `lang`, `monthSystem` (amanta/purnimanta); `panchang.monthly({ include: "sheet" })` returns a complete printable calendar page |
| `planetMoments` | retrograde windows, ingress, combustion window, speed |
| `ashtakavarga` | sarva, bhinna (per planet), kaksha, transit-score |
| `geo` | place search, reverse geocode, timezone, place by id |
| `tarot` | cards, single card, daily, spread, yes/no |
| `reports` | kundli (lite/detailed/brihad), match-making, mangal-dosha, sade-sati, varshaphal, numerology, horoscopes |
| `narrative` | authored Vedic interpretations (lagna, planets, yogas, doshas, dasha-phal, transit-phal, prashna, outlooks, …) in all ten languages (see [Languages](#languages)) |
| `remedies` | remedies by rule id; `forGraha` (by graha and reason); mantra / pooja / vrat / daan / rudraksha / yantra detail; Lal Kitab remedies |
| `lalkitab` | Lal Kitab chart and dasha |
| `meta` | free catalogs: `endpoints` (credit cost of every route), `ayanamsas`, `vedicYogas`, `vedicDoshas`, `vedicLocales`, `version` |
| `western` | full tropical module (see below) |

### Western (tropical)

Nested under `client.western.*`:

```ts
await client.western.natal.chart({ date, time, tz, lat, lon, houseSystem: "placidus" });
await client.western.synastry.score({ personA, personB });
await client.western.transits.toNatal({ birth, date: "2026-06-16", time: "12:00", tz: "UTC" });
await client.western.returns.solar({ date, time, tz, lat, lon, returnYear: 2026 });
await client.western.profections.annual({ birthDate: "1990-01-15", ascSign: "capricorn" });
```

Sub-namespaces: `natal`, `horoscope`, `synastry`, `composite`, `davison`, `transits`,
`progressions`, `solarArc`, `returns`, `dignities`, `profections`, `zodiacalReleasing`,
`primaryDirections`, `interpretation`, `narrative`, `heliocentric`, `astrocartography`,
`eclipses`, `lunar`, `compatibility`, plus `firdaria`, `ingresses`, `retrogradeWindow`.

## Error handling

Every non-2xx response throws a typed error carrying the API's `code`, HTTP `status`,
and `request_id`:

```ts
import { LifeAstro, PaymentRequiredError, RateLimitError, LifeAstroError } from "lifeastroapi";

try {
  await client.chart.planets(birth);
} catch (err) {
  if (err instanceof PaymentRequiredError) {
    // 402 — out of credits / trial exhausted
  } else if (err instanceof RateLimitError) {
    // retryAfter is undefined when the response carries no Retry-After (a daily limit, for example)
    console.log(err.retryAfter === undefined ? "rate limited" : `retry after ${err.retryAfter}s`);
  } else if (err instanceof LifeAstroError) {
    console.error(err.code, err.status, err.message, err.requestId);
  }
}
```

Error classes: `BadRequestError` (400), `AuthenticationError` (401),
`PaymentRequiredError` (402), `PermissionError` (403), `NotFoundError` (404),
`RateLimitError` (429), `ServerError` (5xx), `LifeAstroConnectionError` (network/timeout).
All extend `LifeAstroError`.

A response that is not JSON (an HTML page from a proxy or firewall in between, for example) throws the error class
for its status with code `non_json_response`; the message carries the HTTP status and the start of the body.

## Typing the response

The API returns each payload directly as JSON (there is no `{ data, meta }` wrapper),
and the SDK hands it back typed `unknown` by default. Narrow it with a type parameter:

```ts
interface TithiData { number: number; name_en: string; paksha: string }
const t = await client.panchang.tithi<TithiData>({ lat, lon, tz });
```

## Escape hatch

Call any `/v1/*` endpoint directly — useful for brand-new endpoints not yet wrapped:

```ts
const data = await client.request("/v1/panchang/tithi", { lat: 28.61, lon: 77.20, tz: "Asia/Kolkata" });
// client.get(...) is an alias
```

## Per-call options

```ts
const controller = new AbortController();
await client.chart.planets(birth, { signal: controller.signal, timeoutMs: 5000 });
```

## Credits, rate limit and request id

Every response carries your credit balance, your plan's rate limit and a request id in its
headers. `onResponse` hands them to you, for every call (client option) or for one call:

```ts
const client = new LifeAstro({
  onResponse: (info) => {
    if (info.creditsRemaining !== undefined && info.creditsRemaining < 5_000) {
      console.warn(`LifeAstroAPI credits low: ${info.creditsRemaining}`);
    }
  },
});

await client.panchang.basic({ lat: 19.076, lon: 72.8777, tz: "Asia/Kolkata" }, {
  onResponse: (info) => console.log(info.requestId, info.rateLimit?.remaining),
});
```

| Field | From header | Meaning |
|---|---|---|
| `status` | | HTTP status |
| `path` | | Endpoint path, e.g. `/v1/panchang/basic` |
| `requestId` | `X-Request-ID` | Quote it to support |
| `creditsRemaining` | `X-Credits-Remaining` | Balance after the call; unchanged after a failed call (failed calls are free). Absent on the free tier, whose allowance is daily/monthly rather than a balance |
| `rateLimit` | `X-RateLimit-*` | `{ limit, remaining, resetAt }` per minute for your plan |
| `cache` | `X-Cache` | `HIT` when the API answered from its cache (billed the same) |
| `language` | `Content-Language` | Language of the answer |

The hook runs once per call with the final response, success or error (not for retried attempts
or network failures). An exception thrown inside it is ignored, so logging can never break a call.

## Branded PDF reports

The `lifeastroapi/pdf` subpath turns the JSON from `client.reports.*` into
**branded, print-ready PDFs** — cover page, charts, planet and dasha tables,
narrative sections — white-labelled with your logo, colours, footer and optional
watermark.

The API itself returns **JSON only**. The PDF is built on **your** server, by this
SDK. That keeps your branding and your customers' reports on your side, and it is
why PDF rendering has requirements the rest of the SDK does not.

### Two layers

| Layer | Functions | Needs |
|---|---|---|
| **HTML** | `render*Html(data, branding?)` | Nothing. Pure string functions with zero dependencies; run on Node, serverless, edge or in a browser. |
| **PDF** | `*Pdf(data, opts?)`, `htmlToPdf(html, opts?)` | A headless Chromium, driven through **Puppeteer** (see below). |

If you only call the API, or only need HTML, you can ignore everything about
Puppeteer below — it is never loaded.

### What you need for PDFs

Puppeteer is an **optional peer dependency**: it is not installed with
`lifeastroapi`, and is imported only when you call a `*Pdf` function or `htmlToPdf`.
Pick one of these setups.

| Setup | Install | Disk | When to use |
|---|---|---|---|
| **Puppeteer** (simplest) | `npm install puppeteer` | roughly 400–500 MB — it downloads its own Chrome | A normal server, VM or container. |
| **puppeteer-core + your own Chrome** | `npm install puppeteer-core` | roughly 10–20 MB, plus the Chrome/Chromium you already have | Chrome is already on the machine, or you install it from your OS package manager. |
| **Serverless** | `npm install puppeteer-core @sparticuz/chromium` | sized to fit a Lambda layer | AWS Lambda, Vercel functions and similar. |

Also plan for:

- **Memory.** Each render runs a Chromium page; allow a few hundred MB of RAM for
  the browser. Reuse one browser across requests rather than launching one per PDF
  (see [Performance](#performance)).
- **Fonts.** See [Fonts](#fonts) — without the right fonts, Hindi and other Indic
  text prints as empty boxes.
- **Puppeteer 24 or newer** is recommended. The page footer uses a CSS page-margin
  box, which needs Chromium 131+; with an older browser the PDF still renders but
  the footer line is not printed.
- **Not available** on runtimes that cannot run a browser (Cloudflare Workers, the
  browser itself). Use the HTML layer there and convert elsewhere.

Calling a `*Pdf` function without Puppeteer installed throws a clear error telling
you to install it or pass your own.

### Quick start

```bash
npm install lifeastroapi puppeteer
```

```ts
import { LifeAstro } from "lifeastroapi";
import { kundliDetailedPdf } from "lifeastroapi/pdf";
import { writeFileSync } from "node:fs";

const client = new LifeAstro({ apiKey: process.env.LIFEASTRO_API_KEY });

// 1. Fetch the report JSON
const report = await client.reports.kundliDetailed({
  date: "1990-01-15", time: "10:30", tz: "Asia/Kolkata", lat: 19.076, lon: 72.8777,
  name: "Arjun Mehta", place: "Mumbai, India", lang: "hi",
});

// 2. Render a branded PDF in one call
const pdf = await kundliDetailedPdf(report, {
  branding: {
    companyName: "Acme Astro",
    logoUrl: "https://cdn.acme.com/logo.png", // or a data: URI
    primaryColor: "#6b21a8",
    secondaryColor: "#9333ea",
    footerText: "© Acme Astro — astrology for everyone",
    watermarkText: "SAMPLE", // optional diagonal watermark
  },
});
writeFileSync("kundli.pdf", pdf);
```

### Available reports

Each report has a `render*Html` and a `*Pdf` form:

| Report | API method | HTML | PDF |
|---|---|---|---|
| Kundli (lite) | `reports.kundliLite` | `renderKundliLiteHtml` | `kundliLitePdf` |
| Kundli (detailed) | `reports.kundliDetailed` | `renderKundliDetailedHtml` | `kundliDetailedPdf` |
| Brihad Kundli | `reports.kundliBrihad` | `renderKundliBrihadHtml` | `kundliBrihadPdf` |
| Match-making | `reports.matchMaking` | `renderMatchMakingHtml` | `matchMakingPdf` |
| Mangal Dosha | `reports.mangalDosha` | `renderMangalDoshaHtml` | `mangalDoshaPdf` |
| Dasha analysis | `reports.dashaAnalysis` | `renderDashaAnalysisHtml` | `dashaAnalysisPdf` |
| Numerology | `reports.numerology` | `renderNumerologyHtml` | `numerologyPdf` |
| Sade Sati | `reports.sadeSati` | `renderSadeSatiHtml` | `sadeSatiPdf` |
| Varshaphal | `reports.varshaphal` | `renderVarshaphalHtml` | `varshaphalPdf` |
| Horoscope (daily / weekly / monthly) | `reports.horoscopeDaily` … | `renderHoroscopeHtml` | `horoscopePdf` |

All render in `en`, `hi`, `mr`, `te`, `ta`, `kn`, `ml`, `gu` and `bn` — pass `lang` when you
request the report. Each script needs its Noto font on the machine that renders the
PDF (see [Fonts](#fonts)).

**Brihad Kundli** is the large one (well over 100 pages). `kundliBrihadPdf` renders
it twice so the table of contents shows real page numbers, adds a running header
and footer, and writes PDF bookmarks. It is the slowest report to produce — give it
a generous timeout and render it in a background job rather than inside a web
request. The page numbers in the table of contents are read from the PDF itself, so
nothing else needs to be installed for them.

### Names and places on the cover

Pass `name` and `place` (or `boyName` / `girlName` / `boyPlace` / `girlPlace` for
match-making) when you request the report. Without them the cover reads "Subject" /
"Boy" / "Girl" and shows the birth coordinates.

```ts
const report = await client.reports.matchMaking({
  boy, girl, boyName: "Arjun", girlName: "Asha", boyPlace: "Mumbai", girlPlace: "Delhi",
});
```

`place` is display text only — the chart is always computed from `lat` / `lon`.

### Branding

| Field | Effect |
|---|---|
| `companyName` | Shown on the cover, and in the Brihad running header. |
| `logoUrl` | Cover logo. `http(s)` or `data:image/...`. A relative URL works in the HTML only: a PDF has no base URL. |
| `primaryColor` / `secondaryColor` | Headings, table headers, accents, in Brihad too. A colour too pale to read prints as a darker shade. |
| `footerText` | Line printed in the bottom margin of every page. |
| `watermarkText` | Optional diagonal watermark on every page. |

**Precedence:** the `branding` you pass overrides the per-account branding embedded
in the report JSON, which falls back to neutral defaults.

### Performance

Launching Chromium for every PDF is slow. On a server, launch one browser and
reuse it — the SDK will not close a browser you pass in:

```ts
import puppeteer from "puppeteer";
const browser = await puppeteer.launch();
const pdf = await kundliDetailedPdf(report, { branding, browser });
// ... reuse `browser` for later requests; call browser.close() on shutdown
```

### Your own Chrome (`puppeteer-core`)

```ts
import puppeteer from "puppeteer-core";
const browser = await puppeteer.launch({
  executablePath: "/usr/bin/chromium", // macOS: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
});
const pdf = await kundliLitePdf(report, { browser });
```

Or let the SDK launch it: `kundliLitePdf(report, { puppeteer, launchOptions: { executablePath } })`.

### Serverless (AWS Lambda and similar)

```ts
import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";
const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(),
  args: chromium.args,
});
const pdf = await horoscopePdf(report, { browser });
```

Serverless Chromium images ship without Indic fonts — bundle the Noto fonts you
need with your function (see [Fonts](#fonts)).

### Docker / Linux servers

A minimal image that can render every report, including Hindi:

```dockerfile
FROM node:22-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
      chromium fonts-noto-core fonts-noto-extra \
    && rm -rf /var/lib/apt/lists/*
ENV PUPPETEER_SKIP_DOWNLOAD=true
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
```

with `puppeteer.launch({ executablePath: "/usr/bin/chromium", args: ["--no-sandbox"] })`.
`--no-sandbox` is needed when the container runs as root; prefer running as a
non-root user and keeping the sandbox.

### Fonts

The templates ask for the Noto Sans families. Chromium does **not** bundle fonts, so
the machine that renders the PDF must have fonts covering the scripts you use.
Without them, Devanagari and other Indic text prints as empty boxes.

- Debian / Ubuntu: `apt install fonts-noto-core` (add `fonts-noto-extra` for the
  full set of Indic scripts)
- macOS and Windows desktops already include Devanagari fonts.

### Without Puppeteer

Bring your own renderer, or run where a browser is not available — the HTML layer
has no dependencies:

```ts
import { renderMatchMakingHtml } from "lifeastroapi/pdf-html"; // or "lifeastroapi/pdf"
const html = renderMatchMakingHtml(matchReport, { primaryColor: "#b91c1c" });
// → your own Puppeteer/Playwright, Gotenberg, a print service, or the browser's Print dialog
```

The HTML is a complete, self-contained document with print CSS (A4, page margins,
footer), so any Chromium-based converter gives the same layout. The Brihad table of
contents, running header and bookmarks are added by `kundliBrihadPdf` and are not
part of the plain HTML.

`lifeastroapi/pdf-html` has only the HTML renderers and branding helpers: no Puppeteer
and no Node code, so it bundles for browsers, edge runtimes and React Native.

### `htmlToPdf` options

All `*Pdf` functions accept these alongside `branding`:

| Option | Default | Meaning |
|---|---|---|
| `browser` | — | Reuse a launched browser. Not closed for you. |
| `puppeteer` | — | Inject the module (`puppeteer-core`). |
| `launchOptions` | — | Passed to `puppeteer.launch()` when the SDK launches the browser. |
| `format` | `"A4"` | `A3`, `A5`, `Letter`, `Legal`, `Tabloid`. Anything but A4 wins over the CSS page size. |
| `landscape` | `false` | Landscape orientation. Wins over the CSS page size. |
| `printBackground` | `true` | Print background colours. |
| `margin` | template's | `{ top, bottom, left, right }`, e.g. `"10mm"`. A side you leave out keeps the template's. |
| `scale` | `1` | Render scale, 0.1–2. |
| `timeoutMs` | `30000` | Time allowed for the page to load and, separately, to print. |

### Security

Branding inputs are sanitized — colours are validated against a safe allowlist, the
watermark and footer are CSS-escaped, and `logoUrl` is restricted to `http(s)`,
`data:image/...` and relative URLs. Chromium **fetches `logoUrl`** while rendering,
so if you ever pass a logo URL supplied by an end user, run Puppeteer with
restricted network egress to avoid requests to internal hosts (SSRF).

### Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `PDF rendering requires Puppeteer` | Puppeteer is not installed. `npm install puppeteer`, or pass `{ puppeteer }` / `{ browser }`. |
| `Could not find Chrome` | `puppeteer-core` has no browser of its own — pass `executablePath`. With `puppeteer`, run `npx puppeteer browsers install chrome`. |
| Hindi text shows as boxes | No Indic font on the machine. Install Noto fonts (see [Fonts](#fonts)). |
| Browser fails to launch in Docker | Missing system libraries or the sandbox. Use the Dockerfile above. |
| No footer line on pages | The browser is older than Chromium 131. Update Puppeteer. |
| Timeouts on Brihad Kundli | It is a very large document rendered twice. Raise `timeoutMs` and render in a background job. |
| Cover says "Subject" | Pass `name` (and `place`) when requesting the report. |

## React Native and Expo

**A working starter** (Expo app + the small backend that holds the key) is in
[`examples/react-native-expo`](examples/react-native-expo).

| Part | Node.js (server) | React Native / Expo | Browser |
|---|---|---|---|
| `lifeastroapi` client (all methods, `lang`, retries, errors, `onResponse`) | yes | yes, but call it from your backend so the key stays secret | yes, same caveat |
| `lifeastroapi/pdf-html` (report HTML, `A4_PRINT_OPTIONS`) | yes | yes; print with `expo-print` | yes; print with the browser |
| `lifeastroapi/pdf` (Puppeteer PDFs, Brihad table of contents and bookmarks) | yes | no | no |

The SDK runs in React Native as it does in Node: the client uses the platform `fetch`,
and `lifeastroapi/pdf-html` builds the report HTML with no Puppeteer and no Node code.
The device's own print engine turns that HTML into a PDF, so the report is rendered on
the phone.

```bash
npm install lifeastroapi
npx expo install expo-print expo-sharing
```

```tsx
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { renderKundliLiteHtml, A4_PRINT_OPTIONS } from "lifeastroapi/pdf-html";

// 1. Report JSON from YOUR backend (see below); it is the JSON of client.reports.kundliLite().
const report = await (await fetch("https://api.your-app.example/kundli?lang=bn")).json();

// 2. Branded HTML, built on the device
const html = renderKundliLiteHtml(report, {
  companyName: "Acme Astro",
  primaryColor: "#6b21a8",
});

// 3. PDF, printed on the device
const { uri } = await Print.printToFileAsync({ html, ...A4_PRINT_OPTIONS });
await Sharing.shareAsync(uri, { mimeType: "application/pdf" });
```

**Keep the API key on your server.** Anything shipped inside an app can be read out of
it. Call LifeAstroAPI from your backend with this SDK and send the JSON to the app:

```ts
// your backend (Node)
import { LifeAstro } from "lifeastroapi";
const client = new LifeAstro(); // reads LIFEASTRO_API_KEY

app.get("/kundli", async (req, res) => {
  res.json(await client.reports.kundliLite({ ...birthOf(req.user), lang: req.query.lang }));
});
```

What to know:

- **Entry point.** Import the renderers from `lifeastroapi/pdf-html` in an app.
  `lifeastroapi/pdf` also carries the Puppeteer `*Pdf` functions, which cannot run on a
  phone. Metro finds the subpath through the package `exports` field, which is on by
  default from React Native 0.79 (Expo SDK 53).
- **Page size and margins.** The templates set A4 and the page margins with a CSS `@page`
  rule. Chromium follows it; the iOS print engine does not, so pass `A4_PRINT_OPTIONS`
  (`width`, `height` and `margins` in points) to `printToFileAsync`.
- **All ten reports** have a renderer: `renderKundliLiteHtml`, `renderKundliDetailedHtml`,
  `renderKundliBrihadHtml`, `renderMatchMakingHtml`, `renderMangalDoshaHtml`,
  `renderDashaAnalysisHtml`, `renderNumerologyHtml`, `renderSadeSatiHtml`,
  `renderVarshaphalHtml` and `renderHoroscopeHtml`, in every language the PDF reports
  support.
- **Differences from the Puppeteer PDF.** The footer line and the Brihad Kundli table of
  contents, running header and bookmarks are drawn by Chromium features, so they are not
  in a device-printed PDF. If you need them, make that PDF on your server with
  `lifeastroapi/pdf` and download it in the app.
- **Fonts.** iOS and Android include fonts for the Indian scripts. The templates also name
  the Noto fonts, which the device uses when they are installed.
- **Timeouts and errors** are the same classes as in Node (`AuthenticationError`,
  `RateLimitError`, `LifeAstroConnectionError` with `code: "timeout"` …).

Tested in an Expo SDK 58 app (React Native 0.88) on the iOS simulator: client calls with
`lang`, typed errors, and Kundli (Bengali), detailed Kundli (Hindi) and match-making
(Tamil) PDFs. An Android build bundles; it has not been run on an Android device.
Without Expo, any library that prints HTML to PDF with the system WebView takes the same
HTML.

## Contributing

The typed surface is generated from a manifest. After editing
`scripts/endpoints_part*.json`, regenerate and build:

```bash
npm run generate   # regenerate src/resources/*
npm run typecheck
npm run build
npm test
```

Unit tests use a fake `fetch`, so they cannot tell whether the API really accepts a
parameter. `npm run live` calls **every** method against a real server and lists each
one the API rejects:

```bash
npm run build
LIFEASTRO_API_KEY=dv_live_... npm run live                    # skips /v1/reports/ (500–8000 credits each)
LIFEASTRO_API_KEY=dv_live_... LIFEASTRO_LIVE_SKIP="" npm run live   # include reports
LIFEASTRO_API_URL=http://localhost:8080 ... npm run live     # sweep a local server instead
```

It spends credits (one request per endpoint).

## License

MIT © Ayanshu Life
