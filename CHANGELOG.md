# WAYLINE — Changelog

All notable changes to **WAYLINE** are documented in this file.

## [2.1.2] - 2026-12-18

### Overall Codebase Audit & Hardening Fixes
- **Eliminated Native Watcher Race Condition (`capacitorLocationBridge.ts`):** Added monotonic `watchEpoch` tracking so rapid `stopWatching()` → `startWatching()` calls during GPS refresh automatically dispose any superseded `addWatcher` promise with zero leaked foreground services.
- **Foreground-Only Preview vs Recording Foreground Service (`gps.ts`, `capacitorLocationBridge.ts`, `useTracking.ts`):** Added `backgroundMode` to `WatchOptions` so the Android persistent `"WAYLINE — Recording Journey"` notification activates strictly during active recording and steps down when idle/paused/finished.
- **Prevented Permission Dialog Spam (`useTracking.ts`):** Removed `permission_denied` from the 10-second auto-retry interval (auto-recovery still runs cleanly when returning from App Settings or via manual **Refresh GPS**).
- **Fixed Android WebView GPX/CSV Export (`tripService.ts`):** Updated `downloadTextFile()` to use Web Share API (`navigator.share`) inside Capacitor Android WebView so GPX/CSV files actually save/share instead of being silently ignored by WebView `<a download>`.
- **Guaranteed Instant Offline Save (`tripService.ts`):** Switched `saveTripAndQueueSync` from `auth.getUser()` (network call) to `auth.getSession()` (local cached JWT) so saving completed trips offline never hangs when Supabase is configured.
- **Fixed Map Recenter Hijacking Pan (`WaylineMap.tsx`):** Added `lastRecenterRef` so clicking Recenter once does not override manual map dragging on subsequent GPS ticks.
- **State & Concurrency Polish (`App.tsx`, `Settings.tsx`):** Added `syncInFlightRef` lock against concurrent cloud sync runs, synced `displayName` input after IndexedDB hydration, and cancelled any active session before wiping local data.
- Added automated test for preview mode & superseded watcher race cleanup (`21/21` tests passing).

## [2.1.1] - 2026-12-18

### Bug Fixes & GPS Reliability
- Fixed Android/browser GPS lock recovery when Location is toggled ON after opening the app:
  - Added `refreshGps()` in `useTracking.ts` that cleanly tears down stale watcher handles, re-subscribes `watchPosition`/`addWatcher`, and triggers a fresh position fix.
  - Added automatic GPS recovery on app foreground/focus (`visibilitychange`, `window.focus`, `online`) plus a 10-second automatic retry loop while waiting for initial GPS lock or recovering from GPS errors.
  - Released stale Capacitor watcher handle on `NOT_AUTHORIZED` in `capacitorLocationBridge.ts`.
  - Added a dedicated **GPS Refresh** floating button and universal **Refresh GPS** action button inside every GPS error banner in `LiveTracking.tsx`.

### Release Signing & Web PWA Deployment
- Configured conditional Android Release APK signing in `android/app/build.gradle` (`versionCode 2`, `versionName "2.1.1"`) and `.github/workflows/android-apk.yml` (`assembleRelease` when `ANDROID_KEYSTORE_BASE64` secrets are set, with clean fallback to `assembleDebug`).
- Added automated **GitHub Pages Web PWA deployment** (`.github/workflows/deploy-pwa.yml`), plus `vercel.json` and `public/_redirects` for 1-click Vercel / Cloudflare Pages / Netlify HTTPS deployment.
- Made Vite `base` path and PWA manifest dynamic via `VITE_BASE_PATH` so the same build works on both root domains (`/`) and GitHub Pages subpaths (`/Wayline/`).
- Added automated test for `refreshGps()` recovery in `src/hooks/useTracking.test.tsx` (20/20 tests passing).

## [2.1.0] - 2026-12-18

### Native Android & Screen-Off Background GPS (Phase 10)
- Installed `@capacitor/core`, `@capacitor/android`, `@capacitor/cli`, and `@capacitor-community/background-geolocation@1.2.26`.
- Implemented `CapacitorBackgroundGeolocationProvider` in `src/services/capacitorLocationBridge.ts` backed by Android Foreground Location Service (`backgroundTitle` + `backgroundMessage` persistent notification) and automatic runtime selection in `src/services/gps.ts`.
- Updated `useTracking.ts`, `LiveTracking.tsx`, and `Settings.tsx` to detect native Capacitor execution, display **"Native Background GPS Active"** status, avoid false screen-lock interruption banners during native foreground-service tracking, and provide a one-tap **Open App Location Settings** button.
- Created `capacitor.config.ts` (`app.wayline.tracker`) and generated the native `android/` project (`npx cap add android` + `npx cap sync android`).
- Configured `android/app/src/main/AndroidManifest.xml` with `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, `ACCESS_BACKGROUND_LOCATION`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION`, `POST_NOTIFICATIONS`, and `WAKE_LOCK`, plus WAYLINE brand colors in `android/app/src/main/res/values/colors.xml`.
- Added GitHub Actions cloud APK build workflow (`.github/workflows/android-apk.yml`) publishing `WAYLINE-Android.apk` directly to GitHub Releases (`latest`) for 1-click Android download (no unzip needed), plus prominent install links in `README.md` and `Settings.tsx`.
- Added 3 automated tests in `src/services/capacitorLocationBridge.test.ts` (total automated suite: 19/19 passing).

## [2.0.0] - 2026-12-18

### New Features
- **Complete WAYLINE Multi-Module Application:** Implemented Dashboard, Live GPS Tracking, Trip History, Trip Details, Statistics, and Settings pages with responsive desktop sidebar and mobile 5-tab bottom navigation.
- **GPS Tracking Engine (`src/services/gps.ts`, `src/services/distance.ts`, `src/hooks/useGeolocation.ts`, `src/hooks/useTracking.ts`):**
  - Implemented `WebGeolocationProvider` using `navigator.geolocation.watchPosition()` with single-watcher enforcement and explicit GPS error classification (`permission_denied`, `position_unavailable`, `timeout`, `unsupported`).
  - Implemented Haversine distance calculator, `km`/`m`/`mi` unit conversions, configurable accuracy threshold, duplicate coordinate rejection, stationary drift filter, impossible jump rejection, and raw-vs-filtered GPS point storage.
  - Implemented timestamp-driven elapsed, active, and paused duration timers.
  - Added Screen Wake Lock (`Keep Screen Awake`) toggle, `visibilitychange` background suspension detection distinguishing `paused` vs `interrupted`, and automatic unfinished session recovery from IndexedDB.
- **Interactive OpenStreetMap System (`src/components/maps/WaylineMap.tsx`):**
  - Integrated React Leaflet v5 with OpenStreetMap tiles, animated live GPS marker, accuracy radius circle, auto-follow + manual recenter, Start/Destination pins, route polylines, and `Dark`/`Standard`/`Satellite` layers.
- **Offline-First Storage & Cloud Sync (`src/database/tripStorage.ts`, `src/services/supabase.ts`, `src/services/tripService.ts`):**
  - Built Dexie.js IndexedDB schema (`trips`, `track_points`, `raw_track_points`, `active_sessions`, `sync_queue`, `settings`) with automatic legacy v1 `localStorage` migration.
  - Built Supabase authentication & idempotent UUID cloud sync queue (`onConflict: 'id'` and `trip_id,sequence_number`).
- **PWA Implementation:**
  - Configured `vite-plugin-pwa` Workbox Service Worker (`dist/sw.js`), `offline.html` fallback, `manifest.webmanifest`, 4 generated PNG icons (`192`, `512`, `maskable`, `apple-touch-icon`), install prompt banner, and SW update notification.
  - Explicitly excluded `supabase.co` endpoints (`NetworkOnly`) from Service Worker caching to protect private user GPS records.
- **Exports & Analytics:**
  - Added real-data Dashboard & Statistics calculations (no fabricated data), Trip History search/date/activity/sort filters, GPX 1.1 export, and CSV track & summary exports.
- **Phase 10 Architecture:**
  - Added `LocationProvider` interface and `CapacitorLocationProviderBlueprint` (`src/services/capacitorLocationBridge.ts`) ready for future native Android/iOS background GPS integration.

### Database Changes
- Created `supabase/migrations/20261218000001_initial_wayline_schema.sql` with `profiles`, `trips`, `track_points`, `user_settings`, indexes, `updated_at` triggers, new-user provisioning trigger, and strict PostgreSQL Row Level Security (RLS) policies.
- Added `.env.example` for safe environment configuration.

### Testing & UI Polish
- Added 16 automated Vitest tests (`distance.test.ts`, `gps.test.ts`, `tripStorageAndSync.test.ts`, `useTracking.test.tsx`).
- Fixed `fake-indexeddb` + fake timer interaction in `useTracking.test.tsx`.
- Fixed mobile map alert banner right-margin clearance, high-contrast frosted alert styling over light OSM tiles, bottom-positioned toast stack, and mobile Leaflet attribution spacing.
- Split production vendor bundles (`leaflet`, `supabase`, `dexie`, `icons`) for zero Vite chunk warnings.
