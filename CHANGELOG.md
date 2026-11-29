# Changelog

## 1.3.0 (2026-11-29)

Aspect strength in degrees, dignity in every divisional chart, and charts from the Moon, the Sun or the Karakamsha.
Nothing changes for code written against 1.2.0.

- `chart.divisional` and `chart.navamsa` take `reference`: `lagna` (default), `moon` (Chandra kundli), `sun`
  (Surya kundli) or `karakamsha` (the Atmakaraka's navamsa sign; with D1 the Karakamsha chakra, with D9 the
  Swamsha chakra). Houses are counted from that sign.
- PDF reports: every North-Indian chart in the Brihad Kundli marks each planet with `*` retrograde, `^` combust,
  `□` vargottama, `↑` exalted and `↓` debilitated, with a one-line legend under the chart in the report language
  (all 10 languages). The flags come from the API report data (`combust`, `vargottama`, `dignity`).

Results from the API (server side, so every SDK version gets them):

- Corrected: in `/v1/chart/astro-details`, `birth_panchang.vara` (with `vara_index` and `vara_lord`) is now the Vedic
  weekday, which runs from sunrise to sunrise. A birth after midnight and before sunrise now gets the previous day's
  vara. New `civil_vara` and `civil_vara_index` keep the calendar weekday; `sunrise_local` and `ishtakaal` (ghati,
  pal, vipal and decimal `ghatikas`, time from that sunrise to birth) are added.
- Corrected: Shadbala Drik Bala and the drishti part of Bhava Bala now use the aspect strength by degrees (sphuta
  drishti, Brihat Parashara Hora Shastra 26 and 27.19, 27.29) instead of counting by house; `shadbala_version` is
  `v3_bphs`. Shadbala totals of a chart can move by up to about half a rupa.
- Corrected: `avakhada.tatva` is the element of the janma rashi (Agni, Prithvi, Vayu, Jal), as shown in the
  avakhada chakra. It came from a per-nakshatra table before.
- Corrected: sidereal positions use the true ayanamsa (mean ayanamsa plus nutation), as Swiss Ephemeris' sidereal
  mode does. Every sidereal longitude moves by up to about 17 arc-seconds; `ayanamsa_value` changes by the same
  amount, dasha dates by about a day, sankranti times by a few minutes.
- `/v1/chart/divisional/{varga}` returns the chart symbols for each planet: `is_retro` (Rahu and Ketu always),
  `is_combust` (as `/v1/chart/combustion`) and `is_vargottama` (same sign in D1 and D9). With `dignity` this is
  everything a chart needs to mark vakri, ast, vargottama, uchcha and neecha.
- `chart.aspects` returns `planet_aspects`: for each graha (Sun to Saturn) and every other planet, Rahu and Ketu
  included, the `angle` in degrees and the sphuta drishti strength as `virupa` (0 to 60) and `strength_pct`,
  with the special aspects of Mars, Jupiter and Saturn (Brihat Parashara Hora Shastra, chapter 26).
- `chart.divisional` returns `dignity` for each planet (exalted, debilitated, own_sign, friend, neutral, enemy;
  in a varga it is judged by sign alone, for D1 it matches `chart.dignity`), and `reference`, `reference_sign`,
  `lagna_house` for the chart. With `reference=karakamsha` it also returns `atmakaraka`.

## 1.2.0 (2026-11-28)

More control over the Western time-lord methods. Nothing changes for code written against 1.1.0.

- `western.firdaria` takes `diurnal`. Night births follow their own Firdaria order (Moon, Saturn, Jupiter, Mars,
  Sun, Venus, Mercury, then the nodes), so pass `diurnal: false` for a night birth. Without it the day order is
  used, as before. `includeAllMajors` lists every major period of the life.
- `western.zodiacalReleasing.fortune` and `western.zodiacalReleasing.spirit` take `includeAllL1` to list every
  Level 1 period. `spirit` also takes `fortuneSign`, so `is_angular` is counted from the Lot of Fortune.

Results from the API (server side, so every SDK version gets them):

- Zodiacal Releasing follows Valens: each sign has its own period (Capricorn 27 years, Aquarius 30), years are
  360 days, `is_lb_peak` marks a period that begins with the Loosing of the Bond and `is_angular` is counted from
  Fortune. New fields `start_utc`, `end_utc` and `fortune_sign`.
- Firdaria sub-periods run in descending Chaldean order, and night births follow Abu Ma'shar's order.
- Muhurta `warnings` is always a list, `[]` when there are none.
- `muhurta.panchakaRahita` returns `dosha_type` ("Panchaka" in the requested language) while Panchaka applies.

## 1.1.0 (2026-11-28)

New methods. Nothing changes for code written against 1.0.0.

- `dasha.ashtottari`: the full Ashtottari dasha (108-year cycle of 8 lords) with the balance at birth and whether the
  chart meets the classical conditions. Options `depth` (1-3), `scheme` (`28` default or `27`) and `antarStart`
  (`maha_lord` default or `next_lord`). 10 credits.
- `dasha.ashtottariCurrent`: the Ashtottari mahadasha and antardasha running now, or at `at`. Same options. 10 credits.
- `chart.arudhaPadas`: the twelve arudha padas (A1 to A12, with AL and UL) and how each was counted. Options
  `exception` (`parashari` default or `none`), `scorpioLord` (`mars` or `ketu`) and `aquariusLord` (`saturn` or
  `rahu`). 10 credits.
- `chart.upapada`: the Upapada Lagna with its lord, the planets in it and the planets that aspect it. Same options as
  `chart.arudhaPadas`. 10 credits.
- `chart.argala`: argala and its obstruction on every house, or on one `house`. Options `includeEighth`,
  `nodeReversal` (`ketu` default, `rahu_ketu` or `none`) and `vipareetaMinMalefics` (default 3). 10 credits.
- `muhurta.vahan`: score a moment for buying a vehicle or its first use. 20 credits.
- `muhurta.bhoomiPujan`: score a moment for ground-breaking or laying a foundation. 20 credits.
- `muhurta.upanayan`: score a moment for the sacred thread ceremony. 20 credits.
- `muhurta.annaprashan`: score a moment for a child's first solid food. Optional `birthDate` and `sex` add a note
  on the child's age. 20 credits.
- `muhurta.vidyarambh`: score a moment for a child's first letters. Optional `birthDate` adds an age note. 20 credits.
- `muhurta.karnavedha`: score a moment for ear piercing. Optional `birthDate` adds an age note. 20 credits.

Changes to existing methods (all optional, nothing to change in your code):

- `muhurta.bestTime` takes the purposes `vyapar`, `yatra`, `vahan` and `bhoomi_pujan`, next to `general`, `vivah`,
  `graha_pravesh` and `naamkaran`, and a new `direction` option (N, NE, E, SE, S, SW, W, NW) for `yatra`.
- `muhurta.yatra` takes a `direction` option. When you leave it out, the API no longer assumes travel to the East:
  there is then no direction check.
- Every muhurta score now has `prohibited_by` in its `result`: the classical prohibitions that apply, as English ids
  such as `Bhadra`, `GuruShukraAsta` or `AdhikaMasa`. When the list is not empty, `grade` is `inauspicious` and
  `is_acceptable` is false. `muhurta.bestTime` never returns a window under a prohibition, so it can return fewer
  windows than `topN`.
- `muhurta.upanayan`, `muhurta.annaprashan`, `muhurta.vidyarambh` and `muhurta.karnavedha` also return
  `result.notes`: information such as the child's age by tradition or a festival on that day. Notes never change the
  score.

## 1.0.0 (2026-11-27)

This is the first stable release. From 1.0.0 on, a change that needs a code change on your side only comes with a
new major version.

New:

- The API key is trimmed of spaces and line breaks around it, so a key read from a file or a quoted `.env` value
  works as it is. A key that is only whitespace is reported as missing.
- A reply that is not JSON did not come from the API: a proxy, firewall or CDN in between answered, usually with an
  HTML page. It now throws the error class for its HTTP status with code `non_json_response`; the message gives the
  status and the start of the body.
- README: how to run the quick start as an ES module, `retryAfter` when the reply carries no `Retry-After`, and the
  `non_json_response` error.

Changes that may need a code change:

- A 200 reply with a body that is not JSON now throws instead of returning the text.
  Before: `const text = await client.request(path)` gave you the body as a string.
  Now: `catch (err) { if (err instanceof LifeAstroError && err.code === "non_json_response") { /* err.body holds the text */ } }`
- `numerology.full` requires `dob` in its types. The API always required it, so a call that worked keeps working;
  TypeScript now reports a call without it.
  Before: `client.numerology.full({ name: "Arjun Mehta" })` compiled and the API answered 400.
  Now: `client.numerology.full({ dob: "1990-01-15", name: "Arjun Mehta" })`

## 0.14.0 (2026-11-22)

PDF reports:

- Punjabi (Gurmukhi) labels and text in all ten report templates.
- Marathi Brihad charts show all nine planets (Mars, Jupiter, Saturn, Rahu and Ketu were missing in the Navamsa and
  the other divisional charts).
- Brihad bookmarks keep Malayalam script, and the PDF keeps its title.
- Brihad running header and footer use the `branding` you pass, field by field over the report's.
- Numerology prints the person's name and lays each label above its own value.
- Varshaphal prints the solar return in readable form: local time when the report carries `SolarReturnLocal`,
  otherwise UTC.
- Ashtakoota headings say 36 guna in hi, mr, gu, bn and pa. The max and score column headings line up with the numbers.
- Page breaks: no clipped glyph tops at the foot of a page, and no heading left alone at a page end.
- North Indian charts lay out 1 to 9 planets by the shape of the cell, inside it and clear of the sign number, in
  every script. Long dasha level names no longer touch the lord name.
- Brihad: Part 1 starts on a page of its own after the contents, and the running header and footer use a sans-serif face.
- A timestamp without a zone is read as UTC, whatever the machine's time zone. An invalid `Locale` such as `toString`
  renders English.
- Values in two Brihad sections are HTML-escaped. The rendered HTML carries no CSS comments. A logo URL is never reworded.
- `cleanNarrative` is fast on long text.
- Brihad prints `watermarkText` on every page, behind the content. In every report a long watermark is sized to stay on
  the page.
- Brihad follows your brand colours, or the report's: headings, banners, table heads, contents, charts, header and
  footer. The API's default colours keep the saffron design. In every report a colour too pale to read prints as a
  darker shade of itself, and a word that is not a colour falls back to the default.
- Print options work on the report templates: `margin` (side by side), `format`, `landscape` and
  `printBackground: false`. `landscape` or a `format` other than A4 now also wins over an `@page` size in your own
  HTML given to `htmlToPdf`; pass `preferCSSPageSize: true` to keep the CSS size. `timeoutMs` covers printing as well as
  loading. A `footerTemplate` you pass with `displayHeaderFooter` replaces the report's footer line.
  `kundliBrihadPdf` takes your `headerTemplate`, `footerTemplate` and `displayHeaderFooter`.
- Blank or whitespace-only branding fields count as not set, in the Brihad header and footer too. Company and footer
  text print as written. A `//host/logo.png` logo URL is fetched over https.
- The Brihad contents show exact page numbers without `pdfjs-dist`, read from the PDF itself.
- Brihad page breaks: the Part 1 planet table stays on its page, a section's last few lines or rows no longer get a
  page of their own, very short sections share a page, and the contents take fewer pages.
- The English and Malayalam Brihad print at full size. A wide friendship table made Chrome shrink the whole report
  to about 91%, so their text is now larger and those two reports are about 10% longer.
- The Mangal Dosha report leaves out the "Mars in House(s)" row when there is no dosha, instead of printing a dash.
- The English Brihad prints "Temporary friend", "Temporary enemy" and "Graha shanti" instead of the API's codes
  (`TempFriend`, `TempEnemy`, `graha_shanti`).
- With `printBackground: false` the watermark stays whole behind tables and boxes.
- A field of the report JSON that should be a list and is not no longer throws: that block is left out, or prints the
  value it has.
- A `null` inside a list of the report JSON no longer throws: that item is skipped.
- A value such as `constructor` in the report JSON prints like any other unknown value.
- The Brihad gem note in English, Hindi and Marathi asks the reader to check their chart, as the other seven languages
  already did, instead of sending them to an astrologer.

Other changes:

- `HouseSystem` type: adds `"whole_sign"`, the name the API reads. `"whole-sign"` stays in the type and works: it answered 400 `invalid_param` until 2026-11-21, when the API started to accept it.
- Punjabi (`pa`) is now a complete language: readings, horoscopes, reports and Lal Kitab come back in Punjabi.

## 0.13.0 — 2026-11-15

- New `prashna.kpHorary({ number, lat, lon, tz, date, time })`: the KP horary chart for a number from 1 to 249, cast for the moment and place of judgement. Returns the horary ascendant (the first degree of that number's part), the 12 Placidus cusps with star, sub and sub-sub lords and significators, the planets with KP lords and houses, planet significators, the KP 4-step chain and the ruling planets. Uses the Krishnamurti ayanamsa unless `ayanamsa` is sent. 30 credits.
- `chart.kpSublord` now also returns the KP ruling planets (`ruling_planets`), and `chart.kpHouseSignificator` returns each cusp's significator planets, the houses every planet signifies and the 4-step chain (new fields from the API; nothing removed).
- `chart.kpSublord`'s `planet` and `chart.kpHouseSignificator`'s `cusp` are now optional. The API never read them: it always returns every planet and all 12 cusps. Code that passes them keeps working.

## 0.12.0 — 2026-11-15

First npm release after 0.9.1 (0.10.0 and 0.11.0 were never published to npm; the GitHub tag is v0.12.0). Contains:

- npm keywords now include `react-native`, `expo`, `ios`, `android`, `typescript`, `astrology-api`, `vedic-astrology` and `panchang-api`.
- New `examples/react-native-expo`: an Expo app (panchang in the chosen language, a kundli PDF printed on the phone) with the small backend that keeps the API key off the device. README gains a Node / React Native / browser compatibility table.
- New `onResponse` hook, as a client option and per call: receives the request id, `creditsRemaining`, the rate limit (`limit`, `remaining`, `resetAt`), the cache result and the answer's language for every call, success or error. Exported types `ResponseInfo` and `ResponseHook`. See "Credits, rate limit and request id" in the README.
- The API (deployed separately) now sends the real balance in `X-Credits-Remaining` on a failed call (it showed the balance with the failed call's cost still held), and no longer sends a misleading `0` on free-tier accounts.

## 0.9.1 — 2026-11-14

- **React Native and Expo.** New entry `lifeastroapi/pdf-html`: the ten `render*Html` report renderers and the branding helpers, with no Puppeteer and no Node code, for React Native (Metro), Expo, browsers and edge runtimes. Print the HTML on the device with `expo-print` to get the PDF; the new `A4_PRINT_OPTIONS` (A4 and the reports' page margins, in points) is the page geometry to pass with it, because the iOS print engine ignores the CSS `@page` rule. `lifeastroapi/pdf` exports the same functions as before, plus `A4_PRINT_OPTIONS`.
- Tested in an Expo SDK 58 app (React Native 0.88) on the iOS simulator against a local API: client calls with `lang`, typed errors, and Kundli (Bengali), detailed Kundli (Hindi) and match-making (Tamil) PDFs printed on the device. Not run on an Android device or emulator.
- Report HTML asks for exact print colours (`print-color-adjust: exact`), so the coloured table headers and cards print on iOS and Android as they do in Chromium. Puppeteer output is unchanged.
- Fixed: a request that times out in React Native was reported as `Network request failed` (`code: "connection_error"`); it is now `Request timed out after …ms` (`code: "timeout"`), as in Node. React Native's `fetch` rejects an aborted request with a `TypeError`, not an `AbortError`.
- README: new "React Native and Expo" section.

## 0.9.0 — 2026-11-14

- New optional inputs the API already reads:
  - `muhurta.bestTime`: `purpose` (`general`, `vivah`, `graha_pravesh`, `naamkaran`), `topN` (1–20) and `birthDate` (weights the windows by the person's tara bala and chandra bala), plus `ayanamsa`.
  - `dasha.charCurrent` and `lalkitab.dashaCurrent`: `at` (a moment other than now, UTC), as `dasha.vimshottariCurrent` already had.
  - `reports.horoscopeWeekly`: `week` (ISO week such as `2026-W47`).
  - `calendar.month` / `ritu` / `samvatsara` / `adhikMaas`, `planetMoments.ingress` / `combustionWindow`: `ayanamsa`.
  - Western: `orbConjunction` / `orbOpposition` / `orbTrine` / `orbSquare` / `orbSextile` on the aspect methods (`natal.chart`, `natal.aspects`, `synastry.*`, `composite.chart` / `aspects`, `davison.chart` / `aspects`, `transits.toNatal`, `progressions.aspectsToNatal`, `solarArc.aspectsToNatal`); `rulership` (`modern` or `traditional`) on `natal.chart` / `houses` / `ascendant` / `mc`, `composite.*`, `davison.*` and `returns.*`; `houseSystem` on `synastry.*`, `composite.*` and `davison.*`; `compositeMethod` (`midpoint_planets` or `midpoint_cusps`) on `composite.*`; `relocateLat` / `relocateLon` on `returns.solar` / `lunar`.
- Fixed: the `User-Agent` header and the exported `VERSION` said `0.2.0`; they now follow the package version (a test keeps them equal).
- `npm run live`: `festivals.vrat` has a valid sample (`type: "ekadashi"`).

## 0.8.0 — 2026-11-14

- Bengali (`bn`) is now a complete language. Every Vedic method answers in Bengali with `lang: "bn"`: names, labels and the authored readings (8,469 interpretation rows and the Lal Kitab remedies, written from the Hindi source).
- PDF reports render fully in Bengali: all templates have native labels, chart sign and planet names (North Indian chart labels সূ চ ম বু বৃ শু শ রা কে), dasha and Yogini lord names, weekday names and the `Noto Sans Bengali` font.
- `Locale` docs: complete languages are now `en`, `hi`, `mr`, `te`, `ta`, `kn`, `ml`, `gu`, `bn`; `pa` returns names and terms, longer text is still English.

## 0.7.0 — 2026-11-13

- PDF reports now render fully in Gujarati (`gu`): all templates have native labels, chart sign and planet names (North Indian chart labels સૂ ચં મં બુ ગુ શુ શ રા કે), dasha and Yogini lord names, weekday names and the `Noto Sans Gujarati` font. `Locale` now includes `"gu"`.
- Gujarati text addresses the reader as આપ, uses the nakshatra spellings of printed Gujarati panchangs, and keeps remedies to steps the reader can do at home.
- Every Vedic method whose response carries names or text now takes an optional `lang` (122 more methods): `panchang.*`, `calendar.*`, `festivals.*`, `eclipses.*`, `planetMoments.*`, `transit.*`, `milan.*`, `muhurta.*`, `chart.*`, `prashna.*`, `dasha.*`, `varshaphal.*`, `ashtakavarga.*`, `lalkitab.*`, plus `narrative.horoscopeDailyTamil`, `narrative.yearlyBhavishyafal` and the five `remedies` methods that had only `locale`. Example: `client.panchang.basic({ lat, lon, tz, lang: "gu" })`. The existing `locale` input of `festivals.*`, `panchang.monthly` and `remedies.*` still works; `lang` wins when both are given. Methods that return only times, numbers or ids (for example `panchang.rahuKaal`, `chart.yogas`, `transit.windows`) and the Western, Tarot, geo and meta methods have no `lang`.
- Numerology methods (`numerology.*`, `reports.numerology`) now answer in the `lang` you pass; before, the API returned English for every language.
- Complete languages: `en`, `hi`, `mr`, `te`, `ta`, `kn`, `ml`, `gu`. `Locale` gains `"pa"` (Punjabi); `bn` and `pa` return names and terms in the language, longer prose is still English.
- New response fields, documented on the methods: muhurta `factors[].id` (stable English key such as `Tithi` or `RahuKaal`; `name` and `value` follow `lang`, so match on `id`) and `panchang.panchaka` `avoidance_text` (reader text in `lang`; `avoidance` stays the id list).
- README: new "Languages" section; PDF reports are listed for all eight complete languages.

## 0.6.0 — 2026-11-08

- PDF reports now render fully in Malayalam (`ml`): all templates have native labels, chart sign and planet names, dasha and Yogini lord names, weekday names and the `Noto Sans Malayalam` font. `Locale` now includes `"ml"`.
- Tamil weekday names are the full day forms (`ஞாயிற்றுக்கிழமை` … `சனிக்கிழமை`), so a weekday never reads as a planet name.
- Mangal dosha, Sade Sati, Varshaphal and Match-making PDFs no longer tell the reader to consult an astrologer or priest; remedies are written as steps the reader can do at home, with traditional rituals such as Kumbh Vivah only named.

## 0.5.0 — 2026-11-02

- New `narrative.prashna({ lat, lon, tz, date, time, topic?, questionHouse?, lang? })`: Prashna (horary) narrative for the moment and place of the question (20 credits). `topic` is `career`, `financial`, `health`, `litigation`, `marriage`, `missing_person`, `property` or `travel`; `questionHouse` (1–12) picks the topic when `topic` is not given. Returns the Prashna lagna and Moon sections plus the topic reading for the Prashna lagna.
- `narrative.transitPhal()` and `narrative.dashaPhal()` now take `{ birth, date, time, tz }` (the same shape as `transit.tarabala`). Before, the birth date was also sent as the transit/dasha date, so both read the sky at birth. Both send the birth place as `lat`/`lon`, so `transitPhal` now includes the readings from the natal lagna as well as from the natal Moon, Sade Sati, the Sun's transit house and transits over natal grahas. `dashaPhal` responses now include sookshma, prana and dasha-sandhi sections.
- Same fix, same `{ birth, date, time, tz }` input, for `narrative.transitDouble()`, `narrative.sadeSatiStatus()`, `narrative.sadeSatiPhase()`, `narrative.sadeSatiHistory()`, `ashtakavarga.kaksha()`, `ashtakavarga.transitScore()` and `transit.smallPanoti()`. They used to send the birth date as the transit date, so they answered for the day of birth (Sade Sati history stopped at birth). This changes their input type; pass the natal chart as `birth` and the day to check as `date`.
- New data methods (ids and numbers only, no prose; `sign_index` 0-based, `house` 1-based whole-sign, instants as `*_local` + `*_jd`, `skipped` lists what could not be computed):
  - `chart.kundliFacts({ ...birth, vargas?, include?, gender? })` — the whole chart in one call: lagna, planets (dignity, combustion, neecha bhanga, vargottama, houses ruled, shadbala, avastha, varga placements), houses (lord, SAV, bhava bala, occupants, aspects), chara karakas, avakhada; `include: "yogas"` or `"all"` adds yogas and doshas (50 credits).
  - `chart.yogas()` / `chart.doshas()` — yoga and dosha items as data with planets, houses, strength, cancellation and source; `all: true` also lists absent ids (20 credits each).
  - `chart.sensitivity({ ...birth, window?, vargas?, topocentricMoon? })` — how many minutes the lagna (D1 and vargas), Moon nakshatra and pada hold around the birth time (20 credits).
  - `transit.sadeSatiWindows({ birth, from?, years?, includePast?, tz? })` — dated Sade Sati / Dhaiya intervals and merged cycles from the natal Moon (20 credits).
  - `transit.windows({ planet, from?, years?, tz?, birth? })` — every sign stay of one planet with exact ingresses; with `birth`, the house from the natal Moon and lagna (20 credits).
  - `remedies.forGraha({ graha?, reason?, include?, category?, lang? })` — catalogue remedies for a graha by reason (`debilitated`, `combust`, `dusthana`, `weak_shadbala`, `dasha`, `dosha:<id>`) with kind, weekday and `matched_by` (10 credits).
  - `milan.overlay({ boy, girl })` — each partner's grahas in the other's houses, same-sign / same-nakshatra pairs, Moon sign relation, lagna lords across charts (20 credits).
  - `milan.summary({ boy, girl, from?, tz?, include? })` — Ashtakoota, navamsa compatibility, Mangal dosha of both, 7th-house facts of both and 10 years of Sade Sati windows in one call (60 credits).
- `milan.dashaSync()` takes new optional `timeline`, `years`, `from`, `marriageWindows`, `date`, `time` and `tz`: both partners' MD/AD periods on one aligned timeline, optionally tagged favourable / neutral / avoid for marriage. Every `milan.*` route now reads each partner's Moon with the ayanamsa of that partner's own birth moment, so a partner's numbers can move slightly from 0.4.0 responses.
- New input types `NatalWindowInput`, `OptionalNatalWindowInput` and `NatalWindowBirth`.
- API changes reflected in the method docs: `narrative.milan()` adds synastry sections; Ashtakoota Tara and Graha Maitri are scored both ways (Tara 1.5 or 3; Graha Maitri 5/4/3/1/0.5/0); `varshaphal.lord()` returns the Varshesha by the Panchadhikari rule with new `hora_lord`, `method`, `reason`, `is_day_return` and `candidates` fields; the Muntha house is counted from the Varsha lagna.

## 0.4.0 — 2026-11-02

- PDF reports now render fully in Telugu (`te`), Tamil (`ta`) and Kannada (`kn`): all 10 templates have native labels, chart sign and planet names, dasha and Yogini lord names, and font stacks that cover the three scripts.
- PDFs use the API's new `NameLocal` (yogas, doshas) and `LordLocal` (house and dasha lords) fields when present, so yoga names and lords appear in the report's language for every locale.
- Line height and letter spacing are tuned for Indic scripts so conjuncts are not split.

## 0.3.0 — 2026-10-10

- New `festivals.vrat({ year, type })`: year-wise Vrat & Upavas lists (ekadashi, pradosh, sankashti, purnima, amavasya, shraddha, janmashtami, …). Occurrences now carry `vrat_type`.

- New `calendar.solstices({ year, tz?, lat?, lon? })`: equinoxes and solstices with Uttarayana/Dakshinayana and day length.
- `eclipses.solar/lunar/all()`: new optional `lat`, `lon`, `alt`, `tz` return a `local` block per eclipse — contact times, visibility and sutak kaal.

- `festivals.month()` / `festivals.onDate()`: new optional `lat`, `lon`, `tz`, `locale`,
  `monthSystem`, `ayanamsa`. Responses now carry `name_en`, `name_hi`, `paksha`, `tithi_index`,
  `hindu_month` (+ amanta/purnimanta), `observance`, `windows` (tithi span, pradosh kaal,
  moonrise, Ekadashi parana) and `note`. Dates are location-aware and are verified against printed panchang calendars of 14 cities. The `region` parameter (never supported by the API) is removed.
- `panchang.monthly()`: `tz` is now a string accepting IANA names, fixed offsets or decimal
  hours; new `alt`, `include: "sheet"` (complete printable calendar page), `locale`,
  `monthSystem`, `ayanamsa`.

## 0.2.0

- Initial public manifest-generated client (310 endpoints) with PDF report rendering.
