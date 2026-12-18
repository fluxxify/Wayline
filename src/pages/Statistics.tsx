import { BarChart3, Clock, Compass, Navigation, Route, Trophy } from 'lucide-react';
import { ACTIVITY_LIST, ACTIVITY_MAP } from '../config/activities';
import { ActivityIcon } from '../components/ui/ActivityIcon';
import { Button, Card, EmptyState } from '../components/ui/DesignSystem';
import {
  formatDistance,
  formatDurationCompact,
} from '../services/distance';
import { computeJourneyStatistics } from '../services/tripService';
import type { DistanceUnit, Trip } from '../types/wayline';

interface StatisticsProps {
  trips: Trip[];
  unit: DistanceUnit;
  onStartTracking: () => void;
  onOpenTrip: (tripId: string) => void;
}

export function Statistics({
  trips,
  unit,
  onStartTracking,
  onOpenTrip,
}: StatisticsProps) {
  const stats = computeJourneyStatistics(trips);
  const totalHours = (stats.totalDurationSeconds / 3600).toFixed(1);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[var(--wayline-text)]">
          Travel Statistics
        </h1>
        <p className="text-sm text-[var(--wayline-text-muted)]">
          Aggregated exclusively from your actual recorded GPS journeys
        </p>
      </div>

      {/* Primary Totals */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <Card className="p-4">
          <div className="flex items-center justify-between text-[var(--wayline-text-muted)]">
            <span className="text-xs font-semibold">Total Distance</span>
            <Route className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-xl sm:text-2xl font-black tabular-nums mt-2">
            {formatDistance(stats.totalDistanceMeters, unit)}
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-[var(--wayline-text-muted)]">
            <span className="text-xs font-semibold">Total Journeys</span>
            <Compass className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-xl sm:text-2xl font-black tabular-nums mt-2">
            {stats.totalTrips}
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-[var(--wayline-text-muted)]">
            <span className="text-xs font-semibold">Travel Hours</span>
            <Clock className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-xl sm:text-2xl font-black tabular-nums mt-2">
            {totalHours} h
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-[var(--wayline-text-muted)]">
            <span className="text-xs font-semibold">Average Distance</span>
            <BarChart3 className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-xl sm:text-2xl font-black tabular-nums mt-2">
            {formatDistance(stats.averageDistanceMeters, unit)}
          </div>
        </Card>

        <Card className="p-4 col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between text-[var(--wayline-text-muted)]">
            <span className="text-xs font-semibold">Longest Journey</span>
            <Trophy className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-xl sm:text-2xl font-black tabular-nums mt-2">
            {stats.longestTrip
              ? formatDistance(stats.longestTrip.distance_meters, unit)
              : formatDistance(0, unit)}
          </div>
        </Card>
      </div>

      {trips.length === 0 ? (
        <EmptyState
          icon={<BarChart3 className="w-6 h-6" />}
          title="No Statistics Available Yet"
          description="WAYLINE never shows fake or placeholder metrics. Record your first walk, run, motorcycle ride, drive, or commute to populate real analytics."
          action={
            <Button variant="primary" size="sm" onClick={onStartTracking}>
              <Navigation className="w-3.5 h-3.5" />
              Start Live Tracking
            </Button>
          }
        />
      ) : (
        <>
          {/* Per-Activity Breakdown Cards */}
          <div>
            <h2 className="text-base font-bold text-[var(--wayline-text)] mb-3">
              Distance by Activity
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {ACTIVITY_LIST.map((activity) => {
                const row = stats.byActivity[activity.id];
                return (
                  <Card key={activity.id} className="p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center">
                          <ActivityIcon activity={activity.id} className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-sm font-bold text-[var(--wayline-text)]">
                            {activity.label}
                          </div>
                          <div className="text-xs text-[var(--wayline-text-muted)]">
                            {row.tripCount} {row.tripCount === 1 ? 'journey' : 'journeys'}
                          </div>
                        </div>
                      </div>
                      <span className="text-xs font-bold text-blue-400 tabular-nums">
                        {row.percentage.toFixed(0)}%
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between">
                      <span className="text-xl font-black tabular-nums text-[var(--wayline-text)]">
                        {formatDistance(row.distanceMeters, unit)}
                      </span>
                      <span className="text-xs text-[var(--wayline-text-muted)]">
                        {formatDurationCompact(row.durationSeconds)}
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
                  </Card>
                );
              })}
            </div>
          </div>

          {/* Highlighted Longest Journey */}
          {stats.longestTrip && (
            <Card className="p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-blue-600/15 border border-blue-500/30 text-blue-400 flex items-center justify-center shrink-0">
                  <Trophy className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-blue-400">
                    Longest Recorded Journey
                  </div>
                  <div className="text-base font-bold text-[var(--wayline-text)] mt-0.5">
                    {stats.longestTrip.start_location_name} →{' '}
                    {stats.longestTrip.end_location_name}
                  </div>
                  <div className="text-xs text-[var(--wayline-text-muted)] mt-0.5">
                    {ACTIVITY_MAP[stats.longestTrip.activity_type].label} ·{' '}
                    {formatDistance(stats.longestTrip.distance_meters, unit)} ·{' '}
                    {formatDurationCompact(stats.longestTrip.active_duration_seconds)}
                  </div>
                </div>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onOpenTrip(stats.longestTrip!.id)}
              >
                Inspect Route
              </Button>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
