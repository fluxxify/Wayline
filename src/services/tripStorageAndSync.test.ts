import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  clearActiveSession,
  createUuid,
  deleteTripLocal,
  getActiveSession,
  getAllTripsLocal,
  getTripWithPointsLocal,
  saveActiveSession,
  saveCompletedTripLocal,
  WaylineDatabase,
} from '../database/tripStorage';
import {
  computeJourneyStatistics,
  exportTripPointsToCsv,
  exportTripsSummaryToCsv,
  exportTripToGpx,
  filterAndSortTrips,
} from './tripService';
import type { ActiveTrackingSession, TrackPoint, Trip } from '../types/wayline';

let testDb: WaylineDatabase;

beforeEach(() => {
  testDb = new WaylineDatabase(`WaylineTestDB_${Math.random().toString(36).slice(2)}`);
});

afterEach(async () => {
  await testDb.delete();
});

function buildSampleTrip(overrides: Partial<Trip> = {}): { trip: Trip; points: TrackPoint[] } {
  const id = createUuid();
  const startedAt = overrides.started_at ?? '2026-12-18T01:00:00.000Z';
  const endedAt = overrides.ended_at ?? '2026-12-18T01:30:00.000Z';

  const points: TrackPoint[] = [
    {
      id: createUuid(),
      trip_id: id,
      user_id: null,
      latitude: 14.5995,
      longitude: 120.9842,
      accuracy: 8,
      altitude: 12,
      speed: 5,
      heading: 0,
      recorded_at: startedAt,
      recorded_at_ms: new Date(startedAt).getTime(),
      sequence_number: 0,
    },
    {
      id: createUuid(),
      trip_id: id,
      user_id: null,
      latitude: 14.605,
      longitude: 120.9842,
      accuracy: 9,
      altitude: 14,
      speed: 10,
      heading: 0,
      recorded_at: endedAt,
      recorded_at_ms: new Date(endedAt).getTime(),
      sequence_number: 1,
    },
  ];

  const trip: Trip = {
    id,
    user_id: null,
    activity_type: 'motorcycle',
    start_latitude: 14.5995,
    start_longitude: 120.9842,
    end_latitude: 14.605,
    end_longitude: 120.9842,
    start_location_name: 'Manila',
    end_location_name: 'Quezon City',
    distance_meters: 12_500,
    duration_seconds: 1800,
    active_duration_seconds: 1650,
    paused_duration_seconds: 150,
    started_at: startedAt,
    ended_at: endedAt,
    status: 'completed',
    notes: 'Morning ride',
    point_count: points.length,
    max_speed_mps: 16,
    interruption_count: 0,
    sync_status: 'local_only',
    created_at: startedAt,
    updated_at: endedAt,
    ...overrides,
  };

  return { trip, points };
}

describe('IndexedDB Trip Storage, Filtering, Statistics & Exports (Automated Tests)', () => {
  it('saves, retrieves in point order, and deletes trips in IndexedDB', async () => {
    const { trip, points } = buildSampleTrip();
    // Insert out of order to verify sequence_number ordering
    await saveCompletedTripLocal(trip, [points[1], points[0]], testDb);

    const all = await getAllTripsLocal(testDb);
    expect(all).toHaveLength(1);
    expect(all[0].id).toBe(trip.id);

    const detailed = await getTripWithPointsLocal(trip.id, testDb);
    expect(detailed).not.toBeNull();
    expect(detailed?.points.map((p) => p.sequence_number)).toEqual([0, 1]);

    await deleteTripLocal(trip.id, testDb);
    expect(await getAllTripsLocal(testDb)).toHaveLength(0);
    expect(await getTripWithPointsLocal(trip.id, testDb)).toBeNull();
  });

  it('persists and restores unfinished active sessions across reloads', async () => {
    const session: ActiveTrackingSession = {
      id: 'current',
      trip_id: createUuid(),
      activity_type: 'running',
      status: 'recording',
      started_at_ms: Date.now() - 60_000,
      active_segment_start_ms: Date.now() - 60_000,
      accumulated_active_ms: 0,
      pause_segment_start_ms: null,
      accumulated_paused_ms: 0,
      distance_meters: 520,
      max_speed_mps: 3.8,
      sequence_number: 5,
      last_accepted_point: null,
      last_heartbeat_ms: Date.now(),
      interruption_count: 0,
      interruption_reason: null,
      start_location_name: '',
      end_location_name: '',
      notes: '',
    };

    await saveActiveSession(session, testDb);
    const recovered = await getActiveSession(testDb);
    expect(recovered?.trip_id).toBe(session.trip_id);
    expect(recovered?.distance_meters).toBe(520);

    await clearActiveSession(testDb);
    expect(await getActiveSession(testDb)).toBeNull();
  });

  it('filters, sorts, and computes real statistics accurately', () => {
    const t1 = buildSampleTrip({
      activity_type: 'walking',
      distance_meters: 2000,
      duration_seconds: 1200,
      active_duration_seconds: 1200,
      started_at: '2026-12-10T06:00:00.000Z',
      start_location_name: 'Park Gate',
    }).trip;
    const t2 = buildSampleTrip({
      activity_type: 'motorcycle',
      distance_meters: 18000,
      duration_seconds: 2400,
      active_duration_seconds: 2100,
      started_at: '2026-12-18T08:00:00.000Z',
      start_location_name: 'Makati',
    }).trip;

    const stats = computeJourneyStatistics([t1, t2]);
    expect(stats.totalTrips).toBe(2);
    expect(stats.totalDistanceMeters).toBe(20_000);
    expect(stats.averageDistanceMeters).toBe(10_000);
    expect(stats.longestTrip?.id).toBe(t2.id);
    expect(stats.byActivity.walking.distanceMeters).toBe(2000);
    expect(stats.byActivity.motorcycle.distanceMeters).toBe(18_000);

    const onlyWalking = filterAndSortTrips([t1, t2], {
      search: '',
      activity: 'walking',
      dateFrom: '',
      dateTo: '',
      sortBy: 'newest',
    });
    expect(onlyWalking).toHaveLength(1);
    expect(onlyWalking[0].id).toBe(t1.id);

    const shortestFirst = filterAndSortTrips([t1, t2], {
      search: '',
      activity: 'all',
      dateFrom: '',
      dateTo: '',
      sortBy: 'shortest',
    });
    expect(shortestFirst[0].id).toBe(t1.id);
  });

  it('exports valid GPX 1.1 and CSV files', () => {
    const { trip, points } = buildSampleTrip();
    const gpx = exportTripToGpx({ ...trip, points });
    expect(gpx).toContain('<gpx version="1.1"');
    expect(gpx).toContain('<trkpt lat="14.599500" lon="120.984200">');
    expect(gpx).toContain('<type>motorcycle</type>');

    const pointsCsv = exportTripPointsToCsv({ ...trip, points });
    expect(pointsCsv.split('\n')).toHaveLength(3); // header + 2 points
    expect(pointsCsv).toContain('sequence_number');

    const summaryCsv = exportTripsSummaryToCsv([trip]);
    expect(summaryCsv).toContain('distance_km');
    expect(summaryCsv).toContain('12.500');
  });
});
