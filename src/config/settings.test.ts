import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  sanitizeSettings,
  saveSettings,
  SETTINGS_STORAGE_KEY,
} from './settings';

describe('settings configuration', () => {
  it('clamps out-of-range numeric values and rejects invalid enum values', () => {
    const result = sanitizeSettings({
      masterVolume: 2.5,
      musicVolume: -0.4,
      cameraZoom: 99,
      uiScale: 0.1,
      quality: 'ultra' as unknown as 'high',
      movementMode: 'gamepad' as unknown as 'hybrid',
      enemyHealthBars: 'never' as unknown as 'off',
    });

    expect(result.masterVolume).toBe(1);
    expect(result.musicVolume).toBe(0);
    expect(result.cameraZoom).toBe(1.4);
    expect(result.uiScale).toBe(0.85);
    expect(result.quality).toBe(DEFAULT_SETTINGS.quality);
    expect(result.movementMode).toBe(DEFAULT_SETTINGS.movementMode);
    expect(result.enemyHealthBars).toBe(DEFAULT_SETTINGS.enemyHealthBars);
  });

  it('persists and loads settings cleanly through storage', () => {
    const map = new Map<string, string>();
    const fakeStorage = {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => {
        map.set(key, value);
      },
    };

    const custom = {
      ...DEFAULT_SETTINGS,
      masterVolume: 0.42,
      muted: true,
      movementMode: 'click' as const,
      highContrastTelegraphs: true,
    };

    saveSettings(custom, fakeStorage);
    expect(map.has(SETTINGS_STORAGE_KEY)).toBe(true);

    const loaded = loadSettings(fakeStorage);
    expect(loaded.masterVolume).toBeCloseTo(0.42);
    expect(loaded.muted).toBe(true);
    expect(loaded.movementMode).toBe('click');
    expect(loaded.highContrastTelegraphs).toBe(true);
  });
});
