export type QualityPreset = 'low' | 'medium' | 'high';
export type MovementMode = 'hybrid' | 'click' | 'wasd';
export type HealthBarMode = 'always' | 'damaged' | 'off';

export interface GameSettings {
  // Audio
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  uiVolume: number;
  muted: boolean;

  // Graphics & Visuals
  quality: QualityPreset;
  renderScale: number;
  shadows: boolean;
  cameraShake: number;
  hitFlash: boolean;
  scanlines: boolean;
  showFps: boolean;

  // Gameplay & Controls
  movementMode: MovementMode;
  cameraZoom: number;
  scrollZoom: boolean;
  damageNumbers: boolean;
  enemyHealthBars: HealthBarMode;
  autoTarget: boolean;

  // Accessibility & UI
  uiScale: number;
  highContrastTelegraphs: boolean;
  reducedMotion: boolean;
  showControlsHint: boolean;
}

export const SETTINGS_STORAGE_KEY = 'project-black:settings:v1';

export const DEFAULT_SETTINGS: GameSettings = {
  masterVolume: 0.75,
  musicVolume: 0.45,
  sfxVolume: 0.85,
  uiVolume: 0.7,
  muted: false,

  quality: 'high',
  renderScale: 1,
  shadows: true,
  cameraShake: 0.75,
  hitFlash: true,
  scanlines: true,
  showFps: false,

  movementMode: 'hybrid',
  cameraZoom: 1,
  scrollZoom: true,
  damageNumbers: true,
  enemyHealthBars: 'always',
  autoTarget: true,

  uiScale: 1,
  highContrastTelegraphs: false,
  reducedMotion: false,
  showControlsHint: true,
};

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function sanitizeSettings(raw: Partial<GameSettings> | null | undefined): GameSettings {
  const input = raw ?? {};
  const quality: QualityPreset =
    input.quality === 'low' || input.quality === 'medium' || input.quality === 'high'
      ? input.quality
      : DEFAULT_SETTINGS.quality;

  const movementMode: MovementMode =
    input.movementMode === 'hybrid' || input.movementMode === 'click' || input.movementMode === 'wasd'
      ? input.movementMode
      : DEFAULT_SETTINGS.movementMode;

  const enemyHealthBars: HealthBarMode =
    input.enemyHealthBars === 'always' ||
    input.enemyHealthBars === 'damaged' ||
    input.enemyHealthBars === 'off'
      ? input.enemyHealthBars
      : DEFAULT_SETTINGS.enemyHealthBars;

  return {
    masterVolume: clamp(input.masterVolume ?? DEFAULT_SETTINGS.masterVolume, 0, 1),
    musicVolume: clamp(input.musicVolume ?? DEFAULT_SETTINGS.musicVolume, 0, 1),
    sfxVolume: clamp(input.sfxVolume ?? DEFAULT_SETTINGS.sfxVolume, 0, 1),
    uiVolume: clamp(input.uiVolume ?? DEFAULT_SETTINGS.uiVolume, 0, 1),
    muted: Boolean(input.muted ?? DEFAULT_SETTINGS.muted),

    quality,
    renderScale: clamp(input.renderScale ?? DEFAULT_SETTINGS.renderScale, 0.75, 1.25),
    shadows: Boolean(input.shadows ?? DEFAULT_SETTINGS.shadows),
    cameraShake: clamp(input.cameraShake ?? DEFAULT_SETTINGS.cameraShake, 0, 1),
    hitFlash: Boolean(input.hitFlash ?? DEFAULT_SETTINGS.hitFlash),
    scanlines: Boolean(input.scanlines ?? DEFAULT_SETTINGS.scanlines),
    showFps: Boolean(input.showFps ?? DEFAULT_SETTINGS.showFps),

    movementMode,
    cameraZoom: clamp(input.cameraZoom ?? DEFAULT_SETTINGS.cameraZoom, 0.7, 1.4),
    scrollZoom: Boolean(input.scrollZoom ?? DEFAULT_SETTINGS.scrollZoom),
    damageNumbers: Boolean(input.damageNumbers ?? DEFAULT_SETTINGS.damageNumbers),
    enemyHealthBars,
    autoTarget: Boolean(input.autoTarget ?? DEFAULT_SETTINGS.autoTarget),

    uiScale: clamp(input.uiScale ?? DEFAULT_SETTINGS.uiScale, 0.85, 1.15),
    highContrastTelegraphs: Boolean(
      input.highContrastTelegraphs ?? DEFAULT_SETTINGS.highContrastTelegraphs,
    ),
    reducedMotion: Boolean(input.reducedMotion ?? DEFAULT_SETTINGS.reducedMotion),
    showControlsHint: Boolean(input.showControlsHint ?? DEFAULT_SETTINGS.showControlsHint),
  };
}

function getDefaultStorage(): Storage | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

export function loadSettings(storage?: Pick<Storage, 'getItem'>): GameSettings {
  const store = storage ?? getDefaultStorage();
  if (!store) return { ...DEFAULT_SETTINGS };
  try {
    const serialized = store.getItem(SETTINGS_STORAGE_KEY);
    if (!serialized) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(serialized) as Partial<GameSettings>;
    return sanitizeSettings(parsed);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(
  settings: GameSettings,
  storage?: Pick<Storage, 'setItem'>,
): void {
  const store = storage ?? getDefaultStorage();
  if (!store) return;
  try {
    store.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(sanitizeSettings(settings)));
  } catch {
    // Ignore quota/private-mode/sandboxed-iframe storage errors
  }
}
