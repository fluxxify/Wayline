import { describe, expect, it, vi } from 'vitest';
import type {
  BackgroundGeolocationPlugin,
  CallbackError,
  Location,
  WatcherOptions,
} from '@capacitor-community/background-geolocation';
import { CapacitorBackgroundGeolocationProvider } from './capacitorLocationBridge';

function createMockNativePlugin() {
  let cb: ((position?: Location, error?: CallbackError) => void) | null = null;
  let capturedOptions: WatcherOptions | null = null;

  const addWatcher = vi.fn(
    async (
      options: WatcherOptions,
      callback: (position?: Location, error?: CallbackError) => void
    ) => {
      capturedOptions = options;
      cb = callback;
      return 'native-watcher-1';
    }
  );
  const removeWatcher = vi.fn(async () => {});
  const openSettings = vi.fn(async () => {});

  const plugin: BackgroundGeolocationPlugin = {
    addWatcher,
    removeWatcher,
    openSettings,
  };

  return {
    plugin,
    addWatcher,
    removeWatcher,
    openSettings,
    getCapturedOptions: () => capturedOptions,
    emitLocation: (loc: Location) => cb?.(loc, undefined),
    emitError: (err: CallbackError) => cb?.(undefined, err),
  };
}

describe('CapacitorBackgroundGeolocationProvider (Phase 10 Automated Tests)', () => {
  it('starts foreground service watcher with background notification, prevents duplicate watchers, and cleans up', async () => {
    const mock = createMockNativePlugin();
    const provider = new CapacitorBackgroundGeolocationProvider(mock.plugin, () => true);
    const onPosition = vi.fn();
    const onError = vi.fn();

    expect(provider.isSupported()).toBe(true);
    expect(provider.supportsTrueBackgroundExecution).toBe(true);

    const started = provider.startWatching(
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000, backgroundMode: true },
      { onPosition, onError }
    );
    const duplicate = provider.startWatching(
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000, backgroundMode: true },
      { onPosition, onError }
    );

    expect(started).toBe(true);
    expect(duplicate).toBe(false);

    // Let addWatcher promise settle
    await Promise.resolve();
    expect(mock.addWatcher).toHaveBeenCalledTimes(1);
    expect(mock.getCapturedOptions()?.backgroundTitle).toContain('WAYLINE');
    expect(mock.getCapturedOptions()?.backgroundMessage).toContain('screen locked');

    mock.emitLocation({
      latitude: 14.5995,
      longitude: 120.9842,
      accuracy: 6,
      altitude: 15,
      altitudeAccuracy: 3,
      simulated: false,
      bearing: 180,
      speed: 12.5,
      time: 1_760_000_000_000,
    });

    expect(onPosition).toHaveBeenCalledWith({
      latitude: 14.5995,
      longitude: 120.9842,
      accuracy: 6,
      altitude: 15,
      speed: 12.5,
      heading: 180,
      recordedAt: 1_760_000_000_000,
    });

    provider.stopWatching();
    expect(mock.removeWatcher).toHaveBeenCalledWith({ id: 'native-watcher-1' });
    expect(provider.isWatching()).toBe(false);
  });

  it('maps NOT_AUTHORIZED native error cleanly to permission_denied', async () => {
    const mock = createMockNativePlugin();
    const provider = new CapacitorBackgroundGeolocationProvider(mock.plugin, () => true);
    const onError = vi.fn();

    provider.startWatching(
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 },
      { onPosition: vi.fn(), onError }
    );
    await Promise.resolve();

    const err = new Error('Background permission denied') as CallbackError;
    err.code = 'NOT_AUTHORIZED';
    mock.emitError(err);

    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'permission_denied',
      })
    );
  });

  it('reports unsupported safely when invoked outside native Capacitor runtime', () => {
    const mock = createMockNativePlugin();
    const provider = new CapacitorBackgroundGeolocationProvider(mock.plugin, () => false);
    const onError = vi.fn();

    expect(provider.isSupported()).toBe(false);
    expect(
      provider.startWatching(
        { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 },
        { onPosition: vi.fn(), onError }
      )
    ).toBe(false);
    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'unsupported' })
    );
  });

  it('omits background notification during idle preview and safely disposes superseded watchers on rapid restart', async () => {
    let resolveFirst!: (id: string) => void;
    let resolveSecond!: (id: string) => void;
    let callNum = 0;

    const addWatcher = vi.fn((_opts: WatcherOptions) => {
      callNum += 1;
      return new Promise<string>((resolve) => {
        if (callNum === 1) resolveFirst = resolve;
        else resolveSecond = resolve;
      });
    });
    const removeWatcher = vi.fn(async () => {});
    const plugin: BackgroundGeolocationPlugin = {
      addWatcher,
      removeWatcher,
      openSettings: vi.fn(async () => {}),
    };

    const provider = new CapacitorBackgroundGeolocationProvider(plugin, () => true);

    // Preview mode (backgroundMode: false) — no persistent recording notification
    provider.startWatching(
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000, backgroundMode: false },
      { onPosition: vi.fn(), onError: vi.fn() }
    );
    expect(addWatcher.mock.calls[0][0].backgroundTitle).toBeUndefined();

    // Rapid stop + start before first addWatcher resolves
    provider.stopWatching();
    provider.startWatching(
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000, backgroundMode: true },
      { onPosition: vi.fn(), onError: vi.fn() }
    );

    resolveFirst('stale-watcher-1');
    resolveSecond('active-watcher-2');
    await Promise.resolve();
    await Promise.resolve();

    // Stale watcher must be disposed automatically, leaving only active-watcher-2
    expect(removeWatcher).toHaveBeenCalledWith({ id: 'stale-watcher-1' });
    expect(provider.isWatching()).toBe(true);
  });
});
