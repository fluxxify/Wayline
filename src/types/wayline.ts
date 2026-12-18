export type ActivityType =
  | 'walking'
  | 'running'
  | 'motorcycle'
  | 'car'
  | 'commuting'
  | 'other';

export type TripStatus =
  | 'recording'
  | 'paused'
  | 'interrupted'
  | 'completed'
  | 'cancelled';

export type SyncStatus = 'local_only' | 'pending' | 'synced' | 'failed';

export type DistanceUnit = 'km' | 'mi';
export type ThemeMode = 'dark' | 'light' | 'system';
export type MapStyleId = 'standard' | 'dark' | 'satellite';

export type NavigationPage =
  | 'dashboard'
  | 'tracking'
  | 'history'
  | 'details'
  | 'statistics'
  | 'settings';

export type GpsPermissionState =
  | 'granted'
  | 'denied'
  | 'prompt'
  | 'unsupported'
  | 'unknown';

export type GpsSignalQuality =
  | 'excellent'
  | 'good'
  | 'fair'
  | 'poor'
  | 'searching'
  | 'denied'
  | 'unavailable'
  | 'timeout'
  | 'interrupted';

export type GpsErrorCode =
  | 'permission_denied'
  | 'position_unavailable'
  | 'timeout'
  | 'unsupported'
  | 'poor_accuracy'
  | 'signal_lost'
  | 'browser_suspended';

export interface GpsErrorInfo {
  code: GpsErrorCode;
  title: string;
  message: string;
  timestamp: number;
  recoverable: boolean;
}

export interface GpsReading {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  altitude: number | null;
  speed: number | null; // meters per second (native GeolocationCoordinates.speed)
  heading: number | null;
  recordedAt: number; // Unix epoch ms
}

export interface TrackPoint {
  id: string;
  trip_id: string;
  user_id: string | null;
  latitude: number;
  longitude: number;
  accuracy: number | null;
  altitude: number | null;
  speed: number | null; // m/s
  heading: number | null;
  recorded_at: string; // ISO 8601
  recorded_at_ms: number;
  sequence_number: number;
}

export interface RawGpsPoint {
  id: string;
  trip_id: string;
  latitude: number;
  longitude: number;
  accuracy: number | null;
  altitude: number | null;
  speed: number | null;
  recorded_at: string;
  accepted: boolean;
  rejection_reason?: string;
}

export interface Trip {
  id: string;
  user_id: string | null;
  activity_type: ActivityType;
  start_latitude: number | null;
  start_longitude: number | null;
  end_latitude: number | null;
  end_longitude: number | null;
  start_location_name: string;
  end_location_name: string;
  distance_meters: number;
  duration_seconds: number;
  active_duration_seconds: number;
  paused_duration_seconds: number;
  started_at: string; // ISO 8601
  ended_at: string | null; // ISO 8601
  status: TripStatus;
  notes: string;
  point_count: number;
  max_speed_mps: number;
  interruption_count: number;
  sync_status: SyncStatus;
  created_at: string;
  updated_at: string;
}

export interface TripWithPoints extends Trip {
  points: TrackPoint[];
}

export interface ActiveTrackingSession {
  id: 'current';
  trip_id: string;
  activity_type: ActivityType;
  status: 'recording' | 'paused' | 'interrupted';
  started_at_ms: number;
  active_segment_start_ms: number | null;
  accumulated_active_ms: number;
  pause_segment_start_ms: number | null;
  accumulated_paused_ms: number;
  distance_meters: number;
  max_speed_mps: number;
  sequence_number: number;
  last_accepted_point: TrackPoint | null;
  last_heartbeat_ms: number;
  interruption_count: number;
  interruption_reason: string | null;
  start_location_name: string;
  end_location_name: string;
  notes: string;
}

export interface MapPreferences {
  style: MapStyleId;
  autoFollow: boolean;
  showAccuracyCircle: boolean;
  showStartEndMarkers: boolean;
}

export interface GpsPreferences {
  enableHighAccuracy: boolean;
  maxAccuracyMeters: number;
  minDistanceMeters: number;
  gpsTimeoutMs: number;
  keepScreenAwake: boolean;
  saveRawPoints: boolean;
}

export interface UserSettings {
  id: 'user_settings';
  user_id: string | null;
  display_name: string;
  email: string;
  distance_unit: DistanceUnit;
  theme: ThemeMode;
  map_preferences: MapPreferences;
  gps_preferences: GpsPreferences;
  auto_sync: boolean;
  updated_at: string;
}

export interface SyncQueueItem {
  queue_id?: number;
  entity_type: 'trip' | 'settings';
  entity_id: string;
  action: 'upsert' | 'delete';
  status: 'pending' | 'processing' | 'failed';
  attempts: number;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface TripFilterOptions {
  search: string;
  activity: ActivityType | 'all';
  dateFrom: string;
  dateTo: string;
  sortBy: 'newest' | 'oldest' | 'longest' | 'shortest';
}

export interface ActivityBreakdownItem {
  activity: ActivityType;
  tripCount: number;
  distanceMeters: number;
  durationSeconds: number;
  percentage: number;
}

export interface JourneyStatistics {
  totalTrips: number;
  totalDistanceMeters: number;
  totalDurationSeconds: number;
  totalActiveDurationSeconds: number;
  averageDistanceMeters: number;
  longestTrip: Trip | null;
  byActivity: Record<ActivityType, ActivityBreakdownItem>;
}
