import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Crosshair,
  Flag,
  Layers,
  MapPin,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Square,
  Sun,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { ACTIVITY_MAP } from '../config/activities';
import { WaylineMap } from '../components/maps/WaylineMap';
import { ActivitySelector } from '../components/tracking/ActivitySelector';
import { SaveJourneyModal } from '../components/tracking/SaveJourneyModal';
import { Button, ConfirmModal, ErrorBanner, StatusPill } from '../components/ui/DesignSystem';
import type { FinishedJourneyDraft, useTracking } from '../hooks/useTracking';
import { openNativeLocationSettings } from '../services/capacitorLocationBridge';
import {
  formatCoordinates,
  formatDistance,
  formatDurationHms,
  formatSpeed,
} from '../services/distance';
import type {
  ActivityType,
  DistanceUnit,
  GpsSignalQuality,
  MapStyleId,
} from '../types/wayline';

type TrackerHandle = ReturnType<typeof useTracking>;

interface LiveTrackingProps {
  tracker: TrackerHandle;
  activity: ActivityType;
  onSelectActivity: (activity: ActivityType) => void;
  unit: DistanceUnit;
  mapStyle: MapStyleId;
  onChangeMapStyle: (style: MapStyleId) => void;
  keepScreenAwake: boolean;
  onToggleKeepScreenAwake: (enabled: boolean) => void;
  showAccuracyCircle: boolean;
  isOnline: boolean;
  onNotify: (tone: 'success' | 'error' | 'info', text: string) => void;
  onOpenSavedTrip: (tripId: string) => void;
}

const MAP_STYLE_CYCLE: MapStyleId[] = ['dark', 'standard', 'satellite'];

function signalTone(quality: GpsSignalQuality): 'emerald' | 'blue' | 'amber' | 'rose' | 'neutral' {
  switch (quality) {
    case 'excellent':
      return 'emerald';
    case 'good':
      return 'blue';
    case 'fair':
    case 'searching':
    case 'timeout':
      return 'amber';
    case 'poor':
    case 'denied':
    case 'unavailable':
    case 'interrupted':
      return 'rose';
    default:
      return 'neutral';
  }
}

function signalLabel(quality: GpsSignalQuality, accuracy: number | null): string {
  switch (quality) {
    case 'excellent':
      return `GPS Strong ±${Math.round(accuracy ?? 0)}m`;
    case 'good':
      return `GPS Good ±${Math.round(accuracy ?? 0)}m`;
    case 'fair':
      return `GPS Fair ±${Math.round(accuracy ?? 0)}m`;
    case 'poor':
      return `GPS Weak ±${Math.round(accuracy ?? 0)}m`;
    case 'denied':
      return 'GPS Permission Denied';
    case 'timeout':
      return 'GPS Timeout';
    case 'unavailable':
      return 'GPS Unavailable';
    case 'interrupted':
      return 'Session Interrupted';
    default:
      return 'Acquiring GPS…';
  }
}

export function LiveTracking({
  tracker,
  activity,
  onSelectActivity,
  unit,
  mapStyle,
  onChangeMapStyle,
  keepScreenAwake,
  onToggleKeepScreenAwake,
  showAccuracyCircle,
  isOnline,
  onNotify,
  onOpenSavedTrip,
}: LiveTrackingProps) {
  const [autoFollow, setAutoFollow] = useState(true);
  const [recenterSignal, setRecenterSignal] = useState(0);
  const [pendingDraft, setPendingDraft] = useState<FinishedJourneyDraft | null>(null);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);

  // Start watching GPS when entering Live Tracking screen
  useEffect(() => {
    tracker.startGpsPreview();
    return () => {
      tracker.stopGpsPreview();
    };
  }, [tracker.startGpsPreview, tracker.stopGpsPreview]);

  const handleRecenter = () => {
    setAutoFollow(true);
    setRecenterSignal((n) => n + 1);
    if (!tracker.currentPosition) {
      void tracker.refreshGps();
    }
  };

  const handleRefreshGps = () => {
    setAutoFollow(true);
    setRecenterSignal((n) => n + 1);
    void tracker.refreshGps();
    onNotify('info', 'Refreshing GPS signal…');
  };

  const handleCycleStyle = () => {
    const idx = MAP_STYLE_CYCLE.indexOf(mapStyle);
    const next = MAP_STYLE_CYCLE[(idx + 1) % MAP_STYLE_CYCLE.length];
    onChangeMapStyle(next);
  };

  const handleStart = async () => {
    const started = await tracker.startTracking();
    if (started) {
      setAutoFollow(true);
      onNotify('info', 'Live GPS journey tracking started.');
    }
  };

  const handleStopAndFinish = () => {
    const draft = tracker.buildFinishedDraft();
    if (draft) {
      setPendingDraft(draft);
    }
  };

  const handleSaveJourney = async (meta: {
    startLocationName: string;
    endLocationName: string;
    notes: string;
  }) => {
    const saved = await tracker.finishAndSaveTrip({
      ...meta,
      draftOverride: pendingDraft ?? undefined,
    });
    setPendingDraft(null);
    if (saved) {
      onNotify('success', 'Journey saved locally to IndexedDB.');
      onOpenSavedTrip(saved.id);
    }
  };

  const handleDiscardJourney = async () => {
    setPendingDraft(null);
    await tracker.cancelTracking();
    onNotify('info', 'Active journey discarded.');
  };

  const startPoint = tracker.routePoints[0] ?? null;
  const activityDef = ACTIVITY_MAP[activity];

  return (
    <div className="relative flex-1 w-full h-[calc(100dvh-4.25rem)] lg:h-screen overflow-hidden bg-[#081021]">
      {/* Full-Screen Interactive OpenStreetMap */}
      <WaylineMap
        mapStyle={mapStyle}
        currentPosition={tracker.currentPosition}
        routePoints={tracker.routePoints}
        routeColor={activityDef.routeColor}
        autoFollow={autoFollow}
        recenterSignal={recenterSignal}
        onUserPan={() => setAutoFollow(false)}
        showAccuracyCircle={showAccuracyCircle}
        showStartEndMarkers
        showEndMarker={false}
        className="w-full h-full"
      />

      {/* Top Overlay: Status Pills, Coordinates, Alerts & Recovery */}
      <div className="pointer-events-none absolute top-3 left-3 right-16 sm:right-20 z-20 flex flex-col gap-2 max-w-xl">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#081021]/90 backdrop-blur-xl border border-[#1e3358] shadow-lg">
            <StatusPill
              tone={signalTone(tracker.signalQuality)}
              pulse={tracker.status === 'recording'}
            >
              {signalLabel(tracker.signalQuality, tracker.currentPosition?.accuracy ?? null)}
            </StatusPill>

            <span
              className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                isOnline
                  ? 'bg-slate-800/80 text-slate-300 border-slate-700'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
              }`}
            >
              {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              {isOnline ? 'Online' : 'Offline'}
            </span>

            {tracker.status !== 'idle' && (
              <StatusPill
                tone={
                  tracker.status === 'recording'
                    ? 'emerald'
                    : tracker.status === 'interrupted'
                      ? 'rose'
                      : 'amber'
                }
                pulse={tracker.status === 'recording'}
              >
                {tracker.status === 'recording'
                  ? 'Recording'
                  : tracker.status === 'interrupted'
                    ? 'Interrupted'
                    : 'Paused'}
              </StatusPill>
            )}
          </div>

          {tracker.currentPosition && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#081021]/88 backdrop-blur-xl border border-[#1e3358] text-xs font-mono text-slate-200 shadow-lg">
              <MapPin className="w-3.5 h-3.5 text-blue-400" />
              <span>
                {formatCoordinates(
                  tracker.currentPosition.latitude,
                  tracker.currentPosition.longitude
                )}
              </span>
            </div>
          )}
        </div>

        {/* Unfinished Session Recovery Banner */}
        {tracker.recoverableSession && tracker.status === 'idle' && (
          <div className="pointer-events-auto">
            <ErrorBanner
              tone="blue"
              title="Unfinished Local Journey Found"
              message={`WAYLINE recovered an unfinished ${
                ACTIVITY_MAP[tracker.recoverableSession.session.activity_type].label
              } session with ${
                tracker.recoverableSession.points.length
              } saved GPS points from local storage.`}
              action={
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => void tracker.restoreRecoverableSession()}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restore Session
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void tracker.discardRecoverableSession()}
                  >
                    Discard
                  </Button>
                </div>
              }
            />
          </div>
        )}

        {/* Browser Suspension / Screen-Off Interruption Notice */}
        {tracker.interruptionNotice && (
          <div className="pointer-events-auto">
            <ErrorBanner
              tone="amber"
              title="Tracking Interrupted by Browser / Screen Lock"
              message={tracker.interruptionNotice}
              action={
                tracker.status === 'interrupted' ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => void tracker.resumeTracking()}
                    >
                      <Play className="w-3.5 h-3.5" />
                      Resume Journey
                    </Button>
                    <Button size="sm" variant="secondary" onClick={handleStopAndFinish}>
                      <Flag className="w-3.5 h-3.5" />
                      Finish & Save
                    </Button>
                  </div>
                ) : undefined
              }
            />
          </div>
        )}

        {/* Explicit GPS Error Banner (Permission Denied, Unavailable, Timeout, Poor Accuracy) */}
        {tracker.gpsError && tracker.gpsError.code !== 'browser_suspended' && (
          <div className="pointer-events-auto">
            <ErrorBanner
              tone={tracker.gpsError.code === 'permission_denied' ? 'rose' : 'amber'}
              title={tracker.gpsError.title}
              message={tracker.gpsError.message}
              action={
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={handleRefreshGps}
                    disabled={tracker.isRefreshingGps}
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${tracker.isRefreshingGps ? 'animate-spin' : ''}`}
                    />
                    {tracker.isRefreshingGps ? 'Refreshing…' : 'Refresh GPS'}
                  </Button>
                  {tracker.supportsTrueBackgroundExecution && (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => void openNativeLocationSettings()}
                    >
                      Open App Location Settings
                    </Button>
                  )}
                </div>
              }
            />
          </div>
        )}
      </div>

      {/* Right Floating Map Controls: Map Style, Wake Lock, Manual Recenter */}
      <div className="pointer-events-auto absolute right-3 top-20 z-20 flex flex-col gap-2">
        <button
          type="button"
          onClick={handleCycleStyle}
          title={`Map Layer: ${mapStyle}`}
          className="w-12 h-12 rounded-2xl bg-[#081021]/92 hover:bg-[#112240] backdrop-blur-xl border border-[#1e3358] text-slate-200 flex flex-col items-center justify-center shadow-xl transition cursor-pointer"
        >
          <Layers className="w-4 h-4 text-blue-400" />
          <span className="text-[10px] font-bold capitalize mt-0.5 leading-none">{mapStyle}</span>
        </button>

        <button
          type="button"
          onClick={() => onToggleKeepScreenAwake(!keepScreenAwake)}
          title={
            tracker.wakeLockSupported
              ? keepScreenAwake
                ? 'Keep Screen Awake ON (prevents screen lock throttling while tracking)'
                : 'Keep Screen Awake OFF'
              : 'Screen Wake Lock not supported by this browser'
          }
          className={`w-12 h-12 rounded-2xl bg-[#081021]/92 hover:bg-[#112240] backdrop-blur-xl border flex flex-col items-center justify-center shadow-xl transition cursor-pointer ${
            keepScreenAwake
              ? 'border-blue-500/70 text-blue-400'
              : 'border-[#1e3358] text-slate-400'
          }`}
        >
          <Sun className="w-4 h-4" />
          <span className="text-[9px] font-bold mt-0.5 leading-none">
            {tracker.wakeLockActive ? 'Awake' : keepScreenAwake ? 'Wake' : 'Sleep'}
          </span>
        </button>

        <button
          type="button"
          onClick={handleRefreshGps}
          title="Refresh GPS signal"
          className="w-12 h-12 rounded-2xl bg-[#081021]/92 hover:bg-[#112240] backdrop-blur-xl border border-[#1e3358] text-slate-200 flex flex-col items-center justify-center shadow-xl transition cursor-pointer"
        >
          <RefreshCw
            className={`w-4 h-4 text-emerald-400 ${tracker.isRefreshingGps ? 'animate-spin' : ''}`}
          />
          <span className="text-[9px] font-bold mt-0.5 leading-none">GPS</span>
        </button>

        <button
          type="button"
          onClick={handleRecenter}
          title="Recenter map on GPS location"
          className={`w-12 h-12 rounded-2xl bg-[#081021]/92 hover:bg-[#112240] backdrop-blur-xl border flex items-center justify-center shadow-xl transition cursor-pointer ${
            autoFollow ? 'border-blue-500/70 text-blue-400' : 'border-[#1e3358] text-slate-200'
          }`}
        >
          <Crosshair className="w-5 h-5" />
        </button>
      </div>

      {/* Bottom Tracking Control HUD */}
      <div className="pointer-events-none absolute bottom-3 inset-x-3 z-20 flex justify-center">
        <div className="pointer-events-auto w-full max-w-2xl rounded-2xl bg-[#081021]/94 backdrop-blur-xl border border-[#1e3358] p-4 shadow-2xl space-y-3.5 text-slate-100">
          {/* Activity Selector (locked during active tracking to preserve data integrity) */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Activity
            </span>
            {startPoint && (
              <span className="text-[11px] font-mono text-emerald-400 truncate">
                Start: {formatCoordinates(startPoint.latitude, startPoint.longitude)}
              </span>
            )}
          </div>
          <ActivitySelector
            selected={activity}
            disabled={tracker.status !== 'idle'}
            onSelect={onSelectActivity}
          />

          {/* Live Metrics Grid */}
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            <div className="rounded-xl bg-[#0f1b33] border border-[#1e3358] px-3 py-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Distance
              </div>
              <div className="text-lg sm:text-xl font-black tabular-nums text-white mt-0.5">
                {formatDistance(tracker.distanceMeters, unit)}
              </div>
              <div className="text-[10px] text-slate-400 tabular-nums">
                {Math.round(tracker.distanceMeters)} m · {tracker.routePoints.length} pts
              </div>
            </div>

            <div className="rounded-xl bg-[#0f1b33] border border-[#1e3358] px-3 py-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Active Time
              </div>
              <div className="text-lg sm:text-xl font-black font-mono tabular-nums text-white mt-0.5">
                {formatDurationHms(tracker.activeDurationSeconds)}
              </div>
              <div className="text-[10px] text-slate-400 font-mono tabular-nums">
                Elapsed {formatDurationHms(tracker.elapsedSeconds)}
              </div>
            </div>

            <div className="rounded-xl bg-[#0f1b33] border border-[#1e3358] px-3 py-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Speed
              </div>
              <div className="text-lg sm:text-xl font-black tabular-nums text-white mt-0.5">
                {formatSpeed(tracker.currentSpeedMps, unit)}
              </div>
              <div className="text-[10px] text-slate-400 tabular-nums">
                Avg {formatSpeed(tracker.averageSpeedMps, unit)}
              </div>
            </div>

            <div className="hidden sm:block rounded-xl bg-[#0f1b33] border border-[#1e3358] px-3 py-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Paused Time
              </div>
              <div className="text-lg sm:text-xl font-black font-mono tabular-nums text-white mt-0.5">
                {formatDurationHms(tracker.pausedDurationSeconds)}
              </div>
              <div className="text-[10px] text-slate-400 tabular-nums">
                Filtered: {tracker.rejectedPointCount}
              </div>
            </div>
          </div>

          {/* Transparent Background / Screen-Off Notice (Native Capacitor vs Web PWA) */}
          <div className="flex items-start gap-2 px-3 py-2 rounded-xl bg-[#0f1b33]/90 border border-[#1e3358] text-[11px] text-slate-300 leading-snug">
            {tracker.supportsTrueBackgroundExecution ? (
              <Sun className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
            ) : keepScreenAwake && tracker.wakeLockActive ? (
              <Sun className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
            ) : (
              <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
            )}
            <span>
              {tracker.supportsTrueBackgroundExecution
                ? 'Native Background GPS Active: Android Foreground Service keeps recording your route even when your screen is locked. All points save offline to IndexedDB.'
                : keepScreenAwake && tracker.wakeLockActive
                  ? 'Keep Screen Awake is active to prevent mobile OS suspension. All accepted GPS points checkpoint locally to IndexedDB.'
                  : 'Browser PWA Notice: iOS and Android may pause web GPS when the screen locks. Enable Keep Screen Awake (sun icon) in browser mode, or use the WAYLINE Android APK for screen-off tracking.'}
            </span>
          </div>

          {/* Primary Touch-Friendly Action Controls */}
          {tracker.status === 'idle' ? (
            <Button
              variant="primary"
              size="lg"
              fullWidth
              onClick={() => void handleStart()}
              className="py-3.5 text-base font-bold"
            >
              <Play className="w-5 h-5 fill-current" />
              Start Journey
            </Button>
          ) : (
            <div className="grid grid-cols-3 gap-2.5">
              {tracker.status === 'recording' ? (
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={() => void tracker.pauseTracking()}
                >
                  <Pause className="w-4 h-4" />
                  Pause
                </Button>
              ) : (
                <Button
                  variant="primary"
                  size="lg"
                  onClick={() => void tracker.resumeTracking()}
                >
                  <Play className="w-4 h-4 fill-current" />
                  Resume
                </Button>
              )}

              <Button
                variant="primary"
                size="lg"
                onClick={handleStopAndFinish}
                className="bg-emerald-600 hover:bg-emerald-500 border-emerald-500/40"
              >
                <Flag className="w-4 h-4" />
                Finish
              </Button>

              <Button
                variant="danger"
                size="lg"
                onClick={() => setConfirmCancelOpen(true)}
              >
                <Square className="w-4 h-4" />
                Stop
              </Button>
            </div>
          )}

          {tracker.lastRejectionReason && tracker.status === 'recording' && (
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <AlertTriangle className="w-3 h-3 text-amber-400" />
              <span>
                Last GPS filter action: <strong className="text-slate-300">{tracker.lastRejectionReason.replace(/_/g, ' ')}</strong>
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Save Finished Journey Modal */}
      {pendingDraft && (
        <SaveJourneyModal
          draft={pendingDraft}
          unit={unit}
          onSave={handleSaveJourney}
          onDiscard={() => void handleDiscardJourney()}
          onCancelModal={() => setPendingDraft(null)}
        />
      )}

      {/* Confirm Stop / Cancel Modal */}
      <ConfirmModal
        open={confirmCancelOpen}
        title="Stop & Discard Current Journey?"
        description="Stopping without finishing will discard the currently recorded GPS points. To keep this journey in your history, choose Finish instead."
        confirmLabel="Discard Journey"
        cancelLabel="Keep Recording"
        danger
        onConfirm={() => {
          setConfirmCancelOpen(false);
          void handleDiscardJourney();
        }}
        onCancel={() => setConfirmCancelOpen(false)}
      />
    </div>
  );
}
