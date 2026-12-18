import { useCallback, useEffect, useRef, useState } from 'react';
import {
  classifyGpsSignal,
  createLocationProvider,
  type LocationProvider,
  type WatchOptions,
} from '../services/gps';
import type {
  GpsErrorInfo,
  GpsPermissionState,
  GpsReading,
  GpsSignalQuality,
} from '../types/wayline';

export interface UseGeolocationOptions {
  enableHighAccuracy?: boolean;
  maximumAge?: number;
  timeout?: number;
  autoWatch?: boolean;
  provider?: LocationProvider;
  onPosition?: (reading: GpsReading) => void;
  onError?: (error: GpsErrorInfo) => void;
}

export function useGeolocation(options: UseGeolocationOptions = {}) {
  const {
    enableHighAccuracy = true,
    maximumAge = 2000,
    timeout = 15000,
    autoWatch = false,
    provider: injectedProvider,
    onPosition,
    onError,
  } = options;

  const providerRef = useRef<LocationProvider>(injectedProvider ?? createLocationProvider());
  const onPositionRef = useRef(onPosition);
  const onErrorRef = useRef(onError);
  onPositionRef.current = onPosition;
  onErrorRef.current = onError;

  const [permission, setPermission] = useState<GpsPermissionState>('unknown');
  const [position, setPosition] = useState<GpsReading | null>(null);
  const [signalQuality, setSignalQuality] = useState<GpsSignalQuality>('searching');
  const [error, setError] = useState<GpsErrorInfo | null>(null);
  const [isWatching, setIsWatching] = useState(false);

  const watchOptions: WatchOptions = {
    enableHighAccuracy,
    maximumAge,
    timeout,
  };

  useEffect(() => {
    let active = true;
    void providerRef.current.queryPermission().then((state) => {
      if (active) {
        setPermission(state);
        if (state === 'denied') {
          setSignalQuality('denied');
        } else if (state === 'unsupported') {
          setSignalQuality('unavailable');
        }
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handlePosition = useCallback((reading: GpsReading) => {
    setPosition(reading);
    setPermission('granted');
    setError(null);
    setSignalQuality(classifyGpsSignal(reading.accuracy));
    onPositionRef.current?.(reading);
  }, []);

  const handleError = useCallback((err: GpsErrorInfo) => {
    setError(err);
    if (err.code === 'permission_denied') {
      setPermission('denied');
      setSignalQuality('denied');
    } else if (err.code === 'timeout') {
      setSignalQuality('timeout');
    } else {
      setSignalQuality('unavailable');
    }
    onErrorRef.current?.(err);
  }, []);

  const requestCurrentPosition = useCallback(async (): Promise<GpsReading | null> => {
    setSignalQuality('searching');
    try {
      const reading = await providerRef.current.getCurrentPosition({
        enableHighAccuracy,
        maximumAge,
        timeout,
      });
      handlePosition(reading);
      return reading;
    } catch (err) {
      handleError(err as GpsErrorInfo);
      return null;
    }
  }, [enableHighAccuracy, handleError, handlePosition, maximumAge, timeout]);

  const startWatching = useCallback(() => {
    if (providerRef.current.isWatching()) {
      setIsWatching(true);
      return true;
    }
    setSignalQuality((prev) => (prev === 'denied' ? 'denied' : 'searching'));
    const started = providerRef.current.startWatching(
      { enableHighAccuracy, maximumAge, timeout },
      {
        onPosition: handlePosition,
        onError: handleError,
      }
    );
    setIsWatching(started);
    return started;
  }, [enableHighAccuracy, handleError, handlePosition, maximumAge, timeout]);

  const stopWatching = useCallback(() => {
    providerRef.current.stopWatching();
    setIsWatching(false);
  }, []);

  useEffect(() => {
    if (!autoWatch) return;
    startWatching();
    return () => {
      providerRef.current.stopWatching();
      setIsWatching(false);
    };
  }, [autoWatch, startWatching]);

  return {
    provider: providerRef.current,
    isSupported: providerRef.current.isSupported(),
    supportsTrueBackgroundExecution: providerRef.current.supportsTrueBackgroundExecution,
    permission,
    position,
    signalQuality,
    error,
    isWatching,
    watchOptions,
    requestCurrentPosition,
    startWatching,
    stopWatching,
  };
}
