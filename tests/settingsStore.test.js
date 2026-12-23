import { describe, expect, it } from 'vitest';
import { SettingsStore } from '../src/state/SettingsStore.js';

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, val) {
      map.set(key, String(val));
    },
  };
}

describe('SettingsStore persistence & records', () => {
  it('persists settings, best run times, and zone Echoes across reloads', () => {
    const storage = createMemoryStorage();
    const store = new SettingsStore(storage);

    expect(store.get('cameraMode')).toBe('surface-aligned');
    expect(store.get('graphicsProfile')).toBe('high');

    store.set('cameraMode', 'world-horizon');
    store.set('graphicsProfile', 'smooth');
    store.set('touchLayout', 'left-handed');
    store.set('masterVolume', 0.45);
    expect(store.recordAscentTime(64.25)).toBe(true);
    expect(store.recordAscentTime(72.0)).toBe(false);
    expect(store.recordAscentTime(51.12)).toBe(true);
    expect(store.markZoneEchoCollected('workbench', 'echo_watch')).toBe(true);
    expect(store.markZoneEchoCollected('workbench', 'echo_watch')).toBe(false);

    const reloaded = new SettingsStore(storage);
    expect(reloaded.get('cameraMode')).toBe('world-horizon');
    expect(reloaded.get('graphicsProfile')).toBe('smooth');
    expect(reloaded.get('touchLayout')).toBe('left-handed');
    expect(reloaded.get('masterVolume')).toBeCloseTo(0.45, 5);
    expect(reloaded.get('bestTimeSec')).toBe(51.12);
    expect(reloaded.getZoneEchoes('workbench')).toEqual(['echo_watch']);
  });

  it('recovers gracefully from corrupt storage payloads', () => {
    const storage = createMemoryStorage({ spindle_demo_settings_v1: '{invalid-json' });
    const store = new SettingsStore(storage);
    expect(store.get('cameraMode')).toBe('surface-aligned');
    expect(store.get('masterVolume')).toBe(0.78);
  });
});
