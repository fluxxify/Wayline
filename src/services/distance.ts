import { ACTIVITY_MAP } from '../config/activities';
import type { ActivityType, DistanceUnit, GpsPreferences, GpsReading, TrackPoint } from '../types/wayline';

export const EARTH_RADIUS_METERS = 6_371_008.8;
const METERS_PER_KILOMETER = 1000;
const METERS_PER_MILE = 1609.344;

export interface LatLngPoint {
  latitude: number;
  longitude: number;
}

export type PointRejectionReason =
  | 'invalid_coordinates'
  | 'out_of_order_timestamp'
  | 'poor_accuracy'
  | 'duplicate_coordinate'
  | 'stationary_drift'
  | 'impossible_jump';

export interface PointValidationResult {
  accepted: boolean;
  reason?: PointRejectionReason;
  deltaMeters: number;
  impliedSpeedKmh: number;
}

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

function toDegrees(radians: number): number {
  return (radians * 180) / Math.PI;
}

export function isValidCoordinates(latitude: number, longitude: number): boolean {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

/**
 * Great-circle distance between two WGS-84 coordinates using the Haversine formula.
 * Returns distance in meters.
 */
export function haversineDistanceMeters(a: LatLngPoint, b: LatLngPoint): number {
  if (!isValidCoordinates(a.latitude, a.longitude) || !isValidCoordinates(b.latitude, b.longitude)) {
    return 0;
  }

  const dLat = toRadians(b.latitude - a.latitude);
  const dLng = toRadians(b.longitude - a.longitude);
  const lat1 = toRadians(a.latitude);
  const lat2 = toRadians(b.latitude);

  const sinHalfLat = Math.sin(dLat / 2);
  const sinHalfLng = Math.sin(dLng / 2);

  const h =
    sinHalfLat * sinHalfLat +
    Math.cos(lat1) * Math.cos(lat2) * sinHalfLng * sinHalfLng;

  const clamped = Math.min(1, Math.max(0, h));
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(clamped));
}

export function haversineDistanceKm(a: LatLngPoint, b: LatLngPoint): number {
  return haversineDistanceMeters(a, b) / METERS_PER_KILOMETER;
}

export function metersToKilometers(meters: number): number {
  if (!Number.isFinite(meters) || meters < 0) return 0;
  return meters / METERS_PER_KILOMETER;
}

export function metersToMiles(meters: number): number {
  if (!Number.isFinite(meters) || meters < 0) return 0;
  return meters / METERS_PER_MILE;
}

export function mpsToKmh(mps: number | null | undefined): number {
  if (typeof mps !== 'number' || !Number.isFinite(mps) || mps < 0) return 0;
  return mps * 3.6;
}

export function mpsToMph(mps: number | null | undefined): number {
  if (typeof mps !== 'number' || !Number.isFinite(mps) || mps < 0) return 0;
  return mps * 2.23693629;
}

export function calculateBearing(a: LatLngPoint, b: LatLngPoint): number {
  const lat1 = toRadians(a.latitude);
  const lat2 = toRadians(b.latitude);
  const dLng = toRadians(b.longitude - a.longitude);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);

  return (toDegrees(Math.atan2(y, x)) + 360) % 360;
}

/**
 * Validates an incoming GPS fix against accuracy thresholds, duplicate coordinates,
 * stationary GPS drift, and physically impossible teleport jumps.
 */
export function validateGpsPoint(
  previousPoint: Pick<TrackPoint, 'latitude' | 'longitude' | 'recorded_at_ms' | 'accuracy'> | null,
  candidate: GpsReading,
  activity: ActivityType,
  preferences?: Partial<Pick<GpsPreferences, 'maxAccuracyMeters' | 'minDistanceMeters'>>
): PointValidationResult {
  if (!isValidCoordinates(candidate.latitude, candidate.longitude)) {
    return {
      accepted: false,
      reason: 'invalid_coordinates',
      deltaMeters: 0,
      impliedSpeedKmh: 0,
    };
  }

  const activityCfg = ACTIVITY_MAP[activity];
  const maxAccuracy = preferences?.maxAccuracyMeters ?? activityCfg.defaultAccuracyLimitMeters;
  const minDistance = Math.max(
    preferences?.minDistanceMeters ?? activityCfg.minMoveMeters,
    1
  );

  // Reject poor accuracy fixes before accepting into route calculations
  if (
    candidate.accuracy !== null &&
    Number.isFinite(candidate.accuracy) &&
    candidate.accuracy > maxAccuracy
  ) {
    return {
      accepted: false,
      reason: 'poor_accuracy',
      deltaMeters: 0,
      impliedSpeedKmh: 0,
    };
  }

  // First valid point starts the route
  if (!previousPoint) {
    return {
      accepted: true,
      deltaMeters: 0,
      impliedSpeedKmh: 0,
    };
  }

  // Reject stale or out-of-order timestamps
  const dtMs = candidate.recordedAt - previousPoint.recorded_at_ms;
  if (dtMs <= 0) {
    return {
      accepted: false,
      reason: 'out_of_order_timestamp',
      deltaMeters: 0,
      impliedSpeedKmh: 0,
    };
  }

  // Exact duplicate coordinates
  if (
    Math.abs(candidate.latitude - previousPoint.latitude) < 1e-7 &&
    Math.abs(candidate.longitude - previousPoint.longitude) < 1e-7
  ) {
    return {
      accepted: false,
      reason: 'duplicate_coordinate',
      deltaMeters: 0,
      impliedSpeedKmh: 0,
    };
  }

  const deltaMeters = haversineDistanceMeters(previousPoint, candidate);
  const dtSeconds = Math.max(dtMs / 1000, 0.25);
  const impliedSpeedKmh = (deltaMeters / dtSeconds) * 3.6;

  // Dynamic drift guard: if reported accuracy radius is large, require movement beyond a fraction of noise
  const accuracyNoiseFloor =
    candidate.accuracy !== null && candidate.accuracy > 15
      ? Math.min(candidate.accuracy * 0.45, 25)
      : 0;
  const effectiveMinMove = Math.max(minDistance, accuracyNoiseFloor);

  if (deltaMeters < effectiveMinMove) {
    return {
      accepted: false,
      reason: 'stationary_drift',
      deltaMeters,
      impliedSpeedKmh,
    };
  }

  // Reject impossible GPS teleport spikes
  if (impliedSpeedKmh > activityCfg.maxPlausibleSpeedKmh) {
    return {
      accepted: false,
      reason: 'impossible_jump',
      deltaMeters,
      impliedSpeedKmh,
    };
  }

  return {
    accepted: true,
    deltaMeters,
    impliedSpeedKmh,
  };
}

/**
 * Recomputes total distance strictly from accepted consecutive track points.
 */
export function calculateRouteDistanceMeters(points: LatLngPoint[]): number {
  if (points.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += haversineDistanceMeters(points[i - 1], points[i]);
  }
  return total;
}

export function formatDistance(
  meters: number,
  unit: DistanceUnit = 'km',
  options?: { includeUnit?: boolean; showMetersBelowKm?: boolean }
): string {
  const safeMeters = Number.isFinite(meters) && meters > 0 ? meters : 0;
  const includeUnit = options?.includeUnit ?? true;

  if (unit === 'mi') {
    const miles = metersToMiles(safeMeters);
    const val = miles >= 100 ? miles.toFixed(1) : miles.toFixed(2);
    return includeUnit ? `${val} mi` : val;
  }

  if (options?.showMetersBelowKm && safeMeters < 1000) {
    const rounded = Math.round(safeMeters);
    return includeUnit ? `${rounded} m` : String(rounded);
  }

  const km = metersToKilometers(safeMeters);
  const val = km >= 100 ? km.toFixed(1) : km.toFixed(2);
  return includeUnit ? `${val} km` : val;
}

export function formatSpeed(mps: number, unit: DistanceUnit = 'km'): string {
  const value = unit === 'mi' ? mpsToMph(mps) : mpsToKmh(mps);
  return `${value.toFixed(1)} ${unit === 'mi' ? 'mph' : 'km/h'}`;
}

export function formatDurationHms(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

export function formatDurationCompact(totalSeconds: number): string {
  const clamped = Math.max(0, Math.round(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  if (clamped < 60) return `${clamped}s`;
  const totalMinutes = Math.floor(clamped / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}

export function formatCoordinates(lat: number | null, lng: number | null): string {
  if (lat === null || lng === null || !isValidCoordinates(lat, lng)) {
    return 'No GPS fix';
  }
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

export function formatDateTime(isoOrMs: string | number): string {
  const d = new Date(isoOrMs);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(d);
}

export function formatTimeOnly(isoOrMs: string | number): string {
  const d = new Date(isoOrMs);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  }).format(d);
}
