// The backend between your app and LifeAstroAPI. It keeps the API key on the server (read from
// LIFEASTRO_API_KEY) and exposes only the two calls the app needs. Plain node:http, no framework,
// so it reads the same in Express, Fastify, NestJS or a serverless function.
//
//   LIFEASTRO_API_KEY=dv_live_... npm start        # http://localhost:3000
//
// In a real app, add your own user authentication and a per-user limit here: anyone who can call
// this backend spends your credits.
import http from "node:http";
import { LifeAstro, LifeAstroError } from "lifeastroapi";

const client = new LifeAstro({
  baseUrl: process.env.LIFEASTRO_API_URL, // optional; defaults to https://api.lifeastroapi.com
  onResponse: (info) => {
    if (info.creditsRemaining !== undefined && info.creditsRemaining < 5_000) {
      console.warn(`LifeAstroAPI credits low: ${info.creditsRemaining}`);
    }
  },
});
const LANGS = new Set(["en", "hi", "mr", "gu", "bn", "te", "ta", "kn", "ml", "pa"]);
const PORT = Number(process.env.PORT ?? 3000);

/** Place and language from the query string, with Mumbai and English as defaults. */
function common(q) {
  const lang = LANGS.has(q.get("lang")) ? q.get("lang") : "en";
  return {
    lat: Number(q.get("lat") ?? 19.076),
    lon: Number(q.get("lon") ?? 72.8777),
    tz: q.get("tz") ?? "Asia/Kolkata",
    lang,
  };
}

const routes = {
  // Today's panchang for a place.
  "/api/panchang": (q) => client.panchang.basic({ ...common(q), date: q.get("date") ?? undefined }),
  // Kundli (lite) report JSON; the app turns it into a PDF on the phone.
  "/api/kundli-lite": (q) =>
    client.reports.kundliLite({
      ...common(q),
      date: q.get("date") ?? "1990-01-15",
      time: q.get("time") ?? "10:30",
      name: q.get("name") ?? "Arjun Mehta",
      place: q.get("place") ?? "Mumbai, India",
    }),
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
  // CORS for Expo web during development. Native apps do not need it.
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (req.method === "OPTIONS") return void res.writeHead(204).end();
  const route = routes[url.pathname];
  if (!route || req.method !== "GET") {
    res.writeHead(404, { "Content-Type": "application/json" });
    return void res.end(JSON.stringify({ error: "not found" }));
  }
  try {
    const body = await route(url.searchParams);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  } catch (err) {
    // Pass the API's status through (400 for a bad date, 402 when credits run out ...), never the key.
    const status = err instanceof LifeAstroError && err.status ? err.status : 502;
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: err instanceof Error ? err.message : "error", requestId: err?.requestId }));
  }
});

server.listen(PORT, () => console.log(`backend on http://localhost:${PORT}`));
