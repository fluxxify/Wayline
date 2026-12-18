import type {
  GpsErrorInfo,
  GpsPermissionState,
  GpsReading,
  GpsSignalQuality,
} from '../types/wayline';
import {
  CapacitorBackgroundGeolocationProvider,
  isNativeCapacitorRuntime,
} from './capacitorLocationBridge';

export interface WatchOptions {
  enableHighAccuracy: boolean;
  maximumAge: number;
  timeout: number;
  /** Enables native Android Foreground Service / iOS background tracking when actively recording */
  backgroundMode?: boolean;
}

export interface LocationProviderCallbacks {
  onPosition: (reading: GpsReading) => void;
  onError: (error: GpsErrorInfo) => void;
}

/**
 * Abstract LocationProvider contract.
 * Implemented by WebGeolocationProvider for PWA foreground tracking and
 * designed to accept a Capacitor native background location provider in Phase 10
 * (Android Foreground Service / iOS CoreLocation allowsBackgroundLocationUpdates).
 */
export interface LocationProvider {
  readonly name: string;
  readonly supportsTrueBackgroundExecution: boolean;
  isSupported(): boolean;
  queryPermission(): Promise<GpsPermissionState>;
  getCurrentPosition(options: WatchOptions): Promise<GpsReading>;
  startWatching(options: WatchOptions, callbacks: LocationProviderCallbacks): boolean;
  stopWatching(): void;
  isWatching(): boolean;
}

export function classifyGpsSignal(accuracy: number | null): GpsSignalQuality {
  if (accuracy === null || !Number.isFinite(accuracy)) return 'fair';
  if (accuracy <= 15) return 'excellent';
  if (accuracy <= 35) return 'good';
  if (accuracy <= 65) return 'fair';
  return 'poor';
}

export function mapGeolocationError(err: Pick<GeolocationPositionError, 'code' | 'message'>): GpsErrorInfo {
  const now = Date.now();
  // 1 = PERMISSION_DENIED, 2 = POSITION_UNAVAILABLE, 3 = TIMEOUT
  if (err.code === 1) {
    return {
      code: 'permission_denied',
      title: 'Location Permission Denied',
      message:
        'WAYLINE needs permission to access your GPS location. Enable Location permissions in your browser or device settings, then try again.',
      timestamp: now,
      recoverable: true,
    };
  }
  if (err.code === 2) {
    return {
      code: 'position_unavailable',
      title: 'GPS Signal Unavailable',
      message:
        'Your device cannot determine its GPS position right now. Ensure GPS/Location Services are enabled and move toward an open sky.',
      timestamp: now,
      recoverable: true,
    };
  }
  return {
    code: 'timeout',
    title: 'GPS Signal Timed Out',
    message:
      'Waiting for a GPS satellite fix took longer than expected. WAYLINE will continue listening for the next valid position.',
    timestamp: now,
    recoverable: true,
  };
}

function toGpsReading(pos: GeolocationPosition): GpsReading {
  const { latitude, longitude, accuracy, altitude, speed, heading } = pos.coords;
  return {
    latitude,
    longitude,
    accuracy: typeof accuracy === 'number' && Number.isFinite(accuracy) ? accuracy : null,
    altitude: typeof altitude === 'number' && Number.isFinite(altitude) ? altitude : null,
    speed:
      typeof speed === 'number' && Number.isFinite(speed) && speed >= 0 ? speed : null,
    heading:
      typeof heading === 'number' && Number.isFinite(heading) && heading >= 0
        ? heading
        : null,
    recordedAt: typeof pos.timestamp === 'number' && pos.timestamp > 0 ? pos.timestamp : Date.now(),
  };
}

/**
 * Browser Geolocation API provider with strict single-watcher enforcement.
 * Prevents duplicate navigator.geolocation.watchPosition() instances and cleans up reliably.
 */
export class WebGeolocationProvider implements LocationProvider {
  public readonly name = 'Browser Geolocation API';
  public readonly supportsTrueBackgroundExecution = false;

  private activeWatchId: number | null = null;
  private geo: Geolocation | null;

  constructor(geolocationOverride?: Geolocation | null) {
    if (geolocationOverride !== undefined) {
      this.geo = geolocationOverride;
    } else if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      this.geo = navigator.geolocation;
    } else {
      this.geo = null;
    }
  }

  public isSupported(): boolean {
    return this.geo !== null;
  }

  public isWatching(): boolean {
    return this.activeWatchId !== null;
  }

  public async queryPermission(): Promise<GpsPermissionState> {
    if (!this.isSupported()) return 'unsupported';
    try {
      if (typeof navigator !== 'undefined' && 'permissions' in navigator && navigator.permissions?.query) {
        const result = await navigator.permissions.query({ name: 'geolocation' });
        if (result.state === 'granted' || result.state === 'denied' || result.state === 'prompt') {
          return result.state;
        }
      }
    } catch {
      // Safari / some browsers throw on permissions.query('geolocation')
    }
    return 'unknown';
  }

  public getCurrentPosition(options: WatchOptions): Promise<GpsReading> {
    return new Promise((resolve, reject) => {
      if (!this.geo) {
        reject({
          code: 'unsupported',
          title: 'Geolocation Not Supported',
          message: 'This browser does not support the Geolocation API.',
          timestamp: Date.now(),
          recoverable: false,
        } satisfies GpsErrorInfo);
        return;
      }

      this.geo.getCurrentPosition(
        (pos) => resolve(toGpsReading(pos)),
        (err) => reject(mapGeolocationError(err)),
        {
          enableHighAccuracy: options.enableHighAccuracy,
          maximumAge: options.maximumAge,
          timeout: options.timeout,
        }
      );
    });
  }

  /**
   * Starts watching location. Returns false if a watcher is already active (duplicate watcher guard)
   * or if geolocation is unsupported.
   */
  public startWatching(options: WatchOptions, callbacks: LocationProviderCallbacks): boolean {
    if (this.activeWatchId !== null) {
      return false;
    }

    if (!this.geo) {
      callbacks.onError({
        code: 'unsupported',
        title: 'Geolocation Unsupported',
        message: 'Your browser does not provide GPS location access.',
        timestamp: Date.now(),
        recoverable: false,
      });
      return false;
    }

    this.activeWatchId = this.geo.watchPosition(
      (pos) => {
        callbacks.onPosition(toGpsReading(pos));
      },
      (err) => {
        callbacks.onError(mapGeolocationError(err));
      },
      {
        enableHighAccuracy: options.enableHighAccuracy,
        maximumAge: options.maximumAge,
        timeout: options.timeout,
      }
    );

    return true;
  }

  public stopWatching(): void {
    if (this.activeWatchId !== null && this.geo) {
      this.geo.clearWatch(this.activeWatchId);
    }
    this.activeWatchId = null;
  }
}

/**
 * Selects the optimal LocationProvider for the current runtime:
 * - Native Capacitor Android/iOS app -> CapacitorBackgroundGeolocationProvider (true screen-off Foreground Service)
 * - Web Browser / PWA -> WebGeolocationProvider (navigator.geolocation.watchPosition)
 */
export function createLocationProvider(): LocationProvider {
  if (isNativeCapacitorRuntime()) {
    return new CapacitorBackgroundGeolocationProvider();
  }
  return new WebGeolocationProvider();
}
