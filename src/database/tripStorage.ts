import Dexie, { type Table } from 'dexie';
import type {
  ActiveTrackingSession,
  ActivityType,
  RawGpsPoint,
  SyncQueueItem,
  TrackPoint,
  Trip,
  TripWithPoints,
  UserSettings,
} from '../types/wayline';
import { isValidActivityType } from '../config/activities';

export const DEFAULT_USER_SETTINGS: UserSettings = {
  id: 'user_settings',
  user_id: null,
  display_name: 'Personal Explorer',
  email: '',
  distance_unit: 'km',
  theme: 'dark',
  map_preferences: {
    style: 'standard',
    autoFollow: true,
    showAccuracyCircle: true,
    showStartEndMarkers: true,
  },
  gps_preferences: {
    enableHighAccuracy: true,
    maxAccuracyMeters: 65,
    minDistanceMeters: 4,
    gpsTimeoutMs: 15000,
    keepScreenAwake: true,
    saveRawPoints: true,
  },
  auto_sync: true,
  updated_at: new Date().toISOString(),
};

export class WaylineDatabase extends Dexie {
  trips!: Table<Trip, string>;
  track_points!: Table<TrackPoint, string>;
  raw_track_points!: Table<RawGpsPoint, string>;
  active_sessions!: Table<ActiveTrackingSession, string>;
  sync_queue!: Table<SyncQueueItem, number>;
  settings!: Table<UserSettings, string>;

  constructor(name = 'WaylineDB') {
    super(name);
    this.version(1).stores({
      trips: 'id, user_id, activity_type, status, started_at, sync_status, updated_at',
      track_points: 'id, trip_id, [trip_id+sequence_number], recorded_at',
      raw_track_points: 'id, trip_id, recorded_at',
      active_sessions: 'id',
      sync_queue: '++queue_id, entity_type, entity_id, action, status, created_at',
      settings: 'id',
    });
  }
}

export const db = new WaylineDatabase();

export function createUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // RFC4122 v4 fallback
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Safely migrate any trips saved in legacy v1 localStorage (`wayline.trips.v1`)
 * into IndexedDB without duplicating or deleting existing data.
 */
export async function migrateLegacyLocalStorageTrips(database: WaylineDatabase = db): Promise<number> {
  if (typeof localStorage === 'undefined') return 0;
  const legacyKey = 'wayline.trips.v1';
  const migratedFlag = 'wayline.trips.v1.migrated';
  if (localStorage.getItem(migratedFlag) === 'true') return 0;

  const raw = localStorage.getItem(legacyKey);
  if (!raw) {
    localStorage.setItem(migratedFlag, 'true');
    return 0;
  }

  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      localStorage.setItem(migratedFlag, 'true');
      return 0;
    }

    let migratedCount = 0;

    for (const item of parsed) {
      if (!item || typeof item !== 'object' || item.isSimulated) continue;
      const legacyActivity = String(item.activity ?? 'other');
      const mappedActivity: ActivityType =
        legacyActivity === 'driving'
          ? 'car'
          : isValidActivityType(legacyActivity)
            ? legacyActivity
            : 'other';

      const tripId = createUuid();
      const rawPoints = Array.isArray(item.points) ? item.points : [];
      const trackPoints: TrackPoint[] = rawPoints
        .filter((p: Record<string, unknown>) => typeof p?.lat === 'number' && typeof p?.lng === 'number')
        .map((p: Record<string, unknown>, idx: number) => {
          const ts = typeof p.timestamp === 'number' ? p.timestamp : Date.now();
          return {
            id: createUuid(),
            trip_id: tripId,
            user_id: null,
            latitude: p.lat as number,
            longitude: p.lng as number,
            accuracy: typeof p.accuracy === 'number' ? p.accuracy : null,
            altitude: typeof p.altitude === 'number' ? p.altitude : null,
            speed: typeof p.speedKmh === 'number' ? (p.speedKmh as number) / 3.6 : null,
            heading: typeof p.heading === 'number' ? p.heading : null,
            recorded_at: new Date(ts).toISOString(),
            recorded_at_ms: ts,
            sequence_number: idx,
          };
        });

      const first = trackPoints[0];
      const last = trackPoints[trackPoints.length - 1];
      const startedAtIso = new Date(
        typeof item.startedAt === 'number' ? item.startedAt : Date.now()
      ).toISOString();
      const endedAtIso = new Date(
        typeof item.endedAt === 'number' ? item.endedAt : Date.now()
      ).toISOString();
      const durationSec = Math.max(
        0,
        Math.round((typeof item.durationMs === 'number' ? item.durationMs : 0) / 1000)
      );

      const trip: Trip = {
        id: tripId,
        user_id: null,
        activity_type: mappedActivity,
        start_latitude: first?.latitude ?? null,
        start_longitude: first?.longitude ?? null,
        end_latitude: last?.latitude ?? null,
        end_longitude: last?.longitude ?? null,
        start_location_name:
          typeof item.originLabel === 'string' && item.originLabel.trim()
            ? item.originLabel.trim()
            : typeof item.title === 'string'
              ? item.title
              : 'Recorded Start',
        end_location_name:
          typeof item.destinationLabel === 'string' && item.destinationLabel.trim()
            ? item.destinationLabel.trim()
            : 'Recorded Destination',
        distance_meters:
          typeof item.distanceKm === 'number' ? Math.max(0, item.distanceKm * 1000) : 0,
        duration_seconds: durationSec,
        active_duration_seconds: durationSec,
        paused_duration_seconds: 0,
        started_at: startedAtIso,
        ended_at: endedAtIso,
        status: 'completed',
        notes: typeof item.notes === 'string' ? item.notes : '',
        point_count: trackPoints.length,
        max_speed_mps: typeof item.maxSpeedKmh === 'number' ? item.maxSpeedKmh / 3.6 : 0,
        interruption_count: 0,
        sync_status: 'local_only',
        created_at: startedAtIso,
        updated_at: endedAtIso,
      };

      await database.transaction('rw', database.trips, database.track_points, async () => {
        await database.trips.put(trip);
        if (trackPoints.length > 0) {
          await database.track_points.bulkPut(trackPoints);
        }
      });

      migratedCount += 1;
    }

    localStorage.setItem(migratedFlag, 'true');
    return migratedCount;
  } catch {
    return 0;
  }
}

export async function getUserSettings(database: WaylineDatabase = db): Promise<UserSettings> {
  const existing = await database.settings.get('user_settings');
  if (existing) {
    return {
      ...DEFAULT_USER_SETTINGS,
      ...existing,
      map_preferences: {
        ...DEFAULT_USER_SETTINGS.map_preferences,
        ...existing.map_preferences,
      },
      gps_preferences: {
        ...DEFAULT_USER_SETTINGS.gps_preferences,
        ...existing.gps_preferences,
      },
    };
  }
  await database.settings.put(DEFAULT_USER_SETTINGS);
  return DEFAULT_USER_SETTINGS;
}

export async function saveUserSettings(
  updates: Partial<UserSettings>,
  database: WaylineDatabase = db
): Promise<UserSettings> {
  const current = await getUserSettings(database);
  const merged: UserSettings = {
    ...current,
    ...updates,
    id: 'user_settings',
    map_preferences: {
      ...current.map_preferences,
      ...(updates.map_preferences ?? {}),
    },
    gps_preferences: {
      ...current.gps_preferences,
      ...(updates.gps_preferences ?? {}),
    },
    updated_at: new Date().toISOString(),
  };
  await database.settings.put(merged);
  return merged;
}

export async function getActiveSession(
  database: WaylineDatabase = db
): Promise<ActiveTrackingSession | null> {
  return (await database.active_sessions.get('current')) ?? null;
}

export async function saveActiveSession(
  session: ActiveTrackingSession,
  database: WaylineDatabase = db
): Promise<void> {
  await database.active_sessions.put(session);
}

export async function clearActiveSession(database: WaylineDatabase = db): Promise<void> {
  await database.active_sessions.delete('current');
}

export async function appendTrackPointLocal(
  point: TrackPoint,
  database: WaylineDatabase = db
): Promise<void> {
  await database.track_points.put(point);
}

export async function appendRawGpsPointLocal(
  rawPoint: RawGpsPoint,
  database: WaylineDatabase = db
): Promise<void> {
  await database.raw_track_points.put(rawPoint);
}

export async function getTripPoints(
  tripId: string,
  database: WaylineDatabase = db
): Promise<TrackPoint[]> {
  return database.track_points
    .where('[trip_id+sequence_number]')
    .between([tripId, Dexie.minKey], [tripId, Dexie.maxKey])
    .toArray();
}

export async function saveCompletedTripLocal(
  trip: Trip,
  points: TrackPoint[],
  database: WaylineDatabase = db
): Promise<void> {
  await database.transaction(
    'rw',
    database.trips,
    database.track_points,
    database.active_sessions,
    async () => {
      await database.trips.put(trip);
      if (points.length > 0) {
        await database.track_points.bulkPut(points);
      }
      await database.active_sessions.delete('current');
    }
  );
}

export async function getAllTripsLocal(database: WaylineDatabase = db): Promise<Trip[]> {
  return database.trips.orderBy('started_at').reverse().toArray();
}

export async function getTripWithPointsLocal(
  tripId: string,
  database: WaylineDatabase = db
): Promise<TripWithPoints | null> {
  const trip = await database.trips.get(tripId);
  if (!trip) return null;
  const points = await getTripPoints(tripId, database);
  return { ...trip, points };
}

export async function deleteTripLocal(
  tripId: string,
  database: WaylineDatabase = db
): Promise<void> {
  await database.transaction(
    'rw',
    database.trips,
    database.track_points,
    database.raw_track_points,
    async () => {
      await database.trips.delete(tripId);
      await database.track_points.where('trip_id').equals(tripId).delete();
      await database.raw_track_points.where('trip_id').equals(tripId).delete();
    }
  );
}

export async function enqueueSyncAction(
  item: Omit<SyncQueueItem, 'queue_id' | 'attempts' | 'last_error' | 'created_at' | 'updated_at'>,
  database: WaylineDatabase = db
): Promise<void> {
  const now = new Date().toISOString();
  // Deduplicate existing queue entries for the same entity
  const existing = await database.sync_queue
    .where('entity_id')
    .equals(item.entity_id)
    .and((q) => q.entity_type === item.entity_type)
    .toArray();

  if (existing.length > 0 && existing[0].queue_id !== undefined) {
    await database.sync_queue.update(existing[0].queue_id, {
      action: item.action,
      status: 'pending',
      updated_at: now,
    });
    return;
  }

  await database.sync_queue.add({
    ...item,
    attempts: 0,
    last_error: null,
    created_at: now,
    updated_at: now,
  });
}

export async function getPendingSyncItems(
  database: WaylineDatabase = db
): Promise<SyncQueueItem[]> {
  return database.sync_queue.orderBy('created_at').toArray();
}

export async function clearAllLocalData(database: WaylineDatabase = db): Promise<void> {
  await database.transaction(
    'rw',
    [
      database.trips,
      database.track_points,
      database.raw_track_points,
      database.active_sessions,
      database.sync_queue,
    ],
    async () => {
      await database.trips.clear();
      await database.track_points.clear();
      await database.raw_track_points.clear();
      await database.active_sessions.clear();
      await database.sync_queue.clear();
    }
  );
}
