# WAYLINE
### Every Move. Every Route. Every Journey.

**WAYLINE** is a personal GPS location, route, and journey tracking application for walking, running, motorcycle rides, car travel, commuting, and other personal journeys.

---

## Quick Download & Install (Pinakamadaling Paraan)

### Android Phone (Recommended — Offline + Screen-Off Background GPS)
1. **Direct Download Link:** [**Download WAYLINE-Android.apk (Latest Release)**](https://github.com/fluxxify/Wayline/releases/latest)
   - *(Sa GitHub page, pwede mo ring i-click ang **Releases** sa kanang side → tap **`WAYLINE-Android.apk`** — hindi na kailangan mag-unzip!)*
2. I-tap ang na-download na `WAYLINE-Android.apk` sa Android phone mo at i-click ang **Install** *(enable "Install unknown apps" kung mag-prompt)*.
3. Sa unang gamit ng **Start Journey**, i-allow ang:
   - **Location → Allow all the time** *(para tuloy-tuloy kahit naka-off/lock ang screen)*
   - **Notifications → Allow** *(para sa Android Foreground GPS tracking notification)*

### Web App (PWA — Zero "Unknown Source" Warning on Android, iPhone & Windows)
- **Live Web PWA (GitHub Pages):** https://fluxxify.github.io/Wayline/ *(enable GitHub Pages → Source: **GitHub Actions** once in Repo Settings → Pages)*
- **Or 1-Click Deploy on Vercel / Cloudflare Pages:** Connect `fluxxify/Wayline` (includes `vercel.json` and `public/_redirects` pre-configured).
- **iPhone / iPad (Safari):** Open the HTTPS link → Tap **Share (`↑`)** → **Add to Home Screen**.
- **Android / Windows (Chrome/Edge):** Open the HTTPS link → Tap **Install App**.

---

Built mobile-first with an offline-first IndexedDB storage engine (Dexie.js), interactive OpenStreetMap navigation (React Leaflet), real Haversine distance & GPS drift filtering, Supabase PostgreSQL cloud synchronization with Row Level Security (RLS), Capacitor Android Foreground Service background GPS, and full PWA installability.

---

## Key Features

- **Dashboard:** Real-data travel summary (total distance, total journeys, total & active travel duration, average distance, longest journey, activity breakdown, recent route map preview, and honest empty states).
- **Live GPS Tracking:** Interactive OpenStreetMap with moving GPS beacon, accuracy radius, real-time coordinates, starting marker, continuous route polyline, auto-follow + manual recenter, map layers (`Dark`, `Standard`, `Satellite`), and full Start / Pause / Resume / Stop / Finish controls.
- **6 Activity Types:** Walking, Running, Motorcycle, Car, Commuting, and Other.
- **GPS Engine & Distance Calculator:**
  - `navigator.geolocation.watchPosition()` with single-watcher enforcement and clean disposal.
  - Haversine great-circle formula with `km`, `m`, and `mi` conversions.
  - Configurable GPS accuracy threshold, duplicate coordinate rejection, stationary drift filtering, impossible teleport jump rejection, and raw-vs-filtered point separation.
  - Timestamp-based elapsed, active, and paused duration timers.
- **Offline-First Local Storage (IndexedDB / Dexie.js):**
  - Records complete routes locally without requiring an internet connection.
  - Automatic active-session checkpointing & unfinished session recovery after reload or browser eviction.
  - Pending sync queue that automatically synchronizes when internet connectivity returns.
- **Cloud Backend (Supabase PostgreSQL + Auth + RLS):**
  - Ready-to-apply SQL migration (`supabase/migrations/20261218000001_initial_wayline_schema.sql`).
  - Strict Row Level Security ensuring every user can only read/write their own profile, trips, track points, and settings.
  - Idempotent UUID upserts preventing duplicate uploads across retries.
- **Trip History, Details, Statistics & Exports:**
  - Search, date range filter, activity filter, and 4 sort modes (newest, oldest, longest, shortest).
  - Complete route inspection map with Start/End markers, coordinate table, GPX 1.1 export, CSV export, and delete confirmation.
- **Installable PWA:**
  - Web App Manifest, Android/iOS PNG & maskable icons, Vite PWA Workbox offline app shell, install banner, and update prompt.
  - Private GPS API endpoints are explicitly excluded (`NetworkOnly`) from service-worker caches.

---

## Technology Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite 6, Tailwind CSS v4, Lucide React |
| Mapping | Leaflet, React Leaflet v5, OpenStreetMap |
| Local Offline DB | IndexedDB via Dexie.js |
| Cloud Database & Auth | Supabase (`@supabase/supabase-js`), PostgreSQL, Row Level Security |
| PWA | `vite-plugin-pwa`, Workbox Service Worker, Web App Manifest |
| Testing | Vitest, Testing Library, jsdom, fake-indexeddb |

---

## Installation & Local Development

### Prerequisites
- Node.js 20+ and npm

### 1. Install dependencies
```bash
npm install
```
*(On Windows PowerShell where script execution policy blocks `npm.ps1`, use `npm.cmd install`.)*

### 2. Configure environment variables (optional for Cloud Sync)
Copy `.env.example` to `.env.local`:
```bash
cp .env.example .env.local
```
Fill in your Supabase project values:
```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-public-anon-key
```
> **Security Note:** Never place a Supabase `service_role` key in frontend code or `.env.local`. WAYLINE operates fully in Offline-First Local Mode if Supabase credentials are left blank.

### 3. Run development server
```bash
npm run dev
```

### 4. Available Scripts
- `npm run dev` — Start Vite development server
- `npm run typecheck` — Run strict TypeScript checking (`tsc --noEmit`)
- `npm test` — Run automated Vitest test suite
- `npm run build` — Typecheck, build production assets, and generate PWA Service Worker
- `npm run preview` — Preview production build locally

---

## Supabase Database Setup

1. Create a free or paid project at [supabase.com](https://supabase.com).
2. Open the **SQL Editor** in your Supabase dashboard (or use Supabase CLI `supabase db push`).
3. Run the migration file:
   - `supabase/migrations/20261218000001_initial_wayline_schema.sql`
4. This creates:
   - `public.profiles`
   - `public.trips`
   - `public.track_points`
   - `public.user_settings`
   - Indexes, `updated_at` triggers, new-user auto-provisioning trigger, and strict RLS policies.
5. Enable **Email/Password** authentication under **Authentication → Providers**.

---

## Production Build & Deployment

```bash
npm run build
```

Output is written to `dist/`, including `dist/sw.js`, `dist/manifest.webmanifest`, and precached offline shell assets.

### Deployment Requirements
- **HTTPS is mandatory in production:** Browser Geolocation (`navigator.geolocation`), Service Workers, Screen Wake Lock, and PWA installation all require a secure HTTPS origin (except `localhost`).
- **Recommended hosts:** Vercel, Netlify, or Cloudflare Pages. Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the host's environment variables.
- **OpenStreetMap Tile Policy:** Default map tiles use `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png` with attribution. For high-traffic production usage or offline map tiles, configure a dedicated compliant tile provider via `VITE_MAP_TILE_URL` and `VITE_MAP_TILE_ATTRIBUTION` (do not bulk-scrape OSM tiles into service-worker caches).

---

## PWA Installation Guide

### Android (Chrome / Edge)
1. Open your deployed HTTPS WAYLINE URL in Chrome.
2. Tap **Install App** in the WAYLINE banner (or Chrome Menu `⋮` → **Install app** / **Add to Home screen**).
3. Launch WAYLINE from your home screen in standalone full-screen mode.

### iPhone / iPad (iOS Safari)
1. Open your deployed HTTPS WAYLINE URL in Safari.
2. Tap the **Share** button (`↑`).
3. Select **Add to Home Screen**, then tap **Add**.

### Windows 11 / Desktop (Chrome / Edge)
1. Open WAYLINE in Chrome or Edge.
2. Click the **Install** icon in the address bar (or the WAYLINE install banner).

---

## Known GPS, Offline & Screen-Off Limitations (Important)

### 1. Offline Recording vs Offline Map Tiles
- **GPS Tracking Works Offline:** Device GPS satellites do not require mobile data or Wi-Fi. WAYLINE records accepted GPS coordinates, calculates Haversine distance, and saves completed trips into IndexedDB (Dexie.js) completely offline.
- **Map Tiles Offline:** The PWA Service Worker caches the entire WAYLINE app shell so the interface loads offline, while respecting OpenStreetMap's tile usage policy by not bulk-scraping tiles into the SW cache. When completely offline, live coordinates, timers, and polylines still record normally; map imagery reloads automatically when connectivity returns (or via a dedicated compliant offline vector/tile provider).

### 2. Screen-Off / Background GPS on Mobile Browsers
- Mobile operating systems (**Android Chrome** and **iOS Safari**) aggressively suspend or throttle browser JavaScript and `navigator.geolocation.watchPosition()` when the screen is locked or the browser is minimized.
- **What WAYLINE PWA does today to maximize reliability:**
  1. **Screen Wake Lock API (`Keep Screen Awake`):** Enabled by default while recording so your screen stays awake during rides/walks and avoids OS suspension.
  2. **Continuous IndexedDB Checkpointing:** Every accepted GPS fix and active timer state is immediately saved to IndexedDB.
  3. **Accurate Interruption Detection & Recovery:** If the screen locks or OS suspends the browser (>25s gap while hidden), WAYLINE explicitly detects and reports `Interrupted` status (distinct from user `Paused`) and allows one-tap **Resume** or **Restore Session** after reload.
- **True Screen-Off Background GPS (Phase 10 — Capacitor Android Native Wrapper Included):**
  - WAYLINE includes a ready-to-build Capacitor Android project in `android/` powered by `@capacitor-community/background-geolocation` (Android Foreground Location Service with persistent notification) and configured in `android/app/src/main/AndroidManifest.xml`.
  - When running inside the compiled Android APK, `createLocationProvider()` automatically switches to `CapacitorBackgroundGeolocationProvider` so GPS recording continues even when the screen is locked.

---

## Building the Native Android APK (True Screen-Off Background GPS)

### Option A — Local Build via Android Studio (Windows / macOS / Linux)
1. Install **Android Studio** (includes JDK 21 & Android SDK 35).
2. Sync the latest web build into the Android project:
   ```bash
   npm run cap:sync
   ```
3. Open the `android/` folder in Android Studio:
   ```bash
   npm run cap:open
   ```
4. In Android Studio, select **Build → Build Bundle(s) / APK(s) → Build APK(s)** (or connect your Android phone via USB Debugging and press **Run**).
5. On your Android phone, grant **Location → Allow all the time** and allow notifications so Android's Foreground Location Service stays active while the screen is locked.

### Option B — Cloud APK Build via GitHub Actions (Signed Release or Debug APK)
1. Push to `main` — `.github/workflows/android-apk.yml` automatically compiles and publishes `WAYLINE-Android.apk` to **GitHub Releases (`latest`)**.
2. **To enable Signed Release APK (recommended for public sharing):**
   - Generate a private Android release keystore locally (never commit `.jks` files):
     ```bash
     keytool -genkey -v -keystore wayline-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias wayline
     ```
   - Base64-encode `wayline-release.jks` and add these 4 **Repository Secrets** in GitHub (`Settings → Secrets and variables → Actions`):
     - `ANDROID_KEYSTORE_BASE64`
     - `ANDROID_KEYSTORE_PASSWORD`
     - `ANDROID_KEY_ALIAS` (e.g., `wayline`)
     - `ANDROID_KEY_PASSWORD`
   - Re-run **Build WAYLINE Android APK** — it will automatically build and publish a **Signed Release APK**!
