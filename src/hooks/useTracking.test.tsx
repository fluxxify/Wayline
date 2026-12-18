import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_USER_SETTINGS,
  getAllTripsLocal,
  saveActiveSession,
  WaylineDatabase,
} from '../database/tripStorage';
import type { LocationProvider, LocationProviderCallbacks, WatchOptions } from '../services/gps';
import type { GpsErrorInfo, GpsPermissionState, GpsReading } from '../types/wayline';
import { useTracking } from './useTracking';

class ControlledTestLocationProvider implements LocationProvider {
  public readonly name = 'Automated Test Location Provider';
  public readonly supportsTrueBackgroundExecution = false;
  private watching = false;
  private callbacks: LocationProviderCallbacks | null = null;
  public watchCalls = 0;

  public isSupported(): boolean {
    return true;
  }

  public async queryPermission(): Promise<GpsPermissionState> {
    return 'granted';
  }

  public async getCurrentPosition(_options: WatchOptions): Promise<GpsReading> {
    return {
      latitude: 14.5995,
      longitude: 120.9842,
      accuracy: 6,
      altitude: null,
      speed: 0,
      heading: 0,
      recordedAt: Date.now(),
    };
  }

  public startWatching(_options: WatchOptions, callbacks: LocationProviderCallbacks): boolean {
    if (this.watching) return false;
    this.watching = true;
    this.watchCalls += 1;
    this.callbacks = callbacks;
    return true;
  }

  public stopWatching(): void {
    this.watching = false;
    this.callbacks = null;
  }

  public isWatching(): boolean {
    return this.watching;
  }

  public emit(reading: GpsReading): void {
    this.callbacks?.onPosition(reading);
  }

  public emitError(error: GpsErrorInfo): void {
    this.callbacks?.onError(error);
  }
}

let testDb: WaylineDatabase;

beforeEach(() => {
  // Only fake Date so fake-indexeddb internal timers remain non-blocking
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-18T02:00:00.000Z'));
  testDb = new WaylineDatabase(`WaylineHookTestDB_${Math.random().toString(36).slice(2)}`);
});

afterEach(async () => {
  vi.useRealTimers();
  await testDb.delete();
});

describe('useTracking Lifecycle, Timers & Recovery (Automated Tests)', () => {
  it('records valid GPS movement, rejects poor accuracy, pauses/resumes timers accurately, and saves to IndexedDB', async () => {
    const provider = new ControlledTestLocationProvider();
    const { result } = renderHook(() =>
      useTracking({
        activity: 'walking',
        gpsPreferences: DEFAULT_USER_SETTINGS.gps_preferences,
        provider,
        database: testDb,
      })
    );

    const t0 = Date.now();

    // Start tracking & verify duplicate-start prevention
    await act(async () => {
      const started = await result.current.startTracking();
      expect(started).toBe(true);
      const duplicateStart = await result.current.startTracking();
      expect(duplicateStart).toBe(false);
    });

    expect(result.current.status).toBe('recording');
    expect(provider.watchCalls).toBe(1);

    // Emit valid start point + second point (~111m north over 80 seconds)
    act(() => {
      provider.emit({
        latitude: 14.5995,
        longitude: 120.9842,
        accuracy: 7,
        altitude: 10,
        speed: 1.4,
        heading: 0,
        recordedAt: t0,
      });
    });

    vi.setSystemTime(t0 + 80_000);
    act(() => {
      provider.emit({
        latitude: 14.6005,
        longitude: 120.9842,
        accuracy: 8,
        altitude: 10,
        speed: 1.4,
        heading: 0,
        recordedAt: t0 + 80_000,
      });
    });

    // Emit poor accuracy point (must be rejected)
    vi.setSystemTime(t0 + 85_000);
    act(() => {
      provider.emit({
        latitude: 14.6007,
        longitude: 120.9842,
        accuracy: 150,
        altitude: 10,
        speed: 1.4,
        heading: 0,
        recordedAt: t0 + 85_000,
      });
    });

    expect(result.current.routePoints).toHaveLength(2);
    expect(result.current.rejectedPointCount).toBe(1);
    expect(result.current.distanceMeters).toBeGreaterThan(108);
    expect(result.current.distanceMeters).toBeLessThan(115);

    // Pause for 30 seconds
    await act(async () => {
      await result.current.pauseTracking();
    });
    expect(result.current.status).toBe('paused');

    vi.setSystemTime(t0 + 115_000);

    // Resume for 10 seconds
    await act(async () => {
      await result.current.resumeTracking();
    });
    expect(result.current.status).toBe('recording');

    vi.setSystemTime(t0 + 125_000);

    // Finish and save journey
    await act(async () => {
      const saved = await result.current.finishAndSaveTrip({
        startLocationName: 'Start Gate',
        endLocationName: 'End Plaza',
        notes: 'Automated lifecycle test',
      });
      expect(saved).not.toBeNull();
      expect(saved?.point_count).toBe(2);
      expect(saved?.active_duration_seconds).toBe(95); // 85s + 10s active
      expect(saved?.paused_duration_seconds).toBe(30);
    });

    expect(result.current.status).toBe('idle');
    const savedTrips = await getAllTripsLocal(testDb);
    expect(savedTrips).toHaveLength(1);
    expect(savedTrips[0].start_location_name).toBe('Start Gate');
  });

  it('detects and restores an unfinished local session after page reload', async () => {
    const tripId = '11111111-1111-4111-8111-111111111111';
    const now = Date.now();

    await saveActiveSession(
      {
        id: 'current',
        trip_id: tripId,
        activity_type: 'motorcycle',
        status: 'recording',
        started_at_ms: now - 120_000,
        active_segment_start_ms: now - 120_000,
        accumulated_active_ms: 0,
        pause_segment_start_ms: null,
        accumulated_paused_ms: 0,
        distance_meters: 1500,
        max_speed_mps: 14,
        sequence_number: 1,
        last_accepted_point: null,
        last_heartbeat_ms: now - 40_000,
        interruption_count: 0,
        interruption_reason: null,
        start_location_name: '',
        end_location_name: '',
        notes: '',
      },
      testDb
    );

    const provider = new ControlledTestLocationProvider();
    const { result } = renderHook(() =>
      useTracking({
        activity: 'motorcycle',
        gpsPreferences: DEFAULT_USER_SETTINGS.gps_preferences,
        provider,
        database: testDb,
      })
    );

    await waitFor(() => {
      expect(result.current.recoverableSession).not.toBeNull();
    });

    await act(async () => {
      await result.current.restoreRecoverableSession();
    });

    expect(result.current.status).toBe('interrupted');
    expect(result.current.interruptionNotice).toContain('Session restored');
  });

  it('cleanly restarts GPS watcher and reacquires fix when refreshGps() is triggered', async () => {
    const provider = new ControlledTestLocationProvider();
    const { result } = renderHook(() =>
      useTracking({
        activity: 'motorcycle',
        gpsPreferences: DEFAULT_USER_SETTINGS.gps_preferences,
        provider,
        database: testDb,
      })
    );

    act(() => {
      result.current.startGpsPreview();
    });
    expect(provider.watchCalls).toBe(1);

    // Simulate GPS initially unavailable
    act(() => {
      provider.emitError({
        code: 'position_unavailable',
        title: 'GPS Signal Unavailable',
        message: 'Location disabled',
        timestamp: Date.now(),
        recoverable: true,
      });
    });
    expect(result.current.gpsError?.code).toBe('position_unavailable');

    // Trigger refreshGps() after user toggles Location ON
    await act(async () => {
      await result.current.refreshGps();
    });

    expect(provider.watchCalls).toBe(2);
    expect(result.current.gpsError).toBeNull();
    expect(result.current.currentPosition?.latitude).toBe(14.5995);
  });
});
