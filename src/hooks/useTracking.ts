import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  appendRawGpsPointLocal,
  appendTrackPointLocal,
  clearActiveSession,
  createUuid,
  db,
  getActiveSession,
  getTripPoints,
  saveActiveSession,
  type WaylineDatabase,
} from '../database/tripStorage';
import {
  calculateBearing,
  calculateRouteDistanceMeters,
  validateGpsPoint,
  type PointRejectionReason,
} from '../services/distance';
import {
  classifyGpsSignal,
  createLocationProvider,
  type LocationProvider,
} from '../services/gps';
import { saveTripAndQueueSync } from '../services/tripService';
import type {
  ActiveTrackingSession,
  ActivityType,
  GpsErrorInfo,
  GpsPermissionState,
  GpsPreferences,
  GpsReading,
  GpsSignalQuality,
  TrackPoint,
  Trip,
} from '../types/wayline';

interface WakeLockSentinelLike {
  released?: boolean;
  release: () => Promise<void>;
  addEventListener?: (event: string, listener: () => void) => void;
}

export interface FinishedJourneyDraft {
  tripId: string;
  activity: ActivityType;
  startedAtIso: string;
  endedAtIso: string;
  elapsedSeconds: number;
  activeDurationSeconds: number;
  pausedDurationSeconds: number;
  distanceMeters: number;
  maxSpeedMps: number;
  interruptionCount: number;
  points: TrackPoint[];
}

export interface UseTrackingConfig {
  activity: ActivityType;
  gpsPreferences: GpsPreferences;
  provider?: LocationProvider;
  database?: WaylineDatabase;
  onTripSaved?: (trip: Trip) => void;
}

const SUSPENSION_GAP_MS = 25_000;
const SIGNAL_LOSS_MS = 20_000;

export function useTracking({
  activity,
  gpsPreferences,
  provider: injectedProvider,
  database = db,
  onTripSaved,
}: UseTrackingConfig) {
  const providerRef = useRef<LocationProvider>(injectedProvider ?? createLocationProvider());
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);

  const [status, setStatus] = useState<'idle' | 'recording' | 'paused' | 'interrupted'>('idle');
  const [permission, setPermission] = useState<GpsPermissionState>('unknown');
  const [signalQuality, setSignalQuality] = useState<GpsSignalQuality>('searching');
  const [gpsError, setGpsError] = useState<GpsErrorInfo | null>(null);
  const [isRefreshingGps, setIsRefreshingGps] = useState(false);
  const [lastRejectionReason, setLastRejectionReason] = useState<PointRejectionReason | null>(null);
  const [rejectedPointCount, setRejectedPointCount] = useState(0);

  const [currentPosition, setCurrentPosition] = useState<GpsReading | null>(null);
  const [routePoints, setRoutePoints] = useState<TrackPoint[]>([]);
  const [distanceMeters, setDistanceMeters] = useState(0);
  const [currentSpeedMps, setCurrentSpeedMps] = useState(0);
  const [maxSpeedMps, setMaxSpeedMps] = useState(0);

  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [activeDurationSeconds, setActiveDurationSeconds] = useState(0);
  const [pausedDurationSeconds, setPausedDurationSeconds] = useState(0);

  const [wakeLockSupported] = useState<boolean>(
    () => typeof navigator !== 'undefined' && 'wakeLock' in navigator
  );
  const [wakeLockActive, setWakeLockActive] = useState(false);

  const [interruptionNotice, setInterruptionNotice] = useState<string | null>(null);
  const [recoverableSession, setRecoverableSession] = useState<{
    session: ActiveTrackingSession;
    points: TrackPoint[];
  } | null>(null);

  // Refs for synchronous access inside GPS callbacks & lifecycle listeners
  const statusRef = useRef<'idle' | 'recording' | 'paused' | 'interrupted'>('idle');
  const activityRef = useRef<ActivityType>(activity);
  const prefsRef = useRef<GpsPreferences>(gpsPreferences);
  const sessionRef = useRef<ActiveTrackingSession | null>(null);
  const pointsRef = useRef<TrackPoint[]>([]);
  const lastFixReceivedAtRef = useRef<number | null>(null);
  const hiddenAtRef = useRef<number | null>(null);
  const previewActiveRef = useRef<boolean>(false);
  const gpsErrorRef = useRef<GpsErrorInfo | null>(null);
  const currentPositionRef = useRef<GpsReading | null>(null);

  statusRef.current = status;
  activityRef.current = activity;
  prefsRef.current = gpsPreferences;
  gpsErrorRef.current = gpsError;
  currentPositionRef.current = currentPosition;

  // Query initial GPS permission
  useEffect(() => {
    let mounted = true;
    void providerRef.current.queryPermission().then((state) => {
      if (mounted) {
        setPermission(state);
        if (state === 'denied') setSignalQuality('denied');
        else if (state === 'unsupported') setSignalQuality('unavailable');
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Check IndexedDB for unfinished local session on mount
  useEffect(() => {
    let mounted = true;
    void (async () => {
      const existing = await getActiveSession(database);
      if (!mounted || !existing) return;
      const savedPoints = await getTripPoints(existing.trip_id, database);
      if (!mounted) return;
      setRecoverableSession({ session: existing, points: savedPoints });
    })();
    return () => {
      mounted = false;
    };
  }, [database]);

  // Wake Lock management (helps keep screen awake while tracking when enabled)
  const acquireWakeLock = useCallback(async () => {
    if (!prefsRef.current.keepScreenAwake) return;
    try {
      const nav = navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
      };
      if (nav.wakeLock && !wakeLockRef.current) {
        const sentinel = await nav.wakeLock.request('screen');
        wakeLockRef.current = sentinel;
        setWakeLockActive(true);
        sentinel.addEventListener?.('release', () => {
          wakeLockRef.current = null;
          setWakeLockActive(false);
        });
      }
    } catch {
      setWakeLockActive(false);
    }
  }, []);

  const releaseWakeLock = useCallback(async () => {
    if (wakeLockRef.current) {
      try {
        await wakeLockRef.current.release();
      } catch {
        // Ignore release errors
      }
      wakeLockRef.current = null;
    }
    setWakeLockActive(false);
  }, []);

  const persistSessionSnapshot = useCallback(
    async (session: ActiveTrackingSession) => {
      sessionRef.current = session;
      await saveActiveSession(session, database);
    },
    [database]
  );

  const computeTimersNow = useCallback((session: ActiveTrackingSession | null, nowMs: number) => {
    if (!session) {
      setElapsedSeconds(0);
      setActiveDurationSeconds(0);
      setPausedDurationSeconds(0);
      return { elapsed: 0, active: 0, paused: 0 };
    }

    const elapsedMs = Math.max(0, nowMs - session.started_at_ms);
    const activeMs =
      session.accumulated_active_ms +
      (session.status === 'recording' && session.active_segment_start_ms !== null
        ? Math.max(0, nowMs - session.active_segment_start_ms)
        : 0);
    const pausedMs =
      session.accumulated_paused_ms +
      (session.status === 'paused' && session.pause_segment_start_ms !== null
        ? Math.max(0, nowMs - session.pause_segment_start_ms)
        : 0);

    const elapsed = Math.floor(elapsedMs / 1000);
    const active = Math.floor(activeMs / 1000);
    const paused = Math.floor(pausedMs / 1000);

    setElapsedSeconds(elapsed);
    setActiveDurationSeconds(active);
    setPausedDurationSeconds(paused);
    return { elapsed, active, paused };
  }, []);

  // Process incoming GPS position updates
  const handleIncomingReading = useCallback(
    (reading: GpsReading) => {
      const nowMs = Date.now();
      lastFixReceivedAtRef.current = nowMs;

      setPermission('granted');
      setCurrentPosition(reading);

      const quality = classifyGpsSignal(reading.accuracy);
      setSignalQuality(quality);

      if (quality === 'poor') {
        setGpsError({
          code: 'poor_accuracy',
          title: 'Weak GPS Accuracy',
          message: `Current GPS accuracy is ±${Math.round(reading.accuracy ?? 0)}m (threshold ±${prefsRef.current.maxAccuracyMeters}m). Poor readings are filtered out to prevent false distance.`,
          timestamp: nowMs,
          recoverable: true,
        });
      } else {
        setGpsError((prev) =>
          prev && (prev.code === 'timeout' || prev.code === 'position_unavailable' || prev.code === 'poor_accuracy' || prev.code === 'signal_lost')
            ? null
            : prev
        );
      }

      if (reading.speed !== null && Number.isFinite(reading.speed)) {
        setCurrentSpeedMps(reading.speed);
      }

      const activeSession = sessionRef.current;
      if (statusRef.current !== 'recording' || !activeSession) {
        return;
      }

      const prevPoint = activeSession.last_accepted_point;
      const validation = validateGpsPoint(
        prevPoint,
        reading,
        activeSession.activity_type,
        prefsRef.current
      );

      // Persist raw GPS reading separately when configured
      if (prefsRef.current.saveRawPoints) {
        void appendRawGpsPointLocal(
          {
            id: createUuid(),
            trip_id: activeSession.trip_id,
            latitude: reading.latitude,
            longitude: reading.longitude,
            accuracy: reading.accuracy,
            altitude: reading.altitude,
            speed: reading.speed,
            recorded_at: new Date(reading.recordedAt).toISOString(),
            accepted: validation.accepted,
            rejection_reason: validation.reason,
          },
          database
        );
      }

      if (!validation.accepted) {
        setLastRejectionReason(validation.reason ?? null);
        setRejectedPointCount((c) => c + 1);
        return;
      }

      setLastRejectionReason(null);

      // Derive speed & heading when hardware did not report them
      const derivedSpeedMps =
        reading.speed !== null
          ? reading.speed
          : prevPoint && validation.impliedSpeedKmh > 0
            ? validation.impliedSpeedKmh / 3.6
            : 0;
      const derivedHeading =
        reading.heading !== null
          ? reading.heading
          : prevPoint
            ? calculateBearing(prevPoint, reading)
            : null;

      const trackPoint: TrackPoint = {
        id: createUuid(),
        trip_id: activeSession.trip_id,
        user_id: null,
        latitude: reading.latitude,
        longitude: reading.longitude,
        accuracy: reading.accuracy,
        altitude: reading.altitude,
        speed: derivedSpeedMps,
        heading: derivedHeading,
        recorded_at: new Date(reading.recordedAt).toISOString(),
        recorded_at_ms: reading.recordedAt,
        sequence_number: activeSession.sequence_number,
      };

      const nextPoints = [...pointsRef.current, trackPoint];
      const nextDistance = activeSession.distance_meters + validation.deltaMeters;
      const nextMaxSpeed = Math.max(activeSession.max_speed_mps, derivedSpeedMps);

      const updatedSession: ActiveTrackingSession = {
        ...activeSession,
        distance_meters: nextDistance,
        max_speed_mps: nextMaxSpeed,
        sequence_number: activeSession.sequence_number + 1,
        last_accepted_point: trackPoint,
        last_heartbeat_ms: nowMs,
      };

      pointsRef.current = nextPoints;
      sessionRef.current = updatedSession;

      setRoutePoints(nextPoints);
      setDistanceMeters(nextDistance);
      setCurrentSpeedMps(derivedSpeedMps);
      setMaxSpeedMps(nextMaxSpeed);

      void appendTrackPointLocal(trackPoint, database);
      void saveActiveSession(updatedSession, database);
    },
    [database]
  );

  const handleLocationError = useCallback((err: GpsErrorInfo) => {
    setGpsError(err);
    if (err.code === 'permission_denied') {
      setPermission('denied');
      setSignalQuality('denied');
    } else if (err.code === 'timeout') {
      setSignalQuality('timeout');
    } else {
      setSignalQuality('unavailable');
    }
  }, []);

  // Ensure live GPS watcher runs while on Live Tracking screen or during an active session
  const startGpsPreview = useCallback(() => {
    previewActiveRef.current = true;
    if (providerRef.current.isWatching()) return true;
    setSignalQuality((prev) => (prev === 'denied' ? 'denied' : 'searching'));
    return providerRef.current.startWatching(
      {
        enableHighAccuracy: prefsRef.current.enableHighAccuracy,
        maximumAge: 1500,
        timeout: prefsRef.current.gpsTimeoutMs,
        backgroundMode: statusRef.current === 'recording',
      },
      {
        onPosition: handleIncomingReading,
        onError: handleLocationError,
      }
    );
  }, [handleIncomingReading, handleLocationError]);

  const stopGpsPreview = useCallback(() => {
    previewActiveRef.current = false;
    // Only stop watcher when no journey is currently active
    if (statusRef.current === 'idle') {
      providerRef.current.stopWatching();
    }
  }, []);

  /**
   * Cleanly restarts the GPS watcher and requests a fresh position fix.
   * Solves Android/browser cases where Location was toggled ON after opening the app,
   * and switches cleanly between foreground preview and native background Foreground Service.
   */
  const refreshGps = useCallback(async (forceBackgroundMode?: boolean) => {
    setIsRefreshingGps(true);
    setSignalQuality('searching');
    setGpsError((prev) => (prev?.code === 'browser_suspended' ? prev : null));

    try {
      // Tear down any stale watcher handle before re-subscribing
      providerRef.current.stopWatching();

      const watchOptions = {
        enableHighAccuracy: prefsRef.current.enableHighAccuracy,
        maximumAge: 0,
        timeout: prefsRef.current.gpsTimeoutMs,
        backgroundMode: forceBackgroundMode ?? statusRef.current === 'recording',
      };

      providerRef.current.startWatching(watchOptions, {
        onPosition: handleIncomingReading,
        onError: handleLocationError,
      });

      // Also nudge hardware for an immediate single fix on web browsers
      if (!providerRef.current.supportsTrueBackgroundExecution && providerRef.current.isSupported()) {
        try {
          const reading = await providerRef.current.getCurrentPosition(watchOptions);
          handleIncomingReading(reading);
        } catch (err) {
          handleLocationError(err as GpsErrorInfo);
        }
      }
    } finally {
      window.setTimeout(() => setIsRefreshingGps(false), 600);
    }
  }, [handleIncomingReading, handleLocationError]);

  // Automatic GPS refresh when user turns Location ON (returns from quick-settings / Android settings)
  // or while waiting for initial GPS lock / recovering from GPS error
  useEffect(() => {
    const autoRecoverGps = () => {
      if (!previewActiveRef.current && statusRef.current === 'idle') return;
      const now = Date.now();
      const staleFix =
        lastFixReceivedAtRef.current === null || now - lastFixReceivedAtRef.current > 15_000;
      const hasRecoverableGpsError = Boolean(
        gpsErrorRef.current && gpsErrorRef.current.code !== 'browser_suspended'
      );

      if (!currentPositionRef.current || hasRecoverableGpsError || staleFix || !providerRef.current.isWatching()) {
        void refreshGps();
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        autoRecoverGps();
      }
    };

    window.addEventListener('focus', autoRecoverGps);
    window.addEventListener('online', autoRecoverGps);
    document.addEventListener('visibilitychange', handleVisibility);

    // Periodic automatic retry every 10s when GPS has no fix yet or errored
    // Note: Intentionally excludes 'permission_denied' to avoid spamming OS permission popups.
    const retryTimer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (!previewActiveRef.current && statusRef.current === 'idle') return;
      if (gpsErrorRef.current?.code === 'permission_denied') return;

      const hasGpsIssue =
        !currentPositionRef.current ||
        Boolean(
          gpsErrorRef.current &&
            (gpsErrorRef.current.code === 'position_unavailable' ||
              gpsErrorRef.current.code === 'timeout' ||
              gpsErrorRef.current.code === 'signal_lost')
        );
      if (hasGpsIssue) {
        void refreshGps();
      }
    }, 10_000);

    return () => {
      window.removeEventListener('focus', autoRecoverGps);
      window.removeEventListener('online', autoRecoverGps);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearInterval(retryTimer);
    };
  }, [refreshGps]);

  // Timestamp-driven timer & GPS signal loss / heartbeat watchdog
  useEffect(() => {
    if (status === 'idle') return;

    const timer = window.setInterval(() => {
      const nowMs = Date.now();
      const session = sessionRef.current;
      if (!session) return;

      computeTimersNow(session, nowMs);

      if (session.status === 'recording') {
        // Detect prolonged absence of GPS fixes while active
        if (
          lastFixReceivedAtRef.current !== null &&
          nowMs - lastFixReceivedAtRef.current > SIGNAL_LOSS_MS
        ) {
          setGpsError((prev) =>
            prev?.code === 'permission_denied'
              ? prev
              : {
                  code: 'signal_lost',
                  title: 'Temporary GPS Signal Loss',
                  message:
                    'No GPS update received for over 20 seconds. Move to an open area; WAYLINE will automatically continue recording once signal returns.',
                  timestamp: nowMs,
                  recoverable: true,
                }
          );
        }

        // Periodic heartbeat update in IndexedDB
        if (nowMs - session.last_heartbeat_ms > 5000) {
          const next = { ...session, last_heartbeat_ms: nowMs };
          sessionRef.current = next;
          void saveActiveSession(next, database);
        }
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [computeTimersNow, database, status]);

  // Browser suspension / screen-lock interruption detection & Wake Lock re-acquisition
  useEffect(() => {
    const handleVisibilityChange = () => {
      const nowMs = Date.now();
      const session = sessionRef.current;

      if (document.visibilityState === 'hidden') {
        hiddenAtRef.current = nowMs;
        if (session) {
          void saveActiveSession({ ...session, last_heartbeat_ms: nowMs }, database);
        }
        return;
      }

      // Returned to foreground
      if (session && session.status === 'recording') {
        void acquireWakeLock();

        // In native Capacitor Android/iOS apps with Foreground Service / CoreLocation background mode,
        // locking the screen does NOT suspend GPS delivery unless fixes actually stopped arriving.
        const hiddenDurationMs = hiddenAtRef.current ? nowMs - hiddenAtRef.current : 0;
        const lastFixGapMs = lastFixReceivedAtRef.current
          ? nowMs - lastFixReceivedAtRef.current
          : hiddenDurationMs;

        const gapThresholdMs = providerRef.current.supportsTrueBackgroundExecution
          ? SUSPENSION_GAP_MS * 3
          : SUSPENSION_GAP_MS;

        if (hiddenDurationMs >= gapThresholdMs && lastFixGapMs >= gapThresholdMs) {
          // Accurately flag browser/OS background suspension instead of hiding it
          const gapSeconds = Math.round(lastFixGapMs / 1000);
          const accumulatedActive =
            session.accumulated_active_ms +
            (session.active_segment_start_ms !== null
              ? Math.max(0, (hiddenAtRef.current ?? nowMs) - session.active_segment_start_ms)
              : 0);

          const reason = `Tracking was interrupted for ~${gapSeconds}s while the screen was locked or browser was backgrounded. Your prior route was saved locally.`;
          const interruptedSession: ActiveTrackingSession = {
            ...session,
            status: 'interrupted',
            accumulated_active_ms: accumulatedActive,
            active_segment_start_ms: null,
            last_heartbeat_ms: nowMs,
            interruption_count: session.interruption_count + 1,
            interruption_reason: reason,
          };

          sessionRef.current = interruptedSession;
          statusRef.current = 'interrupted';
          setStatus('interrupted');
          setSignalQuality('interrupted');
          setInterruptionNotice(reason);
          setGpsError({
            code: 'browser_suspended',
            title: 'Background Browser Suspension Detected',
            message: reason,
            timestamp: nowMs,
            recoverable: true,
          });
          computeTimersNow(interruptedSession, nowMs);
          void persistSessionSnapshot(interruptedSession);
        }
      }

      hiddenAtRef.current = null;
    };

    const handlePageHide = () => {
      if (sessionRef.current) {
        void saveActiveSession(
          { ...sessionRef.current, last_heartbeat_ms: Date.now() },
          database
        );
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [acquireWakeLock, computeTimersNow, database, persistSessionSnapshot]);

  // Clean up on unmount if idle
  useEffect(() => {
    return () => {
      void releaseWakeLock();
      providerRef.current.stopWatching();
    };
  }, [releaseWakeLock]);

  // Start a new journey (prevents duplicate tracking sessions)
  const startTracking = useCallback(async () => {
    if (statusRef.current !== 'idle' || sessionRef.current !== null) {
      return false;
    }

    const nowMs = Date.now();
    const tripId = createUuid();
    const initialPoints: TrackPoint[] = [];
    let firstPoint: TrackPoint | null = null;

    if (currentPosition) {
      const check = validateGpsPoint(null, currentPosition, activityRef.current, prefsRef.current);
      if (check.accepted) {
        firstPoint = {
          id: createUuid(),
          trip_id: tripId,
          user_id: null,
          latitude: currentPosition.latitude,
          longitude: currentPosition.longitude,
          accuracy: currentPosition.accuracy,
          altitude: currentPosition.altitude,
          speed: currentPosition.speed ?? 0,
          heading: currentPosition.heading,
          recorded_at: new Date(currentPosition.recordedAt).toISOString(),
          recorded_at_ms: currentPosition.recordedAt,
          sequence_number: 0,
        };
        initialPoints.push(firstPoint);
        await appendTrackPointLocal(firstPoint, database);
      }
    }

    const newSession: ActiveTrackingSession = {
      id: 'current',
      trip_id: tripId,
      activity_type: activityRef.current,
      status: 'recording',
      started_at_ms: nowMs,
      active_segment_start_ms: nowMs,
      accumulated_active_ms: 0,
      pause_segment_start_ms: null,
      accumulated_paused_ms: 0,
      distance_meters: 0,
      max_speed_mps: 0,
      sequence_number: initialPoints.length,
      last_accepted_point: firstPoint,
      last_heartbeat_ms: nowMs,
      interruption_count: 0,
      interruption_reason: null,
      start_location_name: '',
      end_location_name: '',
      notes: '',
    };

    pointsRef.current = initialPoints;
    sessionRef.current = newSession;
    statusRef.current = 'recording';
    lastFixReceivedAtRef.current = currentPosition ? nowMs : null;

    setRoutePoints(initialPoints);
    setDistanceMeters(0);
    setMaxSpeedMps(0);
    setRejectedPointCount(0);
    setLastRejectionReason(null);
    setInterruptionNotice(null);
    setRecoverableSession(null);
    setStatus('recording');
    computeTimersNow(newSession, nowMs);

    await persistSessionSnapshot(newSession);
    if (providerRef.current.supportsTrueBackgroundExecution) {
      // Elevate native Capacitor watcher into Foreground Location Service with persistent notification
      await refreshGps(true);
    } else {
      startGpsPreview();
    }
    await acquireWakeLock();
    return true;
  }, [
    acquireWakeLock,
    computeTimersNow,
    currentPosition,
    database,
    persistSessionSnapshot,
    refreshGps,
    startGpsPreview,
  ]);

  // Pause an active journey
  const pauseTracking = useCallback(async () => {
    const session = sessionRef.current;
    if (!session || statusRef.current !== 'recording') return;

    const nowMs = Date.now();
    const addedActive =
      session.active_segment_start_ms !== null
        ? Math.max(0, nowMs - session.active_segment_start_ms)
        : 0;

    const pausedSession: ActiveTrackingSession = {
      ...session,
      status: 'paused',
      accumulated_active_ms: session.accumulated_active_ms + addedActive,
      active_segment_start_ms: null,
      pause_segment_start_ms: nowMs,
      last_heartbeat_ms: nowMs,
    };

    statusRef.current = 'paused';
    setStatus('paused');
    setCurrentSpeedMps(0);
    computeTimersNow(pausedSession, nowMs);
    await persistSessionSnapshot(pausedSession);
    if (providerRef.current.supportsTrueBackgroundExecution) {
      // Step down native Foreground Service while paused to save battery
      await refreshGps(false);
    }
    await releaseWakeLock();
  }, [computeTimersNow, persistSessionSnapshot, refreshGps, releaseWakeLock]);

  // Resume from paused OR interrupted state
  const resumeTracking = useCallback(async () => {
    const session = sessionRef.current;
    if (!session || (statusRef.current !== 'paused' && statusRef.current !== 'interrupted')) {
      return;
    }

    const nowMs = Date.now();
    const addedPaused =
      session.status === 'paused' && session.pause_segment_start_ms !== null
        ? Math.max(0, nowMs - session.pause_segment_start_ms)
        : 0;

    const resumedSession: ActiveTrackingSession = {
      ...session,
      status: 'recording',
      active_segment_start_ms: nowMs,
      pause_segment_start_ms: null,
      accumulated_paused_ms: session.accumulated_paused_ms + addedPaused,
      last_heartbeat_ms: nowMs,
      interruption_reason: null,
    };

    statusRef.current = 'recording';
    lastFixReceivedAtRef.current = nowMs;
    setStatus('recording');
    setInterruptionNotice(null);
    setGpsError((prev) => (prev?.code === 'browser_suspended' ? null : prev));
    computeTimersNow(resumedSession, nowMs);

    await persistSessionSnapshot(resumedSession);
    if (providerRef.current.supportsTrueBackgroundExecution) {
      await refreshGps(true);
    } else {
      startGpsPreview();
    }
    await acquireWakeLock();
  }, [acquireWakeLock, computeTimersNow, persistSessionSnapshot, refreshGps, startGpsPreview]);

  // Stop & prepare draft for saving (does not wipe until saved or discarded)
  const buildFinishedDraft = useCallback((): FinishedJourneyDraft | null => {
    const session = sessionRef.current;
    if (!session) return null;

    const nowMs = Date.now();
    const timers = computeTimersNow(session, nowMs);
    const pts = [...pointsRef.current];
    const verifiedDistance = calculateRouteDistanceMeters(pts);

    return {
      tripId: session.trip_id,
      activity: session.activity_type,
      startedAtIso: new Date(session.started_at_ms).toISOString(),
      endedAtIso: new Date(nowMs).toISOString(),
      elapsedSeconds: timers.elapsed,
      activeDurationSeconds: timers.active,
      pausedDurationSeconds: timers.paused,
      distanceMeters: verifiedDistance,
      maxSpeedMps: session.max_speed_mps,
      interruptionCount: session.interruption_count,
      points: pts,
    };
  }, [computeTimersNow]);

  const resetLiveState = useCallback(async () => {
    statusRef.current = 'idle';
    sessionRef.current = null;
    pointsRef.current = [];
    lastFixReceivedAtRef.current = null;

    setStatus('idle');
    setRoutePoints([]);
    setDistanceMeters(0);
    setCurrentSpeedMps(0);
    setMaxSpeedMps(0);
    setElapsedSeconds(0);
    setActiveDurationSeconds(0);
    setPausedDurationSeconds(0);
    setInterruptionNotice(null);
    setRejectedPointCount(0);
    setLastRejectionReason(null);

    await clearActiveSession(database);
    if (providerRef.current.supportsTrueBackgroundExecution) {
      if (previewActiveRef.current) {
        await refreshGps(false);
      } else {
        providerRef.current.stopWatching();
      }
    }
    await releaseWakeLock();
  }, [database, refreshGps, releaseWakeLock]);

  const finishAndSaveTrip = useCallback(
    async (metadata: {
      startLocationName: string;
      endLocationName: string;
      notes: string;
      draftOverride?: FinishedJourneyDraft;
    }): Promise<Trip | null> => {
      const draft = metadata.draftOverride ?? buildFinishedDraft();
      if (!draft) return null;

      const first = draft.points[0] ?? null;
      const last = draft.points[draft.points.length - 1] ?? null;
      const nowIso = new Date().toISOString();

      const trip: Trip = {
        id: draft.tripId,
        user_id: null,
        activity_type: draft.activity,
        start_latitude: first?.latitude ?? null,
        start_longitude: first?.longitude ?? null,
        end_latitude: last?.latitude ?? null,
        end_longitude: last?.longitude ?? null,
        start_location_name: metadata.startLocationName.trim() || 'Start Point',
        end_location_name: metadata.endLocationName.trim() || 'Destination',
        distance_meters: draft.distanceMeters,
        duration_seconds: Math.max(1, draft.elapsedSeconds),
        active_duration_seconds: Math.max(1, draft.activeDurationSeconds),
        paused_duration_seconds: Math.max(0, draft.pausedDurationSeconds),
        started_at: draft.startedAtIso,
        ended_at: draft.endedAtIso,
        status: 'completed',
        notes: metadata.notes.trim(),
        point_count: draft.points.length,
        max_speed_mps: draft.maxSpeedMps,
        interruption_count: draft.interruptionCount,
        sync_status: 'local_only',
        created_at: draft.startedAtIso,
        updated_at: nowIso,
      };

      const saved = await saveTripAndQueueSync(trip, draft.points, database);
      await resetLiveState();
      setRecoverableSession(null);
      onTripSaved?.(saved);
      return saved;
    },
    [buildFinishedDraft, database, onTripSaved, resetLiveState]
  );

  const cancelTracking = useCallback(async () => {
    const tripId = sessionRef.current?.trip_id;
    if (tripId) {
      await database.track_points.where('trip_id').equals(tripId).delete();
      await database.raw_track_points.where('trip_id').equals(tripId).delete();
    }
    await resetLiveState();
  }, [database, resetLiveState]);

  // Restore unfinished local session after reload or browser eviction
  const restoreRecoverableSession = useCallback(async () => {
    if (!recoverableSession) return;
    const { session, points } = recoverableSession;
    const nowMs = Date.now();
    const gapSec = Math.max(0, Math.round((nowMs - session.last_heartbeat_ms) / 1000));

    const restored: ActiveTrackingSession = {
      ...session,
      status: 'interrupted',
      active_segment_start_ms: null,
      accumulated_active_ms:
        session.status === 'recording' && session.active_segment_start_ms !== null
          ? session.accumulated_active_ms +
            Math.max(0, session.last_heartbeat_ms - session.active_segment_start_ms)
          : session.accumulated_active_ms,
      interruption_count: session.interruption_count + 1,
      interruption_reason: `Session restored after reload/interruption (~${gapSec}s ago). Resume tracking or finish and save your recorded route.`,
      last_heartbeat_ms: nowMs,
    };

    pointsRef.current = points;
    sessionRef.current = restored;
    statusRef.current = 'interrupted';

    setRoutePoints(points);
    setDistanceMeters(calculateRouteDistanceMeters(points));
    setMaxSpeedMps(restored.max_speed_mps);
    setStatus('interrupted');
    setInterruptionNotice(restored.interruption_reason);
    setRecoverableSession(null);
    computeTimersNow(restored, nowMs);
    await persistSessionSnapshot(restored);
    startGpsPreview();
  }, [computeTimersNow, persistSessionSnapshot, recoverableSession, startGpsPreview]);

  const discardRecoverableSession = useCallback(async () => {
    if (!recoverableSession) return;
    const tripId = recoverableSession.session.trip_id;
    await database.track_points.where('trip_id').equals(tripId).delete();
    await database.raw_track_points.where('trip_id').equals(tripId).delete();
    await clearActiveSession(database);
    setRecoverableSession(null);
  }, [database, recoverableSession]);

  const averageSpeedMps = useMemo(() => {
    if (activeDurationSeconds <= 0 || distanceMeters <= 0) return 0;
    return distanceMeters / activeDurationSeconds;
  }, [activeDurationSeconds, distanceMeters]);

  return {
    status,
    permission,
    signalQuality,
    gpsError,
    isRefreshingGps,
    lastRejectionReason,
    rejectedPointCount,
    currentPosition,
    routePoints,
    distanceMeters,
    currentSpeedMps,
    averageSpeedMps,
    maxSpeedMps,
    elapsedSeconds,
    activeDurationSeconds,
    pausedDurationSeconds,
    wakeLockSupported,
    wakeLockActive,
    interruptionNotice,
    recoverableSession,
    supportsTrueBackgroundExecution: providerRef.current.supportsTrueBackgroundExecution,
    startGpsPreview,
    stopGpsPreview,
    refreshGps,
    startTracking,
    pauseTracking,
    resumeTracking,
    buildFinishedDraft,
    finishAndSaveTrip,
    cancelTracking,
    restoreRecoverableSession,
    discardRecoverableSession,
  };
}
