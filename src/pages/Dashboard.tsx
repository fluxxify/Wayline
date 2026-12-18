import {
  ArrowRight,
  Clock,
  Compass,
  MapPin,
  Navigation,
  Route,
  Trophy,
} from 'lucide-react';
import { ACTIVITY_LIST, ACTIVITY_MAP } from '../config/activities';
import { WaylineMap } from '../components/maps/WaylineMap';
import { ActivityIcon } from '../components/ui/ActivityIcon';
import { Button, Card, EmptyState, SkeletonCard, StatusPill } from '../components/ui/DesignSystem';
import {
  formatDateTime,
  formatDistance,
  formatDurationCompact,
} from '../services/distance';
import { computeJourneyStatistics } from '../services/tripService';
import type {
  DistanceUnit,
  MapStyleId,
  Trip,
  TripWithPoints,
} from '../types/wayline';

interface DashboardProps {
  trips: Trip[];
  latestTripWithPoints: TripWithPoints | null;
  loading: boolean;
  unit: DistanceUnit;
  mapStyle: MapStyleId;
  trackingStatus: 'idle' | 'recording' | 'paused' | 'interrupted';
  onStartQuickTrack: () => void;
  onOpenTrip: (tripId: string) => void;
  onViewAllHistory: () => void;
}

export function Dashboard({
  trips,
  latestTripWithPoints,
  loading,
  unit,
  mapStyle,
  trackingStatus,
  onStartQuickTrack,
  onOpenTrip,
  onViewAllHistory,
}: DashboardProps) {
  const stats = computeJourneyStatistics(trips);
  const recentTrips = trips.slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Header & Quick Start Action */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold uppercase tracking-[0.2em] text-blue-500">
              WAYLINE
            </span>
            <span className="text-xs text-[var(--wayline-text-muted)]">· Personal GPS System</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--wayline-text)] mt-1">
            Journey Dashboard
          </h1>
          <p className="text-sm text-[var(--wayline-text-muted)] mt-0.5">
            Every Move. Every Route. Every Journey.
          </p>
        </div>

        <Button variant="primary" size="lg" onClick={onStartQuickTrack} className="shrink-0">
          <Navigation className="w-4 h-4" />
          {trackingStatus !== 'idle' ? 'Resume Live Map' : 'Quick Start Tracking'}
        </Button>
      </div>

      {/* KPI Metric Cards */}
      {loading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <Card className="p-4 sm:p-5">
            <div className="flex items-center justify-between text-[var(--wayline-text-muted)]">
              <span className="text-xs font-semibold">Total Distance</span>
              <Route className="w-4 h-4 text-blue-400" />
            </div>
            <div className="mt-2.5 text-2xl sm:text-3xl font-black tabular-nums text-[var(--wayline-text)]">
              {formatDistance(stats.totalDistanceMeters, unit)}
            </div>
            <p className="text-xs text-[var(--wayline-text-muted)] mt-1">
              Avg {formatDistance(stats.averageDistanceMeters, unit)} / journey
            </p>
          </Card>

          <Card className="p-4 sm:p-5">
            <div className="flex items-center justify-between text-[var(--wayline-text-muted)]">
              <span className="text-xs font-semibold">Total Journeys</span>
              <Compass className="w-4 h-4 text-blue-400" />
            </div>
            <div className="mt-2.5 text-2xl sm:text-3xl font-black tabular-nums text-[var(--wayline-text)]">
              {stats.totalTrips}
            </div>
            <p className="text-xs text-[var(--wayline-text-muted)] mt-1">
              Saved personal routes
            </p>
          </Card>

          <Card className="p-4 sm:p-5">
            <div className="flex items-center justify-between text-[var(--wayline-text-muted)]">
              <span className="text-xs font-semibold">Travel Duration</span>
              <Clock className="w-4 h-4 text-blue-400" />
            </div>
            <div className="mt-2.5 text-2xl sm:text-3xl font-black tabular-nums text-[var(--wayline-text)]">
              {formatDurationCompact(stats.totalDurationSeconds)}
            </div>
            <p className="text-xs text-[var(--wayline-text-muted)] mt-1">
              Active: {formatDurationCompact(stats.totalActiveDurationSeconds)}
            </p>
          </Card>

          <Card className="p-4 sm:p-5">
            <div className="flex items-center justify-between text-[var(--wayline-text-muted)]">
              <span className="text-xs font-semibold">Longest Journey</span>
              <Trophy className="w-4 h-4 text-blue-400" />
            </div>
            <div className="mt-2.5 text-2xl sm:text-3xl font-black tabular-nums text-[var(--wayline-text)]">
              {stats.longestTrip
                ? formatDistance(stats.longestTrip.distance_meters, unit)
                : formatDistance(0, unit)}
            </div>
            <p className="text-xs text-[var(--wayline-text-muted)] mt-1 truncate">
              {stats.longestTrip
                ? ACTIVITY_MAP[stats.longestTrip.activity_type].label
                : 'No journeys recorded yet'}
            </p>
          </Card>
        </div>
      )}

      {/* Main Grid: Recent Route Preview + Activity Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Recent Route Preview */}
        <Card className="lg:col-span-7 overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[var(--wayline-border)] flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-[var(--wayline-text)]">
                Recent Route Preview
              </h2>
              <p className="text-xs text-[var(--wayline-text-muted)]">
                {latestTripWithPoints
                  ? `${latestTripWithPoints.start_location_name} → ${latestTripWithPoints.end_location_name}`
                  : 'Your most recently recorded GPS route will appear here'}
              </p>
            </div>
            {latestTripWithPoints && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onOpenTrip(latestTripWithPoints.id)}
              >
                Inspect
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>

          {latestTripWithPoints && latestTripWithPoints.points.length > 0 ? (
            <div className="relative h-64 sm:h-72 w-full">
              <WaylineMap
                mapStyle={mapStyle}
                routePoints={latestTripWithPoints.points}
                routeColor={ACTIVITY_MAP[latestTripWithPoints.activity_type].routeColor}
                showStartEndMarkers
                showEndMarker
                fitRouteOnLoad
                interactive={false}
              />
              <div className="absolute bottom-3 left-3 z-10 flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#081021]/90 backdrop-blur-md border border-[#1e3358] text-xs text-slate-100">
                <ActivityIcon
                  activity={latestTripWithPoints.activity_type}
                  className="w-3.5 h-3.5 text-blue-400"
                />
                <span className="font-bold">
                  {formatDistance(latestTripWithPoints.distance_meters, unit)}
                </span>
                <span className="text-slate-400">·</span>
                <span className="text-slate-300">
                  {formatDurationCompact(latestTripWithPoints.active_duration_seconds)}
                </span>
              </div>
            </div>
          ) : (
            <div className="p-6 flex-1 flex items-center justify-center">
              <EmptyState
                icon={<MapPin className="w-6 h-6" />}
                title="No Route Recorded Yet"
                description="Start your first live GPS journey to map your real movement, distance, and duration on OpenStreetMap."
                action={
                  <Button variant="primary" size="sm" onClick={onStartQuickTrack}>
                    <Navigation className="w-3.5 h-3.5" />
                    Start First Journey
                  </Button>
                }
              />
            </div>
          )}
        </Card>

        {/* Activity Breakdown */}
        <Card className="lg:col-span-5 p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-[var(--wayline-text)]">Activity Breakdown</h2>
              <p className="text-xs text-[var(--wayline-text-muted)]">
                Calculated from saved journeys
              </p>
            </div>
          </div>

          <div className="space-y-3.5 flex-1">
            {ACTIVITY_LIST.map((activity) => {
              const row = stats.byActivity[activity.id];
              return (
                <div key={activity.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 font-semibold text-[var(--wayline-text)]">
                      <ActivityIcon activity={activity.id} className="w-3.5 h-3.5 text-blue-400" />
                      {activity.label}
                      <span className="text-[var(--wayline-text-muted)] font-normal">
                        ({row.tripCount})
                      </span>
                    </span>
                    <span className="font-bold tabular-nums text-[var(--wayline-text)]">
                      {formatDistance(row.distanceMeters, unit)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--wayline-surface-muted)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.min(100, row.percentage)}%`,
                        backgroundColor: activity.routeColor,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {/* Recent Journeys */}
      <Card className="overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--wayline-border)] flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-[var(--wayline-text)]">Recent Journeys</h2>
            <p className="text-xs text-[var(--wayline-text-muted)]">
              Tap any journey to inspect its complete GPS route and export data
            </p>
          </div>
          {trips.length > 0 && (
            <Button variant="ghost" size="sm" onClick={onViewAllHistory}>
              View All
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          )}
        </div>

        {recentTrips.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Route className="w-6 h-6" />}
              title="Your Journey Log Is Empty"
              description="All statistics and history entries come strictly from your actual recorded journeys."
            />
          </div>
        ) : (
          <div className="divide-y divide-[var(--wayline-border)]">
            {recentTrips.map((trip) => {
              const act = ACTIVITY_MAP[trip.activity_type];
              return (
                <button
                  key={trip.id}
                  type="button"
                  onClick={() => onOpenTrip(trip.id)}
                  className="w-full px-5 py-4 flex items-center justify-between gap-4 hover:bg-[var(--wayline-surface-muted)]/60 transition text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center shrink-0">
                      <ActivityIcon activity={trip.activity_type} className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[var(--wayline-text)] truncate">
                        {trip.start_location_name} → {trip.end_location_name}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--wayline-text-muted)] mt-0.5">
                        <span>{act.label}</span>
                        <span>·</span>
                        <span>{formatDateTime(trip.started_at)}</span>
                        <span>·</span>
                        <span>{formatDurationCompact(trip.active_duration_seconds)}</span>
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0 flex flex-col items-end gap-1">
                    <span className="text-sm font-black tabular-nums text-[var(--wayline-text)]">
                      {formatDistance(trip.distance_meters, unit)}
                    </span>
                    <StatusPill
                      tone={trip.sync_status === 'synced' ? 'emerald' : 'blue'}
                      dot={false}
                    >
                      {trip.sync_status === 'synced' ? 'Synced' : 'Saved Locally'}
                    </StatusPill>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
