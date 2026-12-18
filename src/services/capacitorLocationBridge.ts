import { Capacitor, registerPlugin } from '@capacitor/core';
import type {
  BackgroundGeolocationPlugin,
  CallbackError,
  Location,
} from '@capacitor-community/background-geolocation';
import type {
  GpsErrorInfo,
  GpsPermissionState,
  GpsReading,
} from '../types/wayline';
import type {
  LocationProvider,
  LocationProviderCallbacks,
  WatchOptions,
} from './gps';

const BackgroundGeolocation = registerPlugin<BackgroundGeolocationPlugin>(
  'BackgroundGeolocation'
);

export function isNativeCapacitorRuntime(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export async function openNativeLocationSettings(): Promise<boolean> {
  if (!isNativeCapacitorRuntime()) return false;
  try {
    await BackgroundGeolocation.openSettings();
    return true;
  } catch {
    return false;
  }
}

function mapNativeLocation(location: Location): GpsReading {
  return {
    latitude: location.latitude,
    longitude: location.longitude,
    accuracy:
      typeof location.accuracy === 'number' && Number.isFinite(location.accuracy)
        ? location.accuracy
        : null,
    altitude:
      typeof location.altitude === 'number' && Number.isFinite(location.altitude)
        ? location.altitude
        : null,
    speed:
      typeof location.speed === 'number' &&
      Number.isFinite(location.speed) &&
      location.speed >= 0
        ? location.speed
        : null,
    heading:
      typeof location.bearing === 'number' &&
      Number.isFinite(location.bearing) &&
      location.bearing >= 0
        ? location.bearing
        : null,
    recordedAt:
      typeof location.time === 'number' && location.time > 0
        ? location.time
        : Date.now(),
  };
}

function mapNativeError(error: CallbackError): GpsErrorInfo {
  const now = Date.now();
  if (error.code === 'NOT_AUTHORIZED') {
    return {
      code: 'permission_denied',
      title: 'Background Location Permission Required',
      message:
        'Grant "Allow all the time" location access in Android App Settings so WAYLINE can record your route while the screen is locked.',
      timestamp: now,
      recoverable: true,
    };
  }
  return {
    code: 'position_unavailable',
    title: 'Native GPS Service Error',
    message:
      error.message ||
      'Android location services could not acquire a GPS fix. Ensure Location is enabled on your device.',
    timestamp: now,
    recoverable: true,
  };
}

/**
 * Native Capacitor Background Geolocation Provider (Android Foreground Service / iOS CoreLocation).
 * Keeps recording GPS coordinates reliably even when the phone screen is locked or app is backgrounded,
 * using a persistent Android foreground notification as required by Android OS policies.
 */
export class CapacitorBackgroundGeolocationProvider implements LocationProvider {
  public readonly name = 'Capacitor Native Background Geolocation';
  public readonly supportsTrueBackgroundExecution = true;

  private plugin: BackgroundGeolocationPlugin;
  private nativeCheck: () => boolean;
  private activeWatcherId: string | null = null;
  private pendingStart = false;
  private stopRequestedBeforeResolve = false;

  constructor(
    pluginOverride?: BackgroundGeolocationPlugin,
    isNativeOverride?: () => boolean
  ) {
    this.plugin = pluginOverride ?? BackgroundGeolocation;
    this.nativeCheck = isNativeOverride ?? isNativeCapacitorRuntime;
  }

  public isSupported(): boolean {
    return this.nativeCheck();
  }

  public isWatching(): boolean {
    return this.activeWatcherId !== null || this.pendingStart;
  }

  public async queryPermission(): Promise<GpsPermissionState> {
    if (!this.isSupported()) return 'unsupported';
    // Native plugin requests fine + background permissions when addWatcher runs with requestPermissions: true
    return 'prompt';
  }

  public getCurrentPosition(options: WatchOptions): Promise<GpsReading> {
    return new Promise((resolve, reject) => {
      if (!this.isSupported()) {
        reject({
          code: 'unsupported',
          title: 'Native Runtime Unavailable',
          message: 'Capacitor native geolocation is only available inside the installed Android/iOS app.',
          timestamp: Date.now(),
          recoverable: false,
        } satisfies GpsErrorInfo);
        return;
      }

      let settled = false;
      let tempId: string | null = null;

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        if (tempId) {
          void this.plugin.removeWatcher({ id: tempId });
        }
        reject({
          code: 'timeout',
          title: 'GPS Signal Timed Out',
          message: 'Timed out waiting for initial native GPS fix.',
          timestamp: Date.now(),
          recoverable: true,
        } satisfies GpsErrorInfo);
      }, options.timeout);

      void this.plugin
        .addWatcher(
          {
            requestPermissions: true,
            stale: false,
            distanceFilter: 0,
          },
          (location, error) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            if (tempId) {
              void this.plugin.removeWatcher({ id: tempId });
            }
            if (error || !location) {
              reject(mapNativeError(error ?? new Error('No native location received')));
              return;
            }
            resolve(mapNativeLocation(location));
          }
        )
        .then((id) => {
          tempId = id;
          if (settled) {
            void this.plugin.removeWatcher({ id });
          }
        })
        .catch((err) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          reject(mapNativeError(err instanceof Error ? err : new Error(String(err))));
        });
    });
  }

  public startWatching(
    _options: WatchOptions,
    callbacks: LocationProviderCallbacks
  ): boolean {
    if (this.activeWatcherId !== null || this.pendingStart) {
      return false;
    }

    if (!this.isSupported()) {
      callbacks.onError({
        code: 'unsupported',
        title: 'Native Runtime Unavailable',
        message: 'Capacitor background geolocation requires the native Android/iOS app.',
        timestamp: Date.now(),
        recoverable: false,
      });
      return false;
    }

    this.pendingStart = true;
    this.stopRequestedBeforeResolve = false;

    void this.plugin
      .addWatcher(
        {
          backgroundTitle: 'WAYLINE — Recording Journey',
          backgroundMessage:
            'GPS tracking is active even with your screen locked. Tap to return to WAYLINE.',
          requestPermissions: true,
          stale: false,
          distanceFilter: 2,
        },
        (location, error) => {
          if (error) {
            // If Android rejected permission or location is disabled, release watcher handle
            // so automatic refresh / manual retry can cleanly re-subscribe once GPS is turned on.
            if (error.code === 'NOT_AUTHORIZED' && this.activeWatcherId !== null) {
              const staleId = this.activeWatcherId;
              this.activeWatcherId = null;
              void this.plugin.removeWatcher({ id: staleId });
            }
            callbacks.onError(mapNativeError(error));
            return;
          }
          if (location) {
            callbacks.onPosition(mapNativeLocation(location));
          }
        }
      )
      .then((watcherId) => {
        this.pendingStart = false;
        if (this.stopRequestedBeforeResolve) {
          this.stopRequestedBeforeResolve = false;
          void this.plugin.removeWatcher({ id: watcherId });
          return;
        }
        this.activeWatcherId = watcherId;
      })
      .catch((err) => {
        this.pendingStart = false;
        this.activeWatcherId = null;
        callbacks.onError(
          mapNativeError(err instanceof Error ? err : new Error(String(err)))
        );
      });

    return true;
  }

  public stopWatching(): void {
    if (this.pendingStart) {
      this.stopRequestedBeforeResolve = true;
      this.pendingStart = false;
      return;
    }
    if (this.activeWatcherId !== null) {
      const id = this.activeWatcherId;
      this.activeWatcherId = null;
      void this.plugin.removeWatcher({ id });
    }
  }
}

// Keep alias for backwards compatibility with earlier imports
export { CapacitorBackgroundGeolocationProvider as CapacitorLocationProviderBlueprint };
