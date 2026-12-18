# WAYLINE — Task Checklist

Status values: `NOT STARTED` | `IN PROGRESS` | `TESTING` | `BLOCKED` | `COMPLETED`

## Phase 1 — Foundation
| # | Task | Description | Status | Verification Evidence | Notes |
| --- | --- | --- | --- | --- | --- |
| 1 | Inspect Workspace & Tools | Audit existing files, Node/npm versions, configs | COMPLETED | Inspected `package.json`, `src/*`, `vite.config.ts`, `tsconfig.json`, Node v24.21.0 | PowerShell uses `npm.cmd` |
| 2 | Install Dependencies | Install `react-leaflet`, `dexie`, `@supabase/supabase-js`, `vite-plugin-pwa`, `vitest`, test libs | COMPLETED | `npm.cmd install` exited 0; all packages resolved cleanly | React Leaflet v5 compatible with React 19 |
| 3 | WAYLINE Design System & UI Primitives | Navy/Electric Blue theme, buttons, cards, modals, toasts, skeletons, empty/error states | COMPLETED | `src/components/ui/DesignSystem.tsx`, `src/index.css`; verified in browser QA | High-contrast banners & bottom-positioned toasts |
| 4 | Responsive Navigation & Layout | Desktop sidebar (5 items) + mobile bottom bar (5 items) + page routing | COMPLETED | `src/components/layout/AppShell.tsx`; verified at `1280×800` and `390×844` | — |
| 5 | Dashboard Module | Real stats, recent trips, activity breakdown, Quick Start button, recent route preview, empty states | COMPLETED | `src/pages/Dashboard.tsx`; verified in browser QA with honest 0-trip empty state | Zero fake statistics |

## Phase 2 — Map System
| # | Task | Description | Status | Verification Evidence | Notes |
| --- | --- | --- | --- | --- | --- |
| 6 | OpenStreetMap React Leaflet Integration | Interactive OSM map with proper attribution & layer options | COMPLETED | `src/components/maps/WaylineMap.tsx`; verified OSM tiles loading in browser QA | Supports `Dark`, `Standard`, `Satellite` |
| 7 | Live GPS Marker & Accuracy Ring | Animated moving GPS marker + accuracy radius circle | COMPLETED | Verified in browser QA (`LiveTracking` view) | Custom `DivIcon` + `<Circle>` |
| 8 | Auto-Follow & Manual Recenter | Follow moving user automatically; manual recenter control | COMPLETED | Implemented via `MapBehaviorController` (`dragstart` releases auto-follow; Recenter button re-engages) | — |
| 9 | Route Polyline & Start/End Markers | Continuous route polyline + distinct Start and Destination pins | COMPLETED | Implemented in `WaylineMap.tsx` (`S` green pin, `E` blue pin, dual-stroke polyline) | — |

## Phase 3 — GPS Tracking Engine
| # | Task | Description | Status | Verification Evidence | Notes |
| --- | --- | --- | --- | --- | --- |
| 10 | Haversine & Distance Filtering Engine | `src/services/distance.ts` with accuracy, drift, stationary, and jump rejection + km/m/mi units | COMPLETED | 7/7 unit tests passed in `src/services/distance.test.ts` | — |
| 11 | Geolocation Provider Service | `src/services/gps.ts` using `watchPosition`, duplicate-watcher guard, error classification, Capacitor-ready interface | COMPLETED | 3/3 unit tests passed in `src/services/gps.test.ts` | — |
| 12 | Geolocation Hook | `src/hooks/useGeolocation.ts` for permission status, single fix, continuous watch | COMPLETED | Implemented and typechecked cleanly (`tsc --noEmit`) | — |
| 13 | Tracking State Machine & Timer | `src/hooks/useTracking.ts` with Start/Pause/Resume/Stop/Finish, timestamp-based elapsed/active/paused timers | COMPLETED | Lifecycle & timer test passed in `src/hooks/useTracking.test.tsx` | Timestamp-driven timers |
| 14 | Wake Lock & Background Suspension Detection | Screen Wake Lock toggle + `visibilitychange` / gap detection distinguishing `paused` vs `interrupted` | COMPLETED | Implemented in `useTracking.ts` & `LiveTracking.tsx`; reload recovery tested in `useTracking.test.tsx` | Honest browser screen-off communication |
| 15 | Activity Selector (6 Activities) | Walking, Running, Motorcycle, Car, Commuting, Other | COMPLETED | `src/config/activities.ts`, `src/components/tracking/ActivitySelector.tsx`; verified in browser QA | — |
| 16 | Live Tracking Page | Full-screen mobile-first live tracker with HUD, coordinates, accuracy, network status, error banners, Save modal | COMPLETED | `src/pages/LiveTracking.tsx`, `SaveJourneyModal.tsx`; verified desktop & mobile in browser QA | Fixed mobile overlay & contrast polish |

## Phase 4 — Local Database & Offline System
| # | Task | Description | Status | Verification Evidence | Notes |
| --- | --- | --- | --- | --- | --- |
| 17 | IndexedDB Schema (Dexie.js) | `src/database/tripStorage.ts` for `trips`, `track_points`, `raw_track_points`, `active_sessions`, `sync_queue`, `settings` | COMPLETED | 4/4 storage/export tests passed in `src/services/tripStorageAndSync.test.ts` | Includes legacy v1 localStorage migration |
| 18 | Active Session Persistence & Recovery | Auto-checkpoint active trip to IndexedDB and restore after page reload / browser eviction | COMPLETED | Tested in `tripStorageAndSync.test.ts` and `useTracking.test.tsx` | — |
| 19 | Trip History Module | Search, date filter, activity filter, 4 sort modes, trip cards with status & sync indicators | COMPLETED | `src/pages/TripHistory.tsx`, filter/sort tests passed, browser QA verified | — |
| 20 | Trip Details Module | Route map, markers, metrics, coordinates inspector, delete with confirmation | COMPLETED | `src/pages/TripDetails.tsx`; typechecked and built cleanly | Includes GPX & CSV per-trip export |
| 21 | Network Status & Offline Sync Queue | Online/offline detection, pending queue, automatic retry when back online | COMPLETED | `src/hooks/useNetworkStatus.ts`, `enqueueSyncAction`, `syncPendingChanges` | Offline banner visible globally |

## Phase 5 — Cloud Backend (Supabase)
| # | Task | Description | Status | Verification Evidence | Notes |
| --- | --- | --- | --- | --- | --- |
| 22 | PostgreSQL SQL Migrations & RLS | `supabase/migrations/20261218000001_initial_wayline_schema.sql` + `.env.example` | COMPLETED | Verified complete DDL for `profiles`, `trips`, `track_points`, `user_settings`, indexes, triggers, RLS | Ready to apply in Supabase SQL Editor |
| 23 | Supabase Client & Auth Service | `src/services/supabase.ts` with safe env loading and Email/Password auth | COMPLETED | Safe anon-key-only initialization, graceful local-only fallback verified in Settings browser QA | Never embeds `service_role` key |
| 24 | Cloud Synchronization Live Remote Test | End-to-end upload/pull against a live Supabase PostgreSQL instance | BLOCKED | Idempotent sync engine & queue code implemented in `src/services/tripService.ts` (`upsert` on UUID); live remote test requires user's `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY` | Works in full Local-First Mode until configured |
| 25 | Settings & Account Management | Profile, units, GPS/map/theme prefs, sync status, privacy controls, data deletion | COMPLETED | `src/pages/Settings.tsx`; verified in browser QA | — |

## Phase 6 — Progressive Web App (PWA)
| # | Task | Description | Status | Verification Evidence | Notes |
| --- | --- | --- | --- | --- | --- |
| 26 | Web App Manifest & PWA Icons | `public/manifest.webmanifest` + PNG/SVG icons (`192x192`, `512x512`, maskable, apple-touch) | COMPLETED | Generated 4 valid PNGs + SVG; manifest served HTTP `200 OK` in browser QA | — |
| 27 | Vite PWA Plugin & Service Worker | Offline app shell precaching, offline fallback, excluding private GPS/Supabase APIs from SW cache | COMPLETED | `dist/sw.js` generated precaching 23 entries; `NetworkOnly` for `supabase.co`; SW offline-ready confirmed in browser QA | — |
| 28 | Install Prompt & Update Notification | `usePwa` hook + install banner + SW update toast | COMPLETED | `src/hooks/usePwa.ts` wired to `AppShell.tsx` | — |

## Phase 7 — Statistics & Data Export
| # | Task | Description | Status | Verification Evidence | Notes |
| --- | --- | --- | --- | --- | --- |
| 29 | Statistics Module | Real-data totals, travel hours, per-activity distances, longest & average journey | COMPLETED | `src/pages/Statistics.tsx`; unit tested & browser QA verified | — |
| 30 | CSV & GPX Route Exporters | Standards-compliant GPX 1.1 and CSV export per trip and bulk export in Settings | COMPLETED | Verified in `src/services/tripStorageAndSync.test.ts` | — |

## Phase 8 — Testing & Quality Assurance
| # | Task | Description | Status | Verification Evidence | Notes |
| --- | --- | --- | --- | --- | --- |
| 31 | Automated GPS & Distance Unit Tests | Test Haversine, accuracy filter, drift/stationary filter, jump rejection, all activities, GPX/CSV export | COMPLETED | 10/10 tests passed (`distance.test.ts`, `gps.test.ts`) | — |
| 32 | Automated Tracking & IndexedDB Storage Tests | Test start/pause/resume/finish, duplicate watcher guard, timer accuracy, Dexie persistence & session recovery | COMPLETED | 6/6 tests passed (`tripStorageAndSync.test.ts`, `useTracking.test.tsx`) | — |
| 33 | TypeScript Check & Production Build | Zero TS errors (`tsc --noEmit` / `tsc -b`) and clean Vite + PWA production build | COMPLETED | Passed with 0 errors and 0 chunk warnings | — |
| 34 | Interactive Browser & Responsive Verification | Verify desktop (`1280×800`) & mobile (`390×844`) widths, navigation, live tracking UI, history, stats, settings, SW | COMPLETED | Verified via browser QA subagent; 3 minor visual issues fixed & rebuilt | — |

## Phase 9 — Deployment Preparation
| # | Task | Description | Status | Verification Evidence | Notes |
| --- | --- | --- | --- | --- | --- |
| 35 | Complete Documentation (`README.md`, `TEST_REPORT.md`, `CHANGELOG.md`) | Full setup, Supabase guide, HTTPS/deployment, PWA install steps, GPS limitations | COMPLETED | All 5 markdown documentation files written and verified | — |
| 36 | Final Progress & Checklist Audit | Verify honest completion counts and clear separation of implemented vs blocked/future items | COMPLETED | 36/38 = 95% completed; external credentials & Phase 10 native clearly distinguished | — |

## Phase 10 — Native Android Extension (Capacitor Background GPS)
| # | Task | Description | Status | Verification Evidence | Notes |
| --- | --- | --- | --- | --- | --- |
| 37 | Capacitor Native Background GPS Provider | `CapacitorBackgroundGeolocationProvider` using `@capacitor-community/background-geolocation` + auto-selection in `gps.ts` + native UI status in `LiveTracking` & `Settings` | COMPLETED | 3/3 unit tests passed in `src/services/capacitorLocationBridge.test.ts`; `tsc --noEmit` 0 errors | Uses Android Foreground Service notification for screen-off tracking |
| 38 | Capacitor Android Project & Permissions | `capacitor.config.ts`, `android/` project via `cap add android`, `AndroidManifest.xml` background/foreground location permissions, `cap sync android`, `.github/workflows/android-apk.yml` | COMPLETED | `npx.cmd cap sync android` succeeded in 0.28s; plugin `@capacitor-community/background-geolocation@1.2.26` linked cleanly | Ready for Android Studio or GitHub Actions APK build |
| 39 | Compile Android APK & Physical Device Screen-Off Test | Run Gradle `assembleDebug` and verify locked-screen GPS recording on physical Android device | BLOCKED | Local machine has no `java` JDK or `ANDROID_HOME` Android SDK installed | Open `android/` in Android Studio OR run `.github/workflows/android-apk.yml` on GitHub |
