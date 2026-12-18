import { ACTIVITY_LIST } from '../config/activities';
import {
  clearAllLocalData,
  db,
  deleteTripLocal,
  enqueueSyncAction,
  getAllTripsLocal,
  getPendingSyncItems,
  getTripPoints,
  getTripWithPointsLocal,
  getUserSettings,
  saveCompletedTripLocal,
  saveUserSettings,
  type WaylineDatabase,
} from '../database/tripStorage';
import type {
  ActivityBreakdownItem,
  ActivityType,
  JourneyStatistics,
  TrackPoint,
  Trip,
  TripFilterOptions,
  TripWithPoints,
  UserSettings,
} from '../types/wayline';
import { isNativeCapacitorRuntime } from './capacitorLocationBridge';
import { getSupabaseClient, isSupabaseConfigured } from './supabase';

export interface SyncRunResult {
  syncedTrips: number;
  deletedTrips: number;
  failedItems: number;
  pulledTrips: number;
  skippedReason?: string;
}

/**
 * Save a completed journey locally in IndexedDB and enqueue cloud sync when authenticated.
 */
export async function saveTripAndQueueSync(
  trip: Trip,
  points: TrackPoint[],
  database: WaylineDatabase = db
): Promise<Trip> {
  const client = getSupabaseClient();
  let userId = trip.user_id;

  if (client && !userId) {
    try {
      // Use getSession() (reads local cached session with zero network call) so offline save is always instant
      const { data } = await client.auth.getSession();
      userId = data.session?.user?.id ?? null;
    } catch {
      userId = null;
    }
  }

  const normalizedTrip: Trip = {
    ...trip,
    user_id: userId,
    point_count: points.length,
    sync_status: isSupabaseConfigured && userId ? 'pending' : 'local_only',
    updated_at: new Date().toISOString(),
  };

  const normalizedPoints: TrackPoint[] = points.map((pt, index) => ({
    ...pt,
    trip_id: normalizedTrip.id,
    user_id: userId,
    sequence_number: index,
  }));

  await saveCompletedTripLocal(normalizedTrip, normalizedPoints, database);

  if (isSupabaseConfigured && userId) {
    await enqueueSyncAction(
      {
        entity_type: 'trip',
        entity_id: normalizedTrip.id,
        action: 'upsert',
        status: 'pending',
      },
      database
    );
  }

  return normalizedTrip;
}

/**
 * Delete a journey locally and enqueue remote deletion if connected to Supabase.
 */
export async function deleteTripAndQueueSync(
  tripId: string,
  database: WaylineDatabase = db
): Promise<void> {
  const existing = await database.trips.get(tripId);
  await deleteTripLocal(tripId, database);

  if (isSupabaseConfigured && existing?.user_id) {
    await enqueueSyncAction(
      {
        entity_type: 'trip',
        entity_id: tripId,
        action: 'delete',
        status: 'pending',
      },
      database
    );
  }
}

/**
 * Synchronize pending IndexedDB trips & settings to Supabase PostgreSQL.
 * Uses stable UUID upserts (`onConflict: 'id'`) to guarantee zero duplicate uploads
 * and preserves exact track point sequence ordering.
 */
export async function syncPendingChanges(
  database: WaylineDatabase = db
): Promise<SyncRunResult> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      syncedTrips: 0,
      deletedTrips: 0,
      failedItems: 0,
      pulledTrips: 0,
      skippedReason: 'Device is offline',
    };
  }

  const client = getSupabaseClient();
  if (!client) {
    return {
      syncedTrips: 0,
      deletedTrips: 0,
      failedItems: 0,
      pulledTrips: 0,
      skippedReason: 'Cloud sync not configured',
    };
  }

  const { data: authData } = await client.auth.getUser();
  const user = authData.user;
  if (!user) {
    return {
      syncedTrips: 0,
      deletedTrips: 0,
      failedItems: 0,
      pulledTrips: 0,
      skippedReason: 'Sign in to enable cloud sync',
    };
  }

  const result: SyncRunResult = {
    syncedTrips: 0,
    deletedTrips: 0,
    failedItems: 0,
    pulledTrips: 0,
  };

  // Attach user_id to any local_only completed trips and enqueue them for first-time sync
  const localOnlyTrips = await database.trips
    .where('sync_status')
    .equals('local_only')
    .toArray();

  for (const localTrip of localOnlyTrips) {
    await database.trips.update(localTrip.id, {
      user_id: user.id,
      sync_status: 'pending',
    });
    await enqueueSyncAction(
      {
        entity_type: 'trip',
        entity_id: localTrip.id,
        action: 'upsert',
        status: 'pending',
      },
      database
    );
  }

  const queue = await getPendingSyncItems(database);

  for (const item of queue) {
    if (item.queue_id === undefined) continue;

    try {
      await database.sync_queue.update(item.queue_id, {
        status: 'processing',
        updated_at: new Date().toISOString(),
      });

      if (item.entity_type === 'trip' && item.action === 'delete') {
        const { error } = await client
          .from('trips')
          .delete()
          .eq('id', item.entity_id)
          .eq('user_id', user.id);

        if (error) throw error;
        await database.sync_queue.delete(item.queue_id);
        result.deletedTrips += 1;
        continue;
      }

      if (item.entity_type === 'trip' && item.action === 'upsert') {
        const trip = await database.trips.get(item.entity_id);
        if (!trip) {
          await database.sync_queue.delete(item.queue_id);
          continue;
        }

        const { error: tripError } = await client.from('trips').upsert(
          {
            id: trip.id,
            user_id: user.id,
            activity_type: trip.activity_type,
            start_latitude: trip.start_latitude,
            start_longitude: trip.start_longitude,
            end_latitude: trip.end_latitude,
            end_longitude: trip.end_longitude,
            start_location_name: trip.start_location_name,
            end_location_name: trip.end_location_name,
            distance_meters: trip.distance_meters,
            duration_seconds: trip.duration_seconds,
            active_duration_seconds: trip.active_duration_seconds,
            started_at: trip.started_at,
            ended_at: trip.ended_at,
            status: trip.status,
            notes: trip.notes,
          },
          { onConflict: 'id' }
        );
        if (tripError) throw tripError;

        const points = await getTripPoints(trip.id, database);
        if (points.length > 0) {
          // Batch in chunks of 500 points to stay well within PostgREST payload limits
          const chunkSize = 500;
          for (let i = 0; i < points.length; i += chunkSize) {
            const batch = points.slice(i, i + chunkSize).map((pt) => ({
              id: pt.id,
              trip_id: trip.id,
              user_id: user.id,
              latitude: pt.latitude,
              longitude: pt.longitude,
              accuracy: pt.accuracy,
              altitude: pt.altitude,
              speed: pt.speed,
              recorded_at: pt.recorded_at,
              sequence_number: pt.sequence_number,
            }));

            const { error: pointsError } = await client
              .from('track_points')
              .upsert(batch, { onConflict: 'trip_id,sequence_number' });
            if (pointsError) throw pointsError;
          }
        }

        await database.trips.update(trip.id, {
          user_id: user.id,
          sync_status: 'synced',
          updated_at: new Date().toISOString(),
        });
        await database.sync_queue.delete(item.queue_id);
        result.syncedTrips += 1;
        continue;
      }

      if (item.entity_type === 'settings' && item.action === 'upsert') {
        const settings = await getUserSettings(database);
        const { error: settingsError } = await client.from('user_settings').upsert(
          {
            user_id: user.id,
            distance_unit: settings.distance_unit,
            theme: settings.theme,
            map_preferences: settings.map_preferences,
            gps_preferences: settings.gps_preferences,
          },
          { onConflict: 'user_id' }
        );
        if (settingsError) throw settingsError;
        await database.sync_queue.delete(item.queue_id);
      }
    } catch (err) {
      result.failedItems += 1;
      const message = err instanceof Error ? err.message : 'Unknown sync error';
      await database.sync_queue.update(item.queue_id, {
        status: 'failed',
        attempts: item.attempts + 1,
        last_error: message,
        updated_at: new Date().toISOString(),
      });
      if (item.entity_type === 'trip') {
        await database.trips.update(item.entity_id, { sync_status: 'failed' });
      }
    }
  }

  // Pull cloud trips that do not yet exist locally (cross-device sync)
  try {
    const { data: remoteTrips, error: fetchError } = await client
      .from('trips')
      .select('*')
      .eq('user_id', user.id)
      .order('started_at', { ascending: false })
      .limit(200);

    if (!fetchError && remoteTrips) {
      for (const remote of remoteTrips) {
        const local = await database.trips.get(remote.id);
        if (local && local.sync_status === 'pending') {
          // Preserve local pending edit until pushed
          continue;
        }
        if (!local || new Date(remote.updated_at).getTime() > new Date(local.updated_at).getTime()) {
          const { data: remotePoints } = await client
            .from('track_points')
            .select('*')
            .eq('trip_id', remote.id)
            .order('sequence_number', { ascending: true });

          const mappedPoints: TrackPoint[] = (remotePoints ?? []).map((p) => ({
            id: p.id,
            trip_id: p.trip_id,
            user_id: p.user_id,
            latitude: p.latitude,
            longitude: p.longitude,
            accuracy: p.accuracy,
            altitude: p.altitude,
            speed: p.speed,
            heading: null,
            recorded_at: p.recorded_at,
            recorded_at_ms: new Date(p.recorded_at).getTime(),
            sequence_number: p.sequence_number,
          }));

          const mappedTrip: Trip = {
            id: remote.id,
            user_id: remote.user_id,
            activity_type: remote.activity_type,
            start_latitude: remote.start_latitude,
            start_longitude: remote.start_longitude,
            end_latitude: remote.end_latitude,
            end_longitude: remote.end_longitude,
            start_location_name: remote.start_location_name ?? '',
            end_location_name: remote.end_location_name ?? '',
            distance_meters: Number(remote.distance_meters) || 0,
            duration_seconds: Number(remote.duration_seconds) || 0,
            active_duration_seconds: Number(remote.active_duration_seconds) || 0,
            paused_duration_seconds: Math.max(
              0,
              (Number(remote.duration_seconds) || 0) -
                (Number(remote.active_duration_seconds) || 0)
            ),
            started_at: remote.started_at,
            ended_at: remote.ended_at,
            status: remote.status,
            notes: remote.notes ?? '',
            point_count: mappedPoints.length,
            max_speed_mps: 0,
            interruption_count: 0,
            sync_status: 'synced',
            created_at: remote.created_at,
            updated_at: remote.updated_at,
          };

          await database.transaction('rw', database.trips, database.track_points, async () => {
            await database.trips.put(mappedTrip);
            if (mappedPoints.length > 0) {
              await database.track_points.bulkPut(mappedPoints);
            }
          });
          result.pulledTrips += 1;
        }
      }
    }
  } catch {
    // Non-fatal pull error; local records remain intact
  }

  return result;
}

export async function updateSettingsAndQueueSync(
  updates: Partial<UserSettings>,
  database: WaylineDatabase = db
): Promise<UserSettings> {
  const saved = await saveUserSettings(updates, database);
  if (isSupabaseConfigured && saved.user_id) {
    await enqueueSyncAction(
      {
        entity_type: 'settings',
        entity_id: 'user_settings',
        action: 'upsert',
        status: 'pending',
      },
      database
    );
  }
  return saved;
}

export function filterAndSortTrips(trips: Trip[], filter: TripFilterOptions): Trip[] {
  const q = filter.search.trim().toLowerCase();
  const fromMs = filter.dateFrom ? new Date(`${filter.dateFrom}T00:00:00`).getTime() : null;
  const toMs = filter.dateTo ? new Date(`${filter.dateTo}T23:59:59.999`).getTime() : null;

  const filtered = trips.filter((trip) => {
    if (filter.activity !== 'all' && trip.activity_type !== filter.activity) {
      return false;
    }

    const startedMs = new Date(trip.started_at).getTime();
    if (fromMs !== null && Number.isFinite(fromMs) && startedMs < fromMs) {
      return false;
    }
    if (toMs !== null && Number.isFinite(toMs) && startedMs > toMs) {
      return false;
    }

    if (q) {
      const haystack = [
        trip.start_location_name,
        trip.end_location_name,
        trip.activity_type,
        trip.notes,
        trip.status,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });

  return [...filtered].sort((a, b) => {
    switch (filter.sortBy) {
      case 'oldest':
        return new Date(a.started_at).getTime() - new Date(b.started_at).getTime();
      case 'longest':
        return b.distance_meters - a.distance_meters;
      case 'shortest':
        return a.distance_meters - b.distance_meters;
      case 'newest':
      default:
        return new Date(b.started_at).getTime() - new Date(a.started_at).getTime();
    }
  });
}

/**
 * Compute real journey statistics strictly from saved Trip records (no fabricated numbers).
 */
export function computeJourneyStatistics(trips: Trip[]): JourneyStatistics {
  const byActivity = {} as Record<ActivityType, ActivityBreakdownItem>;
  for (const act of ACTIVITY_LIST) {
    byActivity[act.id] = {
      activity: act.id,
      tripCount: 0,
      distanceMeters: 0,
      durationSeconds: 0,
      percentage: 0,
    };
  }

  let totalDistanceMeters = 0;
  let totalDurationSeconds = 0;
  let totalActiveDurationSeconds = 0;
  let longestTrip: Trip | null = null;

  for (const trip of trips) {
    const dist = Math.max(0, Number(trip.distance_meters) || 0);
    const dur = Math.max(0, Number(trip.duration_seconds) || 0);
    const activeDur = Math.max(0, Number(trip.active_duration_seconds) || 0);

    totalDistanceMeters += dist;
    totalDurationSeconds += dur;
    totalActiveDurationSeconds += activeDur;

    if (!longestTrip || dist > longestTrip.distance_meters) {
      longestTrip = trip;
    }

    const bucket = byActivity[trip.activity_type] ?? byActivity.other;
    bucket.tripCount += 1;
    bucket.distanceMeters += dist;
    bucket.durationSeconds += dur;
  }

  for (const act of ACTIVITY_LIST) {
    byActivity[act.id].percentage =
      totalDistanceMeters > 0
        ? (byActivity[act.id].distanceMeters / totalDistanceMeters) * 100
        : 0;
  }

  return {
    totalTrips: trips.length,
    totalDistanceMeters,
    totalDurationSeconds,
    totalActiveDurationSeconds,
    averageDistanceMeters: trips.length > 0 ? totalDistanceMeters / trips.length : 0,
    longestTrip,
    byActivity,
  };
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generates standards-compliant GPX 1.1 XML for a single journey.
 */
export function exportTripToGpx(trip: TripWithPoints): string {
  const title =
    trip.start_location_name && trip.end_location_name
      ? `${trip.start_location_name} to ${trip.end_location_name}`
      : `WAYLINE ${trip.activity_type} Journey`;

  const pointsXml = trip.points
    .map((pt) => {
      const eleLine = pt.altitude !== null ? `\n        <ele>${pt.altitude.toFixed(1)}</ele>` : '';
      return `      <trkpt lat="${pt.latitude.toFixed(6)}" lon="${pt.longitude.toFixed(6)}">${eleLine}\n        <time>${pt.recorded_at}</time>\n      </trkpt>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="WAYLINE Personal GPS Tracker" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>${escapeXml(title)}</name>
    <desc>${escapeXml(trip.notes || `Recorded with WAYLINE (${trip.activity_type})`)}</desc>
    <time>${trip.started_at}</time>
  </metadata>
  <trk>
    <name>${escapeXml(title)}</name>
    <type>${escapeXml(trip.activity_type)}</type>
    <trkseg>
${pointsXml}
    </trkseg>
  </trk>
</gpx>`;
}

/**
 * Generates CSV for a single journey's ordered GPS track points.
 */
export function exportTripPointsToCsv(trip: TripWithPoints): string {
  const headers = [
    'trip_id',
    'activity_type',
    'sequence_number',
    'latitude',
    'longitude',
    'accuracy_meters',
    'altitude_meters',
    'speed_mps',
    'recorded_at',
  ];

  const rows = trip.points.map((pt) =>
    [
      trip.id,
      trip.activity_type,
      pt.sequence_number,
      pt.latitude.toFixed(6),
      pt.longitude.toFixed(6),
      pt.accuracy !== null ? pt.accuracy.toFixed(1) : '',
      pt.altitude !== null ? pt.altitude.toFixed(1) : '',
      pt.speed !== null ? pt.speed.toFixed(2) : '',
      pt.recorded_at,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return [headers.join(','), ...rows].join('\n');
}

/**
 * Generates a summary CSV of all saved journeys.
 */
export function exportTripsSummaryToCsv(trips: Trip[]): string {
  const headers = [
    'id',
    'activity_type',
    'status',
    'started_at',
    'ended_at',
    'start_location_name',
    'end_location_name',
    'start_latitude',
    'start_longitude',
    'end_latitude',
    'end_longitude',
    'distance_meters',
    'distance_km',
    'duration_seconds',
    'active_duration_seconds',
    'point_count',
    'sync_status',
    'notes',
  ];

  const rows = trips.map((t) =>
    [
      t.id,
      t.activity_type,
      t.status,
      t.started_at,
      t.ended_at ?? '',
      t.start_location_name,
      t.end_location_name,
      t.start_latitude ?? '',
      t.start_longitude ?? '',
      t.end_latitude ?? '',
      t.end_longitude ?? '',
      t.distance_meters.toFixed(2),
      (t.distance_meters / 1000).toFixed(3),
      t.duration_seconds,
      t.active_duration_seconds,
      t.point_count,
      t.sync_status,
      t.notes,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return [headers.join(','), ...rows].join('\n');
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });

  // Inside native Android Capacitor WebView, blob <a download> is often ignored;
  // prefer Web Share API with File (or text) so Android opens the native Save/Share sheet.
  if (isNativeCapacitorRuntime() && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const file = new File([blob], filename, { type: mimeType });
    const canShareFiles =
      typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
    if (canShareFiles) {
      void navigator.share({ title: filename, files: [file] }).catch(() => {
        // User cancelled share sheet
      });
      return;
    }
    void navigator.share({ title: filename, text: content }).catch(() => {
      // Fallback ignored if cancelled
    });
    return;
  }

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export {
  clearAllLocalData,
  getAllTripsLocal,
  getPendingSyncItems,
  getTripWithPointsLocal,
  getUserSettings,
};
