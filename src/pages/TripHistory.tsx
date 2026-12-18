import { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Calendar,
  ChevronRight,
  Clock,
  Filter,
  Navigation,
  Route,
  Search,
} from 'lucide-react';
import { ACTIVITY_LIST, ACTIVITY_MAP } from '../config/activities';
import { ActivityIcon } from '../components/ui/ActivityIcon';
import { Button, Card, EmptyState, StatusPill } from '../components/ui/DesignSystem';
import {
  formatDateTime,
  formatDistance,
  formatDurationCompact,
} from '../services/distance';
import { filterAndSortTrips } from '../services/tripService';
import type {
  DistanceUnit,
  Trip,
  TripFilterOptions,
} from '../types/wayline';

interface TripHistoryProps {
  trips: Trip[];
  unit: DistanceUnit;
  onOpenTrip: (tripId: string) => void;
  onStartTracking: () => void;
}

export function TripHistory({
  trips,
  unit,
  onOpenTrip,
  onStartTracking,
}: TripHistoryProps) {
  const [filter, setFilter] = useState<TripFilterOptions>({
    search: '',
    activity: 'all',
    dateFrom: '',
    dateTo: '',
    sortBy: 'newest',
  });

  const filteredTrips = useMemo(() => filterAndSortTrips(trips, filter), [trips, filter]);

  const hasActiveFilters =
    filter.search.trim() !== '' ||
    filter.activity !== 'all' ||
    filter.dateFrom !== '' ||
    filter.dateTo !== '';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--wayline-text)]">
            Trip History
          </h1>
          <p className="text-sm text-[var(--wayline-text-muted)]">
            {trips.length} recorded {trips.length === 1 ? 'journey' : 'journeys'} stored locally
          </p>
        </div>
        <Button variant="primary" size="md" onClick={onStartTracking}>
          <Navigation className="w-4 h-4" />
          New Journey
        </Button>
      </div>

      {/* Search, Date, Activity, and Sort Controls */}
      <Card className="p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          {/* Search */}
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-[var(--wayline-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={filter.search}
              onChange={(e) => setFilter((f) => ({ ...f, search: e.target.value }))}
              placeholder="Search start point, destination, notes..."
              className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[var(--wayline-surface-muted)] border border-[var(--wayline-border)] text-sm text-[var(--wayline-text)] focus:outline-none focus:border-blue-500"
            />
          </div>

          {/* Activity Filter */}
          <div className="md:col-span-3 relative">
            <Filter className="w-4 h-4 text-[var(--wayline-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              aria-label="Filter by activity"
              value={filter.activity}
              onChange={(e) =>
                setFilter((f) => ({
                  ...f,
                  activity: e.target.value as TripFilterOptions['activity'],
                }))
              }
              className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-[var(--wayline-surface-muted)] border border-[var(--wayline-border)] text-sm text-[var(--wayline-text)] focus:outline-none focus:border-blue-500"
            >
              <option value="all">All Activities</option>
              {ACTIVITY_LIST.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
          </div>

          {/* Sort Order */}
          <div className="md:col-span-4 relative">
            <ArrowUpDown className="w-4 h-4 text-[var(--wayline-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              aria-label="Sort journeys"
              value={filter.sortBy}
              onChange={(e) =>
                setFilter((f) => ({
                  ...f,
                  sortBy: e.target.value as TripFilterOptions['sortBy'],
                }))
              }
              className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-[var(--wayline-surface-muted)] border border-[var(--wayline-border)] text-sm text-[var(--wayline-text)] focus:outline-none focus:border-blue-500"
            >
              <option value="newest">Sort: Newest First</option>
              <option value="oldest">Sort: Oldest First</option>
              <option value="longest">Sort: Longest Distance</option>
              <option value="shortest">Sort: Shortest Distance</option>
            </select>
          </div>
        </div>

        {/* Date Range Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--wayline-text-muted)] mb-1">
              <Calendar className="w-3.5 h-3.5" />
              From Date
            </label>
            <input
              type="date"
              value={filter.dateFrom}
              onChange={(e) => setFilter((f) => ({ ...f, dateFrom: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl bg-[var(--wayline-surface-muted)] border border-[var(--wayline-border)] text-xs text-[var(--wayline-text)] focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--wayline-text-muted)] mb-1">
              <Calendar className="w-3.5 h-3.5" />
              To Date
            </label>
            <input
              type="date"
              value={filter.dateTo}
              onChange={(e) => setFilter((f) => ({ ...f, dateTo: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl bg-[var(--wayline-surface-muted)] border border-[var(--wayline-border)] text-xs text-[var(--wayline-text)] focus:outline-none focus:border-blue-500"
            />
          </div>
          {hasActiveFilters && (
            <div className="flex sm:justify-end">
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  setFilter({
                    search: '',
                    activity: 'all',
                    dateFrom: '',
                    dateTo: '',
                    sortBy: filter.sortBy,
                  })
                }
              >
                Clear Filters
              </Button>
            </div>
          )}
        </div>
      </Card>

      {/* Journey Cards List */}
      {filteredTrips.length === 0 ? (
        <EmptyState
          icon={<Route className="w-6 h-6" />}
          title={trips.length === 0 ? 'No Journeys Saved Yet' : 'No Matching Journeys'}
          description={
            trips.length === 0
              ? 'Complete your first GPS journey to view routes, distances, timestamps, and exports here.'
              : 'Try adjusting your search keywords, date range, or activity filter.'
          }
          action={
            trips.length === 0 ? (
              <Button variant="primary" size="sm" onClick={onStartTracking}>
                <Navigation className="w-3.5 h-3.5" />
                Start Tracking
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredTrips.map((trip) => {
            const act = ACTIVITY_MAP[trip.activity_type];
            return (
              <Card
                key={trip.id}
                className="p-4 sm:p-5 hover:border-blue-500/50 transition cursor-pointer"
              >
                <button
                  type="button"
                  onClick={() => onOpenTrip(trip.id)}
                  className="w-full text-left space-y-3 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center shrink-0">
                        <ActivityIcon activity={trip.activity_type} className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-blue-400">{act.label}</div>
                        <div className="text-xs text-[var(--wayline-text-muted)]">
                          {formatDateTime(trip.started_at)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <StatusPill
                        tone={trip.status === 'completed' ? 'emerald' : 'amber'}
                        dot={false}
                      >
                        {trip.status}
                      </StatusPill>
                      <ChevronRight className="w-4 h-4 text-[var(--wayline-text-muted)]" />
                    </div>
                  </div>

                  {/* Origin -> Destination */}
                  <div className="space-y-1 text-sm">
                    <div className="flex items-center gap-2 text-[var(--wayline-text)] font-semibold truncate">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                      <span className="truncate">{trip.start_location_name}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[var(--wayline-text-muted)] truncate">
                      <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                      <span className="truncate">{trip.end_location_name}</span>
                    </div>
                  </div>

                  {/* Metrics Row */}
                  <div className="pt-3 border-t border-[var(--wayline-border)] flex items-center justify-between text-xs">
                    <div className="flex items-center gap-4">
                      <span className="font-black text-sm tabular-nums text-[var(--wayline-text)]">
                        {formatDistance(trip.distance_meters, unit)}
                      </span>
                      <span className="flex items-center gap-1 text-[var(--wayline-text-muted)]">
                        <Clock className="w-3.5 h-3.5" />
                        {formatDurationCompact(trip.active_duration_seconds)}
                      </span>
                    </div>
                    <span className="text-[11px] text-[var(--wayline-text-muted)]">
                      {trip.sync_status === 'synced'
                        ? 'Cloud Synced'
                        : trip.sync_status === 'pending'
                          ? 'Pending Sync'
                          : 'Local Storage'}
                    </span>
                  </div>
                </button>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
