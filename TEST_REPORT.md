# WAYLINE — Quality Assurance & Test Report

**Application:** WAYLINE v2.0.0 — Personal GPS Location, Route & Journey Tracking System  
**Test Date:** 2026-12-18  
**Environment:** Windows 11, Node.js v24.21.0, Vite 6.4.6, Vitest 3.0.7, jsdom, fake-indexeddb, Chromium WebView (1280×800 desktop & 390×844 mobile)

> **Testing Integrity Policy:** Simulated coordinates were used **strictly inside clearly labeled automated unit/integration test suites**. Physical outdoor GPS hardware movement tests on mobile phones (walking/running/motorcycle outdoors) are honestly recorded as `NOT TESTED` until performed on physical hardware over HTTPS.

---

## Test Execution Summary

| Category | Passed | Failed | Not Tested | Total |
| --- | --- | --- | --- | --- |
| Automated GPS & Distance Unit Tests (`Vitest`) | 13 | 0 | 0 | 13 |
| Automated Tracking Lifecycle & Storage Tests (`Vitest`) | 6 | 0 | 0 | 6 |
| TypeScript, Build, PWA & Capacitor Android Sync | 5 | 0 | 0 | 5 |
| Live Browser & Responsive QA (`1280×800` & `390×844`) | 8 | 0 | 0 | 8 |
| Live Cloud Sync (Requires User Supabase Credentials) | 0 | 0 | 2 | 2 |
| Physical Outdoor & Android APK Screen-Off Field Tests | 0 | 0 | 5 | 5 |
| **Total** | **32** | **0** | **7** | **39** |

---

## Detailed Test Cases

### 1. Automated GPS & Distance Engine (`src/services/distance.test.ts`, `src/services/gps.test.ts`)

| Test Name | Expected Result | Actual Result | Status |
| --- | --- | --- | --- |
| Haversine geodesic distance precision | 1° latitude ≈ 111.2 km; identical coords = 0 m | 111.195 km and 0 m | **PASS** |
| Unit conversions (`km`, `m`, `mi`, `HH:MM:SS`) | Accurate formatting and mile factor (`1609.344 m`) | Exact expected outputs | **PASS** |
| Poor GPS accuracy rejection | Reading with `accuracy: 120m` rejected when threshold is `50m` | Rejected with `poor_accuracy` | **PASS** |
| Stationary drift & duplicate coordinate filter | Duplicate coords & `~1.1m` jitter rejected | Rejected with `duplicate_coordinate` and `stationary_drift` | **PASS** |
| Walking, Running & Motorcycle movement validation | Realistic movements accepted for each activity profile | All 3 accepted with accurate `deltaMeters` | **PASS** |
| Impossible GPS jump & out-of-order timestamp rejection | `11 km` spike in `2s` & negative dt rejected | Rejected with `impossible_jump` & `out_of_order_timestamp` | **PASS** |
| Total route distance recalculation | Sum of accepted consecutive segments matches Haversine | `222.4 m` for `0.002°` latitude span | **PASS** |
| Duplicate GPS watcher prevention & cleanup | Second `startWatching()` returns `false`; `clearWatch()` called once | Verified via Vitest mock Geolocation | **PASS** |
| GPS error classification (`denied`, `unavailable`, `timeout`) | Maps codes `1`, `2`, `3` to explicit `GpsErrorInfo` objects | All 3 mapped accurately | **PASS** |
| Unsupported Geolocation browser guard | Emits `unsupported` error without crashing | Verified cleanly | **PASS** |
| Capacitor native foreground service watcher & duplicate guard (`capacitorLocationBridge.test.ts`) | Starts with WAYLINE background notification, blocks duplicate watcher, maps `Location`, cleans up on stop | Verified via Vitest mock plugin | **PASS** |
| Capacitor `NOT_AUTHORIZED` error mapping | Maps native `NOT_AUTHORIZED` to `permission_denied` | Verified cleanly | **PASS** |
| Capacitor non-native runtime guard | Reports `unsupported` outside native Android/iOS runtime | Verified cleanly | **PASS** |

### 2. Automated Tracking Lifecycle, Storage & Exports (`src/services/tripStorageAndSync.test.ts`, `src/hooks/useTracking.test.tsx`)

| Test Name | Expected Result | Actual Result | Status |
| --- | --- | --- | --- |
| IndexedDB save, ordered point retrieval & deletion | Out-of-order point writes retrieved sorted by `sequence_number`; deletion removes trip & points | Verified via `fake-indexeddb` + Dexie | **PASS** |
| Active session checkpointing & clear | Unfinished session persisted & retrievable | Verified via Dexie `active_sessions` | **PASS** |
| History search, activity filter, sort & real statistics | Real totals, avg, longest trip, per-activity buckets, filter & sort accuracy | All assertions passed | **PASS** |
| GPX 1.1 & CSV export generation | Valid GPX XML tracks & CSV headers/rows | Validated GPX 1.1, point CSV, and summary CSV | **PASS** |
| End-to-end `useTracking` Start → Filter → Pause → Resume → Finish | Duplicate start blocked; poor accuracy rejected; active (`95s`) & paused (`30s`) timers exact; trip persisted | Passed after fixing fake-indexeddb timer config (see Failures Resolved below) | **PASS** |
| Unfinished session recovery after reload | Restores local session as `interrupted` with notice | Passed cleanly | **PASS** |

### 3. TypeScript, Build & PWA Verification

| Test Name | Expected Result | Actual Result | Status |
| --- | --- | --- | --- |
| `npm.cmd run typecheck` (`tsc --noEmit`) | Zero TypeScript errors | Exit code 0, 0 errors | **PASS** |
| `npm.cmd run build` (`tsc -b && vite build`) | Clean production build with split vendor chunks & 0 warnings | Built in 6.19s, 0 warnings | **PASS** |
| Workbox Service Worker & Precaching (`vite-plugin-pwa`) | Generates `dist/sw.js` precaching offline app shell | `dist/sw.js` generated, 23 entries (793.18 KiB) | **PASS** |
| Web App Manifest & PNG Icons | Valid `manifest.webmanifest` + 4 PNG icons (`192`, `512`, `maskable`, `apple-touch`) | All generated & served HTTP `200 OK` | **PASS** |
| Capacitor Android Sync (`npx.cmd cap sync android`) | Copies `dist/` to `android/app/src/main/assets/public` & links `@capacitor-community/background-geolocation@1.2.26` | Synced cleanly in `0.278s` | **PASS** |

### 4. Live Browser & Responsive QA (`http://127.0.0.1:4173`)

| Test Name | Expected Result | Actual Result | Status |
| --- | --- | --- | --- |
| Desktop (`1280×800`) Dashboard & Sidebar | WAYLINE branding, 5-item sidebar, 0-trip real empty states | Rendered cleanly, 0 console errors | **PASS** |
| Desktop (`1280×800`) Live Tracking & OSM Map | Leaflet OSM tiles load, GPS coordinates & accuracy circle render, 6 activity pills & controls visible | OSM tiles loaded, live fix rendered | **PASS** |
| Desktop (`1280×800`) History, Statistics & Settings | All 3 pages render cleanly with responsive cards & forms | Rendered cleanly, 0 layout breaks | **PASS** |
| Service Worker Offline-Ready Registration | `sw.js` loads HTTP `200 OK`, offline-ready notification triggers | Confirmed HTTP `200 OK` & `"WAYLINE is ready for offline use."` toast | **PASS** |
| Mobile (`390×844`) Bottom Navigation Bar | Desktop sidebar hides; 5-tab mobile bar (`Home`, `Track`, `History`, `Statistics`, `Profile`) appears with no overflow | Rendered cleanly across `390px` | **PASS** |
| Mobile (`390×844`) Live Tracking HUD & Map | Map, activity pills, KPI cards, and Start button fit cleanly | Initial QA found banner/button overlap & attribution clipping; **fixed & rebuilt** | **PASS** |
| Zero uncaught JavaScript / asset errors | 0 console errors, all local assets HTTP `200 OK` | 0 console errors, all chunks `200 OK` | **PASS** |
| Post-fix final regression (`typecheck` + `test` + `build`) | All 16 tests & production build succeed after UI polish | Verified exit code 0 | **PASS** |

### 5. Pending External / Hardware Field Tests

| Test Name | Reason Not Tested | Status |
| --- | --- | --- |
| Live Supabase Sign-Up / Sign-In & RLS Policy Verification | Requires user's Supabase project URL, anon key, and applied migration | **NOT TESTED** |
| Live Online/Offline Cloud Sync Round-Trip | Requires live Supabase project credentials | **NOT TESTED** |
| Physical Outdoor Walking / Running / Motorcycle GPS Field Test | Requires physical mobile device outdoors on HTTPS origin | **NOT TESTED** |
| Android Chrome / iOS Safari Physical Home-Screen Install Test | Requires deployed HTTPS URL on physical Android/iOS devices | **NOT TESTED** |
| Native Android APK Compilation & Locked-Screen GPS Field Test | Requires Android Studio / JDK 21 (or GitHub Actions build) + physical Android phone | **NOT TESTED** |

---

## Resolution of Discovered Issues

1. **`useTracking.test.tsx` timeout under `vi.useFakeTimers()`:**
   - *Cause:* Faking `setTimeout` globally stalled `fake-indexeddb`'s internal async transaction scheduling.
   - *Resolution:* Scoped fake timers to `vi.useFakeTimers({ toFake: ['Date'] })`, keeping real microtask/macrotask timers for IndexedDB while testing deterministic timestamp-based active/paused duration math. Re-run passed in `171ms`.
2. **Browser QA visual polish findings:**
   - *Finding 1:* Top-right toast briefly overlapped the Dashboard `Quick Start Tracking` button. **Fixed** by moving `ToastStack` to `bottom-20 lg:bottom-5 right-4`.
   - *Finding 2:* Translucent GPS warning banners overlapped right-side floating map controls on mobile and had lower contrast over light OSM tiles. **Fixed** by constraining top overlay width (`right-16 sm:right-20`) and upgrading `ErrorBanner` to high-contrast frosted dark panels.
   - *Finding 3:* Leaflet attribution slightly touched the top edge of the mobile bottom nav. **Fixed** by sizing the full-bleed tracking container cleanly to `h-[calc(100dvh-4.25rem)] lg:h-screen`.
