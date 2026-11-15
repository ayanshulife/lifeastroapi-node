# React Native / Expo starter

A working Expo app on the [`lifeastroapi`](https://www.npmjs.com/package/lifeastroapi) package, and the small backend it talks to:

- **today's panchang** (tithi, nakshatra, yoga, weekday) in the language the user picks;
- **a branded kundli PDF made on the phone**: the backend fetches the report JSON, the app renders it with `lifeastroapi/pdf-html` and prints it with `expo-print`, then opens the share sheet.

```
Expo app  ──►  backend/ (holds the API key)  ──►  LifeAstroAPI
```

The API key lives only in the backend. An app bundle can be unpacked, so a key inside it is public.

## 1. Backend

Node.js 18 or later and a free key from [lifeastroapi.com/signup](https://lifeastroapi.com/signup/).

```bash
cd backend
npm install
LIFEASTRO_API_KEY=dv_live_... npm start      # http://localhost:3000
```

It exposes two routes, `GET /api/panchang?lang=gu` and `GET /api/kundli-lite?lang=bn`, both taking optional `lat`, `lon` and `tz` (Mumbai by default). It logs a warning when your credits run low, using the SDK's `onResponse` hook.

Before you ship, add your own user authentication and a per-user limit here: anyone who can call this backend spends your credits. The same code runs in Express, Fastify, NestJS or a serverless function.

## 2. App

```bash
npx create-expo-app my-astro-app --template blank-typescript
cd my-astro-app
npm install lifeastroapi
npx expo install expo-print expo-sharing
cp ../app/App.tsx App.tsx          # this folder's app/App.tsx
npx expo start
```

Where the app finds the backend: `localhost` works on the iOS simulator and Expo web. On the Android emulator use `http://10.0.2.2:3000`, and on a phone your computer's LAN address:

```bash
EXPO_PUBLIC_BACKEND_URL=http://192.168.1.20:3000 npx expo start
```

## What runs where

| Part | Node.js (server) | React Native / Expo | Browser |
|---|---|---|---|
| `lifeastroapi` client (all methods, `lang`, retries, errors, `onResponse`) | yes | yes, but call it from your backend so the key stays secret | yes, same caveat |
| `lifeastroapi/pdf-html` (report HTML, `A4_PRINT_OPTIONS`) | yes | yes; print with `expo-print` | yes; print with the browser |
| `lifeastroapi/pdf` (Puppeteer PDFs, Brihad table of contents and bookmarks) | yes | no | no |

Tested with Expo SDK 58 (React Native 0.88): TypeScript check and iOS and Android bundles of the app, and the backend against a local API. The PDF printing path is the one tested on the iOS simulator for SDK 0.9.1.
