import { describe, expect, it, vi } from 'vitest';
import { WebGeolocationProvider } from './gps';

function createMockGeolocation() {
  let successCb: PositionCallback | null = null;
  let errorCb: PositionErrorCallback | null = null;
  const watchPosition = vi.fn((s: PositionCallback, e?: PositionErrorCallback | null) => {
    successCb = s;
    errorCb = e ?? null;
    return 42;
  });
  const clearWatch = vi.fn();
  const getCurrentPosition = vi.fn();

  const geo: Geolocation = {
    watchPosition,
    clearWatch,
    getCurrentPosition,
  };

  return {
    geo,
    watchPosition,
    clearWatch,
    emitPosition: (lat: number, lng: number, accuracy = 8) => {
      successCb?.({
        coords: {
          latitude: lat,
          longitude: lng,
          accuracy,
          altitude: 15,
          altitudeAccuracy: 5,
          heading: 90,
          speed: 4.5,
          toJSON: () => ({}),
        },
        timestamp: Date.now(),
        toJSON: () => ({}),
      });
    },
    emitError: (code: number, message: string) => {
      errorCb?.({
        code,
        message,
        PERMISSION_DENIED: 1,
        POSITION_UNAVAILABLE: 2,
        TIMEOUT: 3,
      });
    },
  };
}

describe('WebGeolocationProvider (Automated GPS Provider Tests)', () => {
  it('prevents duplicate watchers and cleans up on stopWatching()', () => {
    const mock = createMockGeolocation();
    const provider = new WebGeolocationProvider(mock.geo);
    const onPosition = vi.fn();
    const onError = vi.fn();

    const firstStart = provider.startWatching(
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 10000 },
      { onPosition, onError }
    );
    const secondStart = provider.startWatching(
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 10000 },
      { onPosition, onError }
    );

    expect(firstStart).toBe(true);
    expect(secondStart).toBe(false);
    expect(mock.watchPosition).toHaveBeenCalledTimes(1);
    expect(provider.isWatching()).toBe(true);

    mock.emitPosition(14.6, 120.98, 6);
    expect(onPosition).toHaveBeenCalledTimes(1);
    expect(onPosition.mock.calls[0][0].latitude).toBe(14.6);

    provider.stopWatching();
    expect(mock.clearWatch).toHaveBeenCalledWith(42);
    expect(provider.isWatching()).toBe(false);
  });

  it('classifies permission denied, position unavailable, and timeout errors explicitly', () => {
    const mock = createMockGeolocation();
    const provider = new WebGeolocationProvider(mock.geo);
    const onError = vi.fn();

    provider.startWatching(
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 10000 },
      { onPosition: vi.fn(), onError }
    );

    mock.emitError(1, 'User denied Geolocation');
    expect(onError.mock.calls[0][0].code).toBe('permission_denied');

    mock.emitError(2, 'Location unavailable');
    expect(onError.mock.calls[1][0].code).toBe('position_unavailable');

    mock.emitError(3, 'Timeout expired');
    expect(onError.mock.calls[2][0].code).toBe('timeout');
  });

  it('handles unsupported browsers safely without throwing', () => {
    const provider = new WebGeolocationProvider(null);
    const onError = vi.fn();

    expect(provider.isSupported()).toBe(false);
    expect(
      provider.startWatching(
        { enableHighAccuracy: true, maximumAge: 1000, timeout: 10000 },
        { onPosition: vi.fn(), onError }
      )
    ).toBe(false);
    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'unsupported' })
    );
  });
});
