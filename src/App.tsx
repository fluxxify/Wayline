import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { AppShell } from './components/layout/AppShell';
import { ToastStack, type ToastMessage } from './components/ui/DesignSystem';
import {
  DEFAULT_USER_SETTINGS,
  migrateLegacyLocalStorageTrips,
} from './database/tripStorage';
import { useNetworkStatus } from './hooks/useNetworkStatus';
import { usePwa } from './hooks/usePwa';
import { useTracking } from './hooks/useTracking';
import { Dashboard } from './pages/Dashboard';
import { LiveTracking } from './pages/LiveTracking';
import { Settings } from './pages/Settings';
import { Statistics } from './pages/Statistics';
import { TripDetails } from './pages/TripDetails';
import { TripHistory } from './pages/TripHistory';
import { getCurrentAuthState, getSupabaseClient } from './services/supabase';
import {
  clearAllLocalData,
  deleteTripAndQueueSync,
  getAllTripsLocal,
  getPendingSyncItems,
  getTripWithPointsLocal,
  getUserSettings,
  syncPendingChanges,
  updateSettingsAndQueueSync,
} from './services/tripService';
import type {
  ActivityType,
  NavigationPage,
  Trip,
  TripWithPoints,
  UserSettings,
} from './types/wayline';

export default function App() {
  const [page, setPage] = useState<NavigationPage>('dashboard');
  const [activity, setActivity] = useState<ActivityType>('motorcycle');
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_USER_SETTINGS);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [latestTripWithPoints, setLatestTripWithPoints] = useState<TripWithPoints | null>(null);
  const [selectedTrip, setSelectedTrip] = useState<TripWithPoints | null>(null);
  const [loading, setLoading] = useState(true);

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const syncInFlightRef = useRef(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const { isOnline } = useNetworkStatus();
  const pwa = usePwa();

  const pushToast = useCallback((tone: ToastMessage['tone'], text: string) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, tone, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const refreshLocalData = useCallback(async () => {
    const [loadedTrips, loadedSettings, pending] = await Promise.all([
      getAllTripsLocal(),
      getUserSettings(),
      getPendingSyncItems(),
    ]);

    setTrips(loadedTrips);
    setSettings(loadedSettings);
    setPendingSyncCount(pending.length);

    if (loadedTrips.length > 0) {
      const latest = await getTripWithPointsLocal(loadedTrips[0].id);
      setLatestTripWithPoints(latest);
    } else {
      setLatestTripWithPoints(null);
    }
  }, []);

  const refreshAuth = useCallback(async () => {
    const state = await getCurrentAuthState();
    setAuthUser(state.user);
  }, []);

  const runCloudSync = useCallback(
    async (silent = false) => {
      if (syncInFlightRef.current) return;
      syncInFlightRef.current = true;
      setSyncing(true);
      try {
        const res = await syncPendingChanges();
        await refreshLocalData();
        if (!silent) {
          if (res.skippedReason) {
            pushToast('info', res.skippedReason);
          } else if (res.failedItems > 0) {
            pushToast('error', `Sync finished with ${res.failedItems} failed item(s). Will retry automatically.`);
          } else {
            pushToast(
              'success',
              `Cloud sync complete (${res.syncedTrips} uploaded, ${res.pulledTrips} pulled).`
            );
          }
        }
      } finally {
        syncInFlightRef.current = false;
        setSyncing(false);
      }
    },
    [pushToast, refreshLocalData]
  );

  // Initial load + legacy migration + auth subscription
  useEffect(() => {
    let active = true;
    void (async () => {
      await migrateLegacyLocalStorageTrips();
      await Promise.all([refreshLocalData(), refreshAuth()]);
      if (active) setLoading(false);
    })();

    const client = getSupabaseClient();
    const subscription = client?.auth.onAuthStateChange((_event, session) => {
      setAuthUser(session?.user ?? null);
    });

    return () => {
      active = false;
      subscription?.data.subscription.unsubscribe();
    };
  }, [refreshAuth, refreshLocalData]);

  // Apply light / dark theme class on document root
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'light') {
      root.classList.remove('dark');
    } else {
      root.classList.add('dark');
    }
  }, [settings.theme]);

  // Automatic cloud sync when returning online
  useEffect(() => {
    if (isOnline && authUser && settings.auto_sync) {
      void runCloudSync(true);
    }
  }, [authUser, isOnline, runCloudSync, settings.auto_sync]);

  // Show offline-ready notification once when SW caches app shell
  useEffect(() => {
    if (pwa.offlineReady) {
      pushToast('success', 'WAYLINE is ready for offline use.');
      pwa.dismissOfflineReady();
    }
  }, [pwa, pushToast]);

  const tracker = useTracking({
    activity,
    gpsPreferences: settings.gps_preferences,
    onTripSaved: () => {
      void refreshLocalData().then(() => {
        if (isOnline && authUser && settings.auto_sync) {
          void runCloudSync(true);
        }
      });
    },
  });

  const handleOpenTrip = async (tripId: string) => {
    const detailed = await getTripWithPointsLocal(tripId);
    if (!detailed) {
      pushToast('error', 'Journey could not be loaded.');
      return;
    }
    setSelectedTrip(detailed);
    setPage('details');
  };

  const handleDeleteTrip = async (tripId: string) => {
    await deleteTripAndQueueSync(tripId);
    setSelectedTrip(null);
    setPage('history');
    await refreshLocalData();
    if (isOnline && authUser && settings.auto_sync) {
      void runCloudSync(true);
    }
  };

  const handleUpdateSettings = async (updates: Partial<UserSettings>) => {
    const next = await updateSettingsAndQueueSync({
      ...updates,
      user_id: authUser?.id ?? settings.user_id,
    });
    setSettings(next);
    const pending = await getPendingSyncItems();
    setPendingSyncCount(pending.length);
  };

  const handleClearLocalData = async () => {
    if (tracker.status !== 'idle') {
      await tracker.cancelTracking();
    }
    await clearAllLocalData();
    setSelectedTrip(null);
    await refreshLocalData();
    pushToast('info', 'All local IndexedDB journey data cleared.');
  };

  return (
    <>
      <AppShell
        currentPage={page}
        onNavigate={(nextPage) => {
          setPage(nextPage);
          if (nextPage !== 'details') setSelectedTrip(null);
        }}
        trackingStatus={tracker.status}
        activeDurationSeconds={tracker.activeDurationSeconds}
        isOnline={isOnline}
        pendingSyncCount={pendingSyncCount}
        canInstallPwa={pwa.canInstall}
        onInstallPwa={() => void pwa.promptInstall()}
        onDismissInstall={pwa.dismissInstallBanner}
        needSwUpdate={pwa.needRefresh}
        onApplySwUpdate={() => void pwa.applyUpdate()}
        onDismissSwUpdate={pwa.dismissUpdate}
        fullBleed={page === 'tracking'}
      >
        {page === 'dashboard' && (
          <Dashboard
            trips={trips}
            latestTripWithPoints={latestTripWithPoints}
            loading={loading}
            unit={settings.distance_unit}
            mapStyle={settings.map_preferences.style}
            trackingStatus={tracker.status}
            onStartQuickTrack={() => setPage('tracking')}
            onOpenTrip={(id) => void handleOpenTrip(id)}
            onViewAllHistory={() => setPage('history')}
          />
        )}

        {page === 'tracking' && (
          <LiveTracking
            tracker={tracker}
            activity={activity}
            onSelectActivity={setActivity}
            unit={settings.distance_unit}
            mapStyle={settings.map_preferences.style}
            onChangeMapStyle={(style) =>
              void handleUpdateSettings({
                map_preferences: { ...settings.map_preferences, style },
              })
            }
            keepScreenAwake={settings.gps_preferences.keepScreenAwake}
            onToggleKeepScreenAwake={(enabled) =>
              void handleUpdateSettings({
                gps_preferences: { ...settings.gps_preferences, keepScreenAwake: enabled },
              })
            }
            showAccuracyCircle={settings.map_preferences.showAccuracyCircle}
            isOnline={isOnline}
            onNotify={pushToast}
            onOpenSavedTrip={(id) => void handleOpenTrip(id)}
          />
        )}

        {page === 'history' && (
          <TripHistory
            trips={trips}
            unit={settings.distance_unit}
            onOpenTrip={(id) => void handleOpenTrip(id)}
            onStartTracking={() => setPage('tracking')}
          />
        )}

        {page === 'details' && selectedTrip && (
          <TripDetails
            trip={selectedTrip}
            unit={settings.distance_unit}
            mapStyle={settings.map_preferences.style}
            onBack={() => setPage('history')}
            onDelete={handleDeleteTrip}
            onNotify={pushToast}
          />
        )}

        {page === 'statistics' && (
          <Statistics
            trips={trips}
            unit={settings.distance_unit}
            onStartTracking={() => setPage('tracking')}
            onOpenTrip={(id) => void handleOpenTrip(id)}
          />
        )}

        {page === 'settings' && (
          <Settings
            settings={settings}
            trips={trips}
            authUser={authUser}
            isOnline={isOnline}
            pendingSyncCount={pendingSyncCount}
            syncing={syncing}
            onUpdateSettings={handleUpdateSettings}
            onSyncNow={() => runCloudSync(false)}
            onAuthChanged={refreshAuth}
            onClearLocalData={handleClearLocalData}
            canInstallPwa={pwa.canInstall}
            isPwaInstalled={pwa.isInstalled}
            onInstallPwa={pwa.promptInstall}
            onNotify={pushToast}
          />
        )}
      </AppShell>

      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </>
  );
}
