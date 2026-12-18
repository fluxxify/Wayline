import { describe, expect, it } from 'vitest';
import {
  calculateRouteDistanceMeters,
  formatDistance,
  formatDurationHms,
  haversineDistanceKm,
  haversineDistanceMeters,
  metersToMiles,
  validateGpsPoint,
} from './distance';
import type { GpsReading, TrackPoint } from '../types/wayline';

// Clearly labeled automated test fixture coordinates (never presented as live hardware GPS proof)
const BASE_TIME = 1_760_000_000_000;

function makePrevPoint(lat: number, lng: number, recordedAtMs = BASE_TIME): TrackPoint {
  return {
    id: 'pt-0',
    trip_id: 'trip-test',
    user_id: null,
    latitude: lat,
    longitude: lng,
    accuracy: 8,
    altitude: null,
    speed: 0,
    heading: null,
    recorded_at: new Date(recordedAtMs).toISOString(),
    recorded_at_ms: recordedAtMs,
    sequence_number: 0,
  };
}

describe('WAYLINE Distance & GPS Filtering Engine (Automated Tests)', () => {
  it('computes accurate Haversine distance between two known coordinates', () => {
    // 1 degree of latitude near equator is ~111.195 km
    const distKm = haversineDistanceKm(
      { latitude: 14.0, longitude: 121.0 },
      { latitude: 15.0, longitude: 121.0 }
    );
    expect(distKm).toBeGreaterThan(111.1);
    expect(distKm).toBeLessThan(111.3);

    // Identical coordinates = 0 meters
    expect(
      haversineDistanceMeters(
        { latitude: 14.5995, longitude: 120.9842 },
        { latitude: 14.5995, longitude: 120.9842 }
      )
    ).toBe(0);
  });

  it('converts meters accurately to kilometers and miles', () => {
    expect(metersToMiles(1609.344)).toBeCloseTo(1.0, 5);
    expect(formatDistance(1250, 'km')).toBe('1.25 km');
    expect(formatDistance(450, 'km', { showMetersBelowKm: true })).toBe('450 m');
    expect(formatDistance(1609.344, 'mi')).toBe('1.00 mi');
    expect(formatDurationHms(3665)).toBe('01:01:05');
  });

  it('rejects GPS readings with poor accuracy', () => {
    const prev = makePrevPoint(14.5995, 120.9842);
    const poorReading: GpsReading = {
      latitude: 14.6001,
      longitude: 120.9842,
      accuracy: 120,
      altitude: null,
      speed: null,
      heading: null,
      recordedAt: BASE_TIME + 5000,
    };
    const res = validateGpsPoint(prev, poorReading, 'walking', { maxAccuracyMeters: 50 });
    expect(res.accepted).toBe(false);
    expect(res.reason).toBe('poor_accuracy');
  });

  it('filters stationary GPS jitter and duplicate coordinates', () => {
    const prev = makePrevPoint(14.5995, 120.9842);

    const dup: GpsReading = {
      latitude: 14.5995,
      longitude: 120.9842,
      accuracy: 5,
      altitude: null,
      speed: 0,
      heading: null,
      recordedAt: BASE_TIME + 3000,
    };
    expect(validateGpsPoint(prev, dup, 'walking').reason).toBe('duplicate_coordinate');

    // ~1.1m jitter while walking (min move is 3m)
    const jitter: GpsReading = {
      latitude: 14.59951,
      longitude: 120.9842,
      accuracy: 8,
      altitude: null,
      speed: 0,
      heading: null,
      recordedAt: BASE_TIME + 3000,
    };
    expect(validateGpsPoint(prev, jitter, 'walking').reason).toBe('stationary_drift');
  });

  it('accepts realistic walking, running, and motorcycle movements', () => {
    const prev = makePrevPoint(14.5995, 120.9842);

    // Walking: ~11m in 8s (~5 km/h)
    const walk: GpsReading = {
      latitude: 14.5996,
      longitude: 120.9842,
      accuracy: 8,
      altitude: null,
      speed: 1.4,
      heading: 0,
      recordedAt: BASE_TIME + 8000,
    };
    const walkRes = validateGpsPoint(prev, walk, 'walking');
    expect(walkRes.accepted).toBe(true);
    expect(walkRes.deltaMeters).toBeGreaterThan(10);

    // Running: ~33m in 10s (~12 km/h)
    const run: GpsReading = {
      latitude: 14.5998,
      longitude: 120.9842,
      accuracy: 8,
      altitude: null,
      speed: 3.3,
      heading: 0,
      recordedAt: BASE_TIME + 10000,
    };
    expect(validateGpsPoint(prev, run, 'running').accepted).toBe(true);

    // Motorcycle: ~111m in 5s (~80 km/h)
    const moto: GpsReading = {
      latitude: 14.6005,
      longitude: 120.9842,
      accuracy: 10,
      altitude: null,
      speed: 22.2,
      heading: 0,
      recordedAt: BASE_TIME + 5000,
    };
    expect(validateGpsPoint(prev, moto, 'motorcycle').accepted).toBe(true);
  });

  it('rejects impossible GPS teleport jumps and out-of-order timestamps', () => {
    const prev = makePrevPoint(14.5995, 120.9842);

    // 11 km jump in 2 seconds (~20,000 km/h)
    const jump: GpsReading = {
      latitude: 14.7,
      longitude: 120.9842,
      accuracy: 10,
      altitude: null,
      speed: null,
      heading: null,
      recordedAt: BASE_TIME + 2000,
    };
    expect(validateGpsPoint(prev, jump, 'motorcycle').reason).toBe('impossible_jump');

    // Out-of-order timestamp
    const stale: GpsReading = {
      latitude: 14.5998,
      longitude: 120.9842,
      accuracy: 8,
      altitude: null,
      speed: 2,
      heading: 0,
      recordedAt: BASE_TIME - 1000,
    };
    expect(validateGpsPoint(prev, stale, 'running').reason).toBe('out_of_order_timestamp');
  });

  it('calculates total route distance accurately from consecutive accepted points', () => {
    const dist = calculateRouteDistanceMeters([
      { latitude: 14.5995, longitude: 120.9842 },
      { latitude: 14.6005, longitude: 120.9842 },
      { latitude: 14.6015, longitude: 120.9842 },
    ]);
    // 0.002 deg latitude ≈ 222.4 meters
    expect(dist).toBeGreaterThan(220);
    expect(dist).toBeLessThan(225);
  });
});
