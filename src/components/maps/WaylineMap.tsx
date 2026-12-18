import { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Circle,
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import type { GpsReading, MapStyleId, TrackPoint } from '../../types/wayline';
import { formatCoordinates } from '../../services/distance';

const DEFAULT_CENTER: [number, number] = [14.5995, 120.9842]; // Neutral fallback only before first GPS lock

const CUSTOM_TILE_URL = (import.meta.env.VITE_MAP_TILE_URL as string | undefined)?.trim();
const CUSTOM_TILE_ATTR = (import.meta.env.VITE_MAP_TILE_ATTRIBUTION as string | undefined)?.trim();

const TILE_CONFIG: Record<MapStyleId, { url: string; attribution: string; darkFilter: boolean }> = {
  standard: {
    url: CUSTOM_TILE_URL || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution:
      CUSTOM_TILE_ATTR ||
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
    darkFilter: false,
  },
  dark: {
    url: CUSTOM_TILE_URL || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution:
      CUSTOM_TILE_ATTR ||
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
    darkFilter: true,
  },
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics',
    darkFilter: false,
  },
};

function createLiveLocationIcon(): L.DivIcon {
  return L.divIcon({
    className: 'wayline-marker-shell',
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    html: `
      <div style="position:relative;width:34px;height:34px;display:flex;align-items:center;justify-content:center;">
        <span class="wayline-beacon-ring"></span>
        <span style="position:relative;width:16px;height:16px;border-radius:9999px;background:#2563eb;border:3px solid #ffffff;box-shadow:0 0 12px rgba(37,99,235,0.85);"></span>
      </div>
    `,
  });
}

function createPinIcon(label: 'S' | 'E', bg: string): L.DivIcon {
  return L.divIcon({
    className: 'wayline-marker-shell',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: `
      <div style="width:28px;height:28px;border-radius:9999px;background:${bg};color:#ffffff;font-weight:800;font-size:12px;display:flex;align-items:center;justify-content:center;border:2.5px solid #ffffff;box-shadow:0 4px 12px rgba(8,16,33,0.45);">
        ${label}
      </div>
    `,
  });
}

function MapBehaviorController({
  currentPosition,
  routePoints,
  autoFollow,
  recenterSignal,
  fitRouteOnLoad,
  onUserPan,
}: {
  currentPosition: GpsReading | null;
  routePoints: TrackPoint[];
  autoFollow: boolean;
  recenterSignal: number;
  fitRouteOnLoad: boolean;
  onUserPan?: () => void;
}) {
  const map = useMap();
  const lastRecenterRef = useRef<number>(recenterSignal);

  useMapEvents({
    dragstart: () => {
      onUserPan?.();
    },
  });

  // Auto-follow live GPS updates
  useEffect(() => {
    if (!autoFollow || !currentPosition) return;
    const targetZoom = Math.max(map.getZoom(), 16);
    map.setView([currentPosition.latitude, currentPosition.longitude], targetZoom, {
      animate: true,
    });
  }, [autoFollow, currentPosition, map]);

  // Manual recenter button trigger — fires ONLY when recenterSignal actually increments
  useEffect(() => {
    if (recenterSignal === 0 || recenterSignal === lastRecenterRef.current) return;
    lastRecenterRef.current = recenterSignal;
    if (currentPosition) {
      map.flyTo([currentPosition.latitude, currentPosition.longitude], Math.max(map.getZoom(), 16), {
        duration: 0.55,
      });
    } else if (routePoints.length >= 2) {
      const bounds = L.latLngBounds(routePoints.map((p) => [p.latitude, p.longitude]));
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 17 });
    } else if (routePoints.length === 1) {
      map.flyTo([routePoints[0].latitude, routePoints[0].longitude], 16, { duration: 0.55 });
    }
  }, [currentPosition, map, recenterSignal, routePoints]);

  // Fit static route preview / details bounds
  useEffect(() => {
    if (!fitRouteOnLoad || routePoints.length === 0) return;
    if (routePoints.length === 1) {
      map.setView([routePoints[0].latitude, routePoints[0].longitude], 16);
      return;
    }
    const bounds = L.latLngBounds(routePoints.map((p) => [p.latitude, p.longitude]));
    map.fitBounds(bounds, { padding: [32, 32], maxZoom: 17 });
  }, [fitRouteOnLoad, map, routePoints]);

  return null;
}

export interface WaylineMapProps {
  mapStyle?: MapStyleId;
  currentPosition?: GpsReading | null;
  routePoints?: TrackPoint[];
  routeColor?: string;
  autoFollow?: boolean;
  recenterSignal?: number;
  onUserPan?: () => void;
  showAccuracyCircle?: boolean;
  showStartEndMarkers?: boolean;
  showEndMarker?: boolean;
  fitRouteOnLoad?: boolean;
  interactive?: boolean;
  className?: string;
}

export function WaylineMap({
  mapStyle = 'dark',
  currentPosition = null,
  routePoints = [],
  routeColor = '#3b82f6',
  autoFollow = false,
  recenterSignal = 0,
  onUserPan,
  showAccuracyCircle = true,
  showStartEndMarkers = true,
  showEndMarker = false,
  fitRouteOnLoad = false,
  interactive = true,
  className = 'w-full h-full',
}: WaylineMapProps) {
  const tile = TILE_CONFIG[mapStyle] ?? TILE_CONFIG.standard;

  const polylinePositions = useMemo<[number, number][]>(
    () => routePoints.map((pt) => [pt.latitude, pt.longitude]),
    [routePoints]
  );

  const initialCenter = useMemo<[number, number]>(() => {
    if (currentPosition) return [currentPosition.latitude, currentPosition.longitude];
    if (routePoints.length > 0) return [routePoints[0].latitude, routePoints[0].longitude];
    return DEFAULT_CENTER;
  }, []);

  const liveIcon = useMemo(() => createLiveLocationIcon(), []);
  const startIcon = useMemo(() => createPinIcon('S', '#10b981'), []);
  const endIcon = useMemo(() => createPinIcon('E', '#1d4ed8'), []);

  const startPoint = routePoints[0] ?? null;
  const endPoint = routePoints.length > 1 ? routePoints[routePoints.length - 1] : null;

  return (
    <div className={`${className} ${tile.darkFilter ? 'wayline-map-dark' : ''}`}>
      <MapContainer
        center={initialCenter}
        zoom={currentPosition || routePoints.length > 0 ? 16 : 13}
        zoomControl={false}
        dragging={interactive}
        scrollWheelZoom={interactive}
        doubleClickZoom={interactive}
        touchZoom={interactive}
        className="w-full h-full"
      >
        <TileLayer url={tile.url} attribution={tile.attribution} maxZoom={19} />

        <MapBehaviorController
          currentPosition={currentPosition}
          routePoints={routePoints}
          autoFollow={autoFollow}
          recenterSignal={recenterSignal}
          fitRouteOnLoad={fitRouteOnLoad}
          onUserPan={onUserPan}
        />

        {/* Traveled Route Polyline */}
        {polylinePositions.length >= 2 && (
          <>
            <Polyline
              positions={polylinePositions}
              pathOptions={{ color: '#081021', weight: 8, opacity: 0.45, lineCap: 'round' }}
            />
            <Polyline
              positions={polylinePositions}
              pathOptions={{ color: routeColor, weight: 4.5, opacity: 0.95, lineCap: 'round' }}
            />
          </>
        )}

        {/* Start Marker */}
        {showStartEndMarkers && startPoint && (
          <Marker position={[startPoint.latitude, startPoint.longitude]} icon={startIcon}>
            <Popup>
              <div className="text-xs font-semibold">
                Start Point
                <div className="font-mono text-[11px] text-slate-600 mt-0.5">
                  {formatCoordinates(startPoint.latitude, startPoint.longitude)}
                </div>
              </div>
            </Popup>
          </Marker>
        )}

        {/* Destination Marker (for completed routes / details) */}
        {showStartEndMarkers && showEndMarker && endPoint && (
          <Marker position={[endPoint.latitude, endPoint.longitude]} icon={endIcon}>
            <Popup>
              <div className="text-xs font-semibold">
                Destination
                <div className="font-mono text-[11px] text-slate-600 mt-0.5">
                  {formatCoordinates(endPoint.latitude, endPoint.longitude)}
                </div>
              </div>
            </Popup>
          </Marker>
        )}

        {/* Current Live GPS Location Marker + Accuracy Radius */}
        {currentPosition && (
          <>
            {showAccuracyCircle &&
              currentPosition.accuracy !== null &&
              currentPosition.accuracy > 0 && (
                <Circle
                  center={[currentPosition.latitude, currentPosition.longitude]}
                  radius={Math.min(currentPosition.accuracy, 200)}
                  pathOptions={{
                    color: '#3b82f6',
                    fillColor: '#3b82f6',
                    fillOpacity: 0.14,
                    weight: 1.5,
                  }}
                />
              )}
            <Marker
              position={[currentPosition.latitude, currentPosition.longitude]}
              icon={liveIcon}
            >
              <Popup>
                <div className="text-xs font-semibold">
                  Current GPS Location
                  <div className="font-mono text-[11px] text-slate-600 mt-0.5">
                    {formatCoordinates(currentPosition.latitude, currentPosition.longitude)}
                  </div>
                  {currentPosition.accuracy !== null && (
                    <div className="text-[11px] text-slate-600">
                      Accuracy: ±{Math.round(currentPosition.accuracy)}m
                    </div>
                  )}
                </div>
              </Popup>
            </Marker>
          </>
        )}
      </MapContainer>
    </div>
  );
}
