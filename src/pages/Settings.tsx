import { useEffect, useState, type FormEvent } from 'react';
import {
  Cloud,
  CloudOff,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Lock,
  LogIn,
  LogOut,
  Map as MapIcon,
  RefreshCw,
  Satellite,
  Shield,
  Smartphone,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import { Button, Card, ConfirmModal, ErrorBanner, StatusPill } from '../components/ui/DesignSystem';
import {
  downloadTextFile,
  exportTripsSummaryToCsv,
  exportTripToGpx,
  getTripWithPointsLocal,
} from '../services/tripService';
import {
  isNativeCapacitorRuntime,
  openNativeLocationSettings,
} from '../services/capacitorLocationBridge';
import {
  isSupabaseConfigured,
  signInWithEmail,
  signOutAccount,
  signUpWithEmail,
} from '../services/supabase';
import type {
  DistanceUnit,
  MapStyleId,
  ThemeMode,
  Trip,
  UserSettings,
} from '../types/wayline';

interface SettingsProps {
  settings: UserSettings;
  trips: Trip[];
  authUser: User | null;
  isOnline: boolean;
  pendingSyncCount: number;
  syncing: boolean;
  onUpdateSettings: (updates: Partial<UserSettings>) => Promise<void>;
  onSyncNow: () => Promise<void>;
  onAuthChanged: () => Promise<void>;
  onClearLocalData: () => Promise<void>;
  canInstallPwa: boolean;
  isPwaInstalled: boolean;
  onInstallPwa: () => Promise<boolean>;
  onNotify: (tone: 'success' | 'error' | 'info', text: string) => void;
}

const ANDROID_APK_RELEASE_URL = 'https://github.com/fluxxify/Wayline/releases/latest';

export function Settings({
  settings,
  trips,
  authUser,
  isOnline,
  pendingSyncCount,
  syncing,
  onUpdateSettings,
  onSyncNow,
  onAuthChanged,
  onClearLocalData,
  canInstallPwa,
  isPwaInstalled,
  onInstallPwa,
  onNotify,
}: SettingsProps) {
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState(settings.display_name);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [confirmWipeOpen, setConfirmWipeOpen] = useState(false);

  useEffect(() => {
    setDisplayName(settings.display_name);
  }, [settings.display_name]);

  const handleProfileSave = async (e: FormEvent) => {
    e.preventDefault();
    await onUpdateSettings({ display_name: displayName.trim() || 'Personal Explorer' });
    onNotify('success', 'Profile preferences updated.');
  };

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const res =
        authMode === 'signin'
          ? await signInWithEmail(email, password)
          : await signUpWithEmail(email, password, displayName);
      if (res.error) {
        setAuthError(res.error);
      } else {
        setEmail('');
        setPassword('');
        await onAuthChanged();
        onNotify(
          'success',
          authMode === 'signin'
            ? 'Signed in to WAYLINE cloud sync.'
            : 'Account created. Check your email if verification is enabled.'
        );
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    const res = await signOutAccount();
    if (res.error) {
      onNotify('error', res.error);
    } else {
      await onAuthChanged();
      onNotify('info', 'Signed out. Your local IndexedDB journeys remain available offline.');
    }
  };

  const handleExportAllCsv = () => {
    if (trips.length === 0) {
      onNotify('info', 'No saved journeys to export.');
      return;
    }
    const csv = exportTripsSummaryToCsv(trips);
    downloadTextFile(
      `wayline-journeys-${new Date().toISOString().slice(0, 10)}.csv`,
      csv,
      'text/csv;charset=utf-8'
    );
    onNotify('success', `Exported ${trips.length} journeys as CSV.`);
  };

  const handleExportLatestGpx = async () => {
    if (trips.length === 0) {
      onNotify('info', 'No saved journeys to export.');
      return;
    }
    const latest = await getTripWithPointsLocal(trips[0].id);
    if (!latest) return;
    const gpx = exportTripToGpx(latest);
    downloadTextFile(
      `wayline-latest-${latest.activity_type}.gpx`,
      gpx,
      'application/gpx+xml'
    );
    onNotify('success', 'Exported latest journey as GPX 1.1.');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[var(--wayline-text)]">
          Settings & Profile
        </h1>
        <p className="text-sm text-[var(--wayline-text-muted)]">
          Manage your profile, GPS engine preferences, offline sync, and privacy controls
        </p>
      </div>

      {/* Prominent App Installation Card (Android APK + Web PWA) */}
      {!isNativeCapacitorRuntime() && (
        <Card className="p-5 border-blue-500/40 bg-blue-600/5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-600/20 border border-blue-500/30 text-blue-400 flex items-center justify-center shrink-0">
                <Smartphone className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[var(--wayline-text)]">
                  Install WAYLINE on Your Device
                </h2>
                <p className="text-xs text-[var(--wayline-text-muted)] mt-0.5 leading-relaxed">
                  For Android phones, download the native APK for <strong>offline + screen-off background GPS</strong>. For Windows laptops or iPhone, install as a standalone PWA.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <a
                href={ANDROID_APK_RELEASE_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white border border-blue-500/40 transition"
              >
                <Download className="w-3.5 h-3.5" />
                Download Android APK
                <ExternalLink className="w-3 h-3 opacity-80" />
              </a>

              {canInstallPwa && !isPwaInstalled && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void onInstallPwa()}
                >
                  <Download className="w-3.5 h-3.5" />
                  Install Web App (PWA)
                </Button>
              )}
            </div>
          </div>
          <p className="text-[11px] text-[var(--wayline-text-muted)]">
            <strong>iPhone (Safari):</strong> Tap Share (↑) → Add to Home Screen.{' '}
            <strong>Android APK:</strong> Download <code>WAYLINE-Android.apk</code> from Releases, install, then set Location permission to <em>Allow all the time</em>.
          </p>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Profile & Cloud Account */}
        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <UserIcon className="w-4 h-4 text-blue-400" />
              Profile & Cloud Account
            </h2>
            <StatusPill tone={authUser ? 'emerald' : 'blue'} dot>
              {authUser ? 'Cloud Connected' : 'Local-First Mode'}
            </StatusPill>
          </div>

          <form onSubmit={handleProfileSave} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--wayline-text-muted)] mb-1">
                Display Name
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl bg-[var(--wayline-surface-muted)] border border-[var(--wayline-border)] text-sm focus:outline-none focus:border-blue-500"
                />
                <Button type="submit" variant="secondary" size="sm">
                  Save
                </Button>
              </div>
            </div>
          </form>

          <div className="pt-3 border-t border-[var(--wayline-border)] space-y-3">
            {!isSupabaseConfigured ? (
              <ErrorBanner
                tone="blue"
                title="Supabase Cloud Credentials Not Configured"
                message="WAYLINE is running cleanly in Offline-First IndexedDB mode. To enable cross-device cloud sync and authentication, add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local (see .env.example)."
              />
            ) : authUser ? (
              <div className="space-y-3">
                <div className="text-xs text-[var(--wayline-text-muted)]">
                  Signed in as <strong className="text-[var(--wayline-text)]">{authUser.email}</strong>
                </div>
                <Button variant="secondary" size="sm" onClick={() => void handleSignOut()}>
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </Button>
              </div>
            ) : (
              <form onSubmit={handleAuthSubmit} className="space-y-2.5">
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setAuthMode('signin')}
                    className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                      authMode === 'signin'
                        ? 'bg-blue-600 text-white'
                        : 'text-[var(--wayline-text-muted)]'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthMode('signup')}
                    className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                      authMode === 'signup'
                        ? 'bg-blue-600 text-white'
                        : 'text-[var(--wayline-text-muted)]'
                    }`}
                  >
                    Create Account
                  </button>
                </div>

                {authError && (
                  <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2">
                    {authError}
                  </p>
                )}

                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  className="w-full px-3 py-2 rounded-xl bg-[var(--wayline-surface-muted)] border border-[var(--wayline-border)] text-sm focus:outline-none focus:border-blue-500"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password (min. 6 characters)"
                  className="w-full px-3 py-2 rounded-xl bg-[var(--wayline-surface-muted)] border border-[var(--wayline-border)] text-sm focus:outline-none focus:border-blue-500"
                />
                <Button type="submit" variant="primary" size="sm" disabled={authLoading}>
                  <LogIn className="w-3.5 h-3.5" />
                  {authLoading
                    ? 'Authenticating…'
                    : authMode === 'signin'
                      ? 'Sign In for Cloud Sync'
                      : 'Create WAYLINE Account'}
                </Button>
              </form>
            )}
          </div>
        </Card>

        {/* Synchronization & Offline Status */}
        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold flex items-center gap-2">
              {isOnline ? (
                <Cloud className="w-4 h-4 text-blue-400" />
              ) : (
                <CloudOff className="w-4 h-4 text-amber-400" />
              )}
              Offline Storage & Synchronization
            </h2>
            <StatusPill tone={isOnline ? 'emerald' : 'amber'}>
              {isOnline ? 'Online' : 'Offline'}
            </StatusPill>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-[var(--wayline-surface-muted)] border border-[var(--wayline-border)] p-3">
              <div className="text-[var(--wayline-text-muted)]">IndexedDB Trips</div>
              <div className="text-lg font-black mt-0.5 tabular-nums">{trips.length}</div>
            </div>
            <div className="rounded-xl bg-[var(--wayline-surface-muted)] border border-[var(--wayline-border)] p-3">
              <div className="text-[var(--wayline-text-muted)]">Pending Sync Queue</div>
              <div className="text-lg font-black mt-0.5 tabular-nums">{pendingSyncCount}</div>
            </div>
          </div>

          <p className="text-xs text-[var(--wayline-text-muted)] leading-relaxed">
            Every GPS point is written locally to IndexedDB (Dexie.js) first, allowing full offline
            recording without internet. Private GPS data is never stored in public service-worker
            caches.
          </p>

          <div className="flex items-center justify-between gap-3 pt-1">
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={settings.auto_sync}
                onChange={(e) => void onUpdateSettings({ auto_sync: e.target.checked })}
                className="rounded accent-blue-600"
              />
              Auto-sync when internet returns
            </label>

            <Button
              variant="secondary"
              size="sm"
              disabled={!isOnline || syncing || !isSupabaseConfigured || !authUser}
              onClick={() => void onSyncNow()}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Syncing…' : 'Sync Now'}
            </Button>
          </div>
        </Card>

        {/* GPS Tracking Preferences */}
        <Card className="p-5 space-y-4">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Satellite className="w-4 h-4 text-blue-400" />
            GPS Engine Preferences
          </h2>

          <div className="space-y-3 text-xs">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="font-semibold text-[var(--wayline-text)]">
                  High-Accuracy GPS Mode
                </div>
                <div className="text-[var(--wayline-text-muted)]">
                  Uses device GNSS chip for tighter route precision
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.gps_preferences.enableHighAccuracy}
                onChange={(e) =>
                  void onUpdateSettings({
                    gps_preferences: {
                      ...settings.gps_preferences,
                      enableHighAccuracy: e.target.checked,
                    },
                  })
                }
                className="w-4 h-4 accent-blue-600"
              />
            </label>

            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="font-semibold text-[var(--wayline-text)]">
                  Keep Screen Awake While Recording
                </div>
                <div className="text-[var(--wayline-text-muted)]">
                  Uses Screen Wake Lock API to prevent OS throttling during rides
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.gps_preferences.keepScreenAwake}
                onChange={(e) =>
                  void onUpdateSettings({
                    gps_preferences: {
                      ...settings.gps_preferences,
                      keepScreenAwake: e.target.checked,
                    },
                  })
                }
                className="w-4 h-4 accent-blue-600"
              />
            </label>

            <div>
              <div className="flex justify-between mb-1">
                <span className="font-semibold text-[var(--wayline-text)]">
                  Max Accuracy Threshold
                </span>
                <span className="font-mono text-blue-400">
                  ±{settings.gps_preferences.maxAccuracyMeters} m
                </span>
              </div>
              <input
                type="range"
                min={20}
                max={120}
                step={5}
                value={settings.gps_preferences.maxAccuracyMeters}
                onChange={(e) =>
                  void onUpdateSettings({
                    gps_preferences: {
                      ...settings.gps_preferences,
                      maxAccuracyMeters: Number(e.target.value),
                    },
                  })
                }
                className="w-full accent-blue-600"
              />
              <p className="text-[11px] text-[var(--wayline-text-muted)] mt-0.5">
                Readings worse than this radius are rejected to prevent GPS drift.
              </p>
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span className="font-semibold text-[var(--wayline-text)]">
                  Minimum Movement Filter
                </span>
                <span className="font-mono text-blue-400">
                  {settings.gps_preferences.minDistanceMeters} m
                </span>
              </div>
              <input
                type="range"
                min={2}
                max={20}
                step={1}
                value={settings.gps_preferences.minDistanceMeters}
                onChange={(e) =>
                  void onUpdateSettings({
                    gps_preferences: {
                      ...settings.gps_preferences,
                      minDistanceMeters: Number(e.target.value),
                    },
                  })
                }
                className="w-full accent-blue-600"
              />
            </div>
          </div>
        </Card>

        {/* Units, Map & Theme Preferences */}
        <Card className="p-5 space-y-4">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <MapIcon className="w-4 h-4 text-blue-400" />
            Display, Units & Map Preferences
          </h2>

          <div className="space-y-3.5 text-xs">
            <div>
              <label className="block font-semibold text-[var(--wayline-text)] mb-1.5">
                Distance Units
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(['km', 'mi'] as DistanceUnit[]).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => void onUpdateSettings({ distance_unit: u })}
                    className={`py-2 px-3 rounded-xl border font-semibold transition cursor-pointer ${
                      settings.distance_unit === u
                        ? 'bg-blue-600 text-white border-blue-500'
                        : 'bg-[var(--wayline-surface-muted)] border-[var(--wayline-border)] text-[var(--wayline-text-muted)]'
                    }`}
                  >
                    {u === 'km' ? 'Kilometers (km / m)' : 'Miles (mi)'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block font-semibold text-[var(--wayline-text)] mb-1.5">
                Default Map Style
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['dark', 'standard', 'satellite'] as MapStyleId[]).map((style) => (
                  <button
                    key={style}
                    type="button"
                    onClick={() =>
                      void onUpdateSettings({
                        map_preferences: { ...settings.map_preferences, style },
                      })
                    }
                    className={`py-2 px-3 rounded-xl border font-semibold capitalize transition cursor-pointer ${
                      settings.map_preferences.style === style
                        ? 'bg-blue-600 text-white border-blue-500'
                        : 'bg-[var(--wayline-surface-muted)] border-[var(--wayline-border)] text-[var(--wayline-text-muted)]'
                    }`}
                  >
                    {style}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block font-semibold text-[var(--wayline-text)] mb-1.5">
                Application Theme
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(['dark', 'light'] as ThemeMode[]).map((theme) => (
                  <button
                    key={theme}
                    type="button"
                    onClick={() => void onUpdateSettings({ theme })}
                    className={`py-2 px-3 rounded-xl border font-semibold capitalize transition cursor-pointer ${
                      settings.theme === theme
                        ? 'bg-blue-600 text-white border-blue-500'
                        : 'bg-[var(--wayline-surface-muted)] border-[var(--wayline-border)] text-[var(--wayline-text-muted)]'
                    }`}
                  >
                    {theme} Mode
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center justify-between pt-1 cursor-pointer">
              <span className="font-semibold text-[var(--wayline-text)]">
                Show GPS Accuracy Circle on Map
              </span>
              <input
                type="checkbox"
                checked={settings.map_preferences.showAccuracyCircle}
                onChange={(e) =>
                  void onUpdateSettings({
                    map_preferences: {
                      ...settings.map_preferences,
                      showAccuracyCircle: e.target.checked,
                    },
                  })
                }
                className="w-4 h-4 accent-blue-600"
              />
            </label>
          </div>
        </Card>
      </div>

      {/* Data Export, Privacy & Background GPS Transparency */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="p-5 space-y-4">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Download className="w-4 h-4 text-blue-400" />
            Export & Data Management
          </h2>
          <p className="text-xs text-[var(--wayline-text-muted)]">
            Export your personal journey history anytime in standard open formats (CSV and GPX 1.1).
          </p>
          <div className="flex flex-wrap gap-2.5">
            <Button variant="secondary" size="sm" onClick={handleExportAllCsv}>
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Export All Trips (CSV)
            </Button>
            <Button variant="secondary" size="sm" onClick={() => void handleExportLatestGpx()}>
              <Download className="w-3.5 h-3.5" />
              Export Latest Route (GPX)
            </Button>
            <Button variant="danger" size="sm" onClick={() => setConfirmWipeOpen(true)}>
              <Trash2 className="w-3.5 h-3.5" />
              Clear Local Data
            </Button>
          </div>
        </Card>

        <Card className="p-5 space-y-3">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Shield className="w-4 h-4 text-blue-400" />
            Privacy & Background GPS Transparency
          </h2>
          <ul className="space-y-2 text-xs text-[var(--wayline-text-muted)] leading-relaxed">
            <li className="flex items-start gap-2">
              <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
              <span>
                WAYLINE is strictly a personal journey recorder protected by explicit GPS
                permissions and PostgreSQL Row Level Security (RLS). No background tracking occurs
                without your action.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Smartphone className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
              <div className="space-y-2">
                <span>
                  {isNativeCapacitorRuntime() ? (
                    <>
                      <strong>Native Android Background GPS Active:</strong> WAYLINE uses an Android
                      Foreground Service with persistent notification so GPS tracking continues even
                      when your screen is locked.
                    </>
                  ) : (
                    <>
                      <strong>Screen-Off Limitation (Web Browser):</strong> Standard web PWAs cannot
                      guarantee uninterrupted GPS while locked on iOS/Android. WAYLINE maximizes
                      reliability in browser mode using Screen Wake Lock, IndexedDB checkpointing,
                      and interruption recovery — and includes the Capacitor Android native project
                      (`android/`) for true screen-off Foreground Service tracking.
                    </>
                  )}
                </span>
                {isNativeCapacitorRuntime() && (
                  <div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void openNativeLocationSettings()}
                    >
                      Open Android Location Permissions
                    </Button>
                  </div>
                )}
              </div>
            </li>
          </ul>
        </Card>
      </div>

      <ConfirmModal
        open={confirmWipeOpen}
        title="Clear All Local Journey Data?"
        description="This permanently removes all trips, GPS track points, and pending sync queues stored in this browser's IndexedDB. Export CSV/GPX backups first if needed."
        confirmLabel="Clear All Local Data"
        danger
        onConfirm={() => {
          setConfirmWipeOpen(false);
          void onClearLocalData();
        }}
        onCancel={() => setConfirmWipeOpen(false)}
      />
    </div>
  );
}
