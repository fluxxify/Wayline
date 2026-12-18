import { useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Clock,
  Download,
  FileSpreadsheet,
  Flag,
  MapPin,
  Route,
  Trash2,
} from 'lucide-react';
import { ACTIVITY_MAP } from '../config/activities';
import { WaylineMap } from '../components/maps/WaylineMap';
import { ActivityIcon } from '../components/ui/ActivityIcon';
import { Button, Card, ConfirmModal, StatusPill } from '../components/ui/DesignSystem';
import {
  formatCoordinates,
  formatDateTime,
  formatDistance,
  formatDurationHms,
  formatSpeed,
  formatTimeOnly,
} from '../services/distance';
import {
  downloadTextFile,
  exportTripPointsToCsv,
  exportTripToGpx,
} from '../services/tripService';
import type { DistanceUnit, MapStyleId, TripWithPoints } from '../types/wayline';

interface TripDetailsProps {
  trip: TripWithPoints;
  unit: DistanceUnit;
  mapStyle: MapStyleId;
  onBack: () => void;
  onDelete: (tripId: string) => Promise<void>;
  onNotify: (tone: 'success' | 'error' | 'info', text: string) => void;
}

export function TripDetails({
  trip,
  unit,
  mapStyle,
  onBack,
  onDelete,
  onNotify,
}: TripDetailsProps) {
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [showAllPoints, setShowAllPoints] = useState(false);

  const act = ACTIVITY_MAP[trip.activity_type];
  const avgSpeedMps =
    trip.active_duration_seconds > 0 ? trip.distance_meters / trip.active_duration_seconds : 0;

  const displayedPoints = showAllPoints ? trip.points : trip.points.slice(0, 25);

  const handleExportGpx = () => {
    const xml = exportTripToGpx(trip);
    downloadTextFile(`wayline-${trip.activity_type}-${trip.id.slice(0, 8)}.gpx`, xml, 'application/gpx+xml');
    onNotify('success', 'GPX route file exported.');
  };

  const handleExportCsv = () => {
    const csv = exportTripPointsToCsv(trip);
    downloadTextFile(`wayline-${trip.activity_type}-${trip.id.slice(0, 8)}.csv`, csv, 'text/csv;charset=utf-8');
    onNotify('success', 'CSV track coordinates exported.');
  };

  const handleConfirmDelete = async () => {
    setConfirmDeleteOpen(false);
    await onDelete(trip.id);
    onNotify('info', 'Journey deleted.');
  };

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="secondary" size="sm" onClick={onBack}>
            <ArrowLeft className="w-4 h-4" />
            Back
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <ActivityIcon activity={trip.activity_type} className="w-4 h-4 text-blue-400" />
              <span className="text-xs font-bold uppercase tracking-wider text-blue-400">
                {act.label}
              </span>
              <StatusPill tone={trip.status === 'completed' ? 'emerald' : 'amber'} dot={false}>
                {trip.status}
              </StatusPill>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--wayline-text)] mt-0.5">
              {trip.start_location_name} → {trip.end_location_name}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={handleExportGpx}>
            <Download className="w-3.5 h-3.5" />
            Export GPX
          </Button>
          <Button variant="secondary" size="sm" onClick={handleExportCsv}>
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export CSV
          </Button>
          <Button variant="danger" size="sm" onClick={() => setConfirmDeleteOpen(true)}>
            <Trash2 className="w-3.5 h-3.5" />
            Delete
          </Button>
        </div>
      </div>

      {/* Complete Route Map */}
      <Card className="overflow-hidden">
        <div className="h-72 sm:h-96 w-full relative">
          <WaylineMap
            mapStyle={mapStyle}
            routePoints={trip.points}
            routeColor={act.routeColor}
            showStartEndMarkers
            showEndMarker
            fitRouteOnLoad
            interactive
          />
        </div>
      </Card>

      {/* Primary Journey Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Card className="p-4">
          <div className="text-xs text-[var(--wayline-text-muted)]">Total Distance</div>
          <div className="text-2xl font-black tabular-nums text-[var(--wayline-text)] mt-1">
            {formatDistance(trip.distance_meters, unit)}
          </div>
          <div className="text-xs text-[var(--wayline-text-muted)] mt-0.5 tabular-nums">
            {Math.round(trip.distance_meters).toLocaleString()} meters
          </div>
        </Card>

        <Card className="p-4">
          <div className="text-xs text-[var(--wayline-text-muted)]">Active Duration</div>
          <div className="text-2xl font-black font-mono tabular-nums text-[var(--wayline-text)] mt-1">
            {formatDurationHms(trip.active_duration_seconds)}
          </div>
          <div className="text-xs text-[var(--wayline-text-muted)] mt-0.5 font-mono">
            Elapsed: {formatDurationHms(trip.duration_seconds)}
          </div>
        </Card>

        <Card className="p-4">
          <div className="text-xs text-[var(--wayline-text-muted)]">Average Speed</div>
          <div className="text-2xl font-black tabular-nums text-[var(--wayline-text)] mt-1">
            {formatSpeed(avgSpeedMps, unit)}
          </div>
          <div className="text-xs text-[var(--wayline-text-muted)] mt-0.5">
            Max: {formatSpeed(trip.max_speed_mps, unit)}
          </div>
        </Card>

        <Card className="p-4">
          <div className="text-xs text-[var(--wayline-text-muted)]">Recorded GPS Points</div>
          <div className="text-2xl font-black tabular-nums text-[var(--wayline-text)] mt-1">
            {trip.points.length}
          </div>
          <div className="text-xs text-[var(--wayline-text-muted)] mt-0.5">
            Paused: {formatDurationHms(trip.paused_duration_seconds)}
          </div>
        </Card>
      </div>

      {/* Metadata & Timestamps */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-5 space-y-3">
          <h2 className="text-sm font-bold text-[var(--wayline-text)] flex items-center gap-2">
            <Calendar className="w-4 h-4 text-blue-400" />
            Schedule & Timing
          </h2>
          <dl className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <dt className="text-[var(--wayline-text-muted)]">Start Date & Time</dt>
              <dd className="font-semibold text-[var(--wayline-text)] mt-0.5">
                {formatDateTime(trip.started_at)}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--wayline-text-muted)]">End Time</dt>
              <dd className="font-semibold text-[var(--wayline-text)] mt-0.5">
                {trip.ended_at ? formatDateTime(trip.ended_at) : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--wayline-text-muted)]">Start Coordinates</dt>
              <dd className="font-mono text-[var(--wayline-text)] mt-0.5 flex items-center gap-1">
                <MapPin className="w-3 h-3 text-emerald-400" />
                {formatCoordinates(trip.start_latitude, trip.start_longitude)}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--wayline-text-muted)]">Destination Coordinates</dt>
              <dd className="font-mono text-[var(--wayline-text)] mt-0.5 flex items-center gap-1">
                <Flag className="w-3 h-3 text-blue-400" />
                {formatCoordinates(trip.end_latitude, trip.end_longitude)}
              </dd>
            </div>
          </dl>
        </Card>

        <Card className="p-5 space-y-3">
          <h2 className="text-sm font-bold text-[var(--wayline-text)] flex items-center gap-2">
            <Clock className="w-4 h-4 text-blue-400" />
            Journey Notes & Sync Info
          </h2>
          <p className="text-sm text-[var(--wayline-text-muted)]">
            {trip.notes ? trip.notes : 'No notes recorded for this journey.'}
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-2 text-xs text-[var(--wayline-text-muted)]">
            <StatusPill tone={trip.sync_status === 'synced' ? 'emerald' : 'blue'} dot={false}>
              Sync: {trip.sync_status.replace(/_/g, ' ')}
            </StatusPill>
            {trip.interruption_count > 0 && (
              <StatusPill tone="amber" dot={false}>
                {trip.interruption_count} browser interruption(s) logged
              </StatusPill>
            )}
          </div>
        </Card>
      </div>

      {/* Ordered Route Coordinates Table */}
      <Card className="overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--wayline-border)] flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-[var(--wayline-text)] flex items-center gap-2">
              <Route className="w-4 h-4 text-blue-400" />
              Route Coordinates ({trip.points.length})
            </h2>
            <p className="text-xs text-[var(--wayline-text-muted)]">
              Accepted GPS track points preserved in sequence order
            </p>
          </div>
          {trip.points.length > 25 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowAllPoints((v) => !v)}
            >
              {showAllPoints ? 'Show First 25' : `Show All ${trip.points.length}`}
            </Button>
          )}
        </div>

        {trip.points.length === 0 ? (
          <div className="p-6 text-sm text-[var(--wayline-text-muted)] text-center">
            No GPS track points were stored for this journey.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--wayline-surface-muted)] text-[var(--wayline-text-muted)] border-b border-[var(--wayline-border)]">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">#</th>
                  <th className="px-4 py-2.5 font-semibold">Latitude</th>
                  <th className="px-4 py-2.5 font-semibold">Longitude</th>
                  <th className="px-4 py-2.5 font-semibold">Accuracy</th>
                  <th className="px-4 py-2.5 font-semibold">Speed</th>
                  <th className="px-4 py-2.5 font-semibold">Recorded At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--wayline-border)] font-mono">
                {displayedPoints.map((pt) => (
                  <tr key={pt.id} className="hover:bg-[var(--wayline-surface-muted)]/40">
                    <td className="px-4 py-2 text-[var(--wayline-text-muted)]">
                      {pt.sequence_number + 1}
                    </td>
                    <td className="px-4 py-2">{pt.latitude.toFixed(6)}</td>
                    <td className="px-4 py-2">{pt.longitude.toFixed(6)}</td>
                    <td className="px-4 py-2">
                      {pt.accuracy !== null ? `±${Math.round(pt.accuracy)}m` : '—'}
                    </td>
                    <td className="px-4 py-2">
                      {pt.speed !== null ? formatSpeed(pt.speed, unit) : '—'}
                    </td>
                    <td className="px-4 py-2 font-sans text-[var(--wayline-text-muted)]">
                      {formatTimeOnly(pt.recorded_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <ConfirmModal
        open={confirmDeleteOpen}
        title="Delete This Journey?"
        description="This will permanently delete this journey and all its recorded GPS points from local storage (and queue removal from cloud sync if signed in)."
        confirmLabel="Delete Journey"
        danger
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
}
