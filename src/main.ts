import { loadSettings, saveSettings, type GameSettings } from './config/settings';
import { GameEngine } from './game/GameEngine';
import { HudController } from './ui/HudController';
import { SettingsModal } from './ui/SettingsModal';
import './style.css';

const viewport = document.getElementById('viewport');
const worldOverlay = document.getElementById('world-overlay');
const hudRoot = document.getElementById('hud-root');
const modalRoot = document.getElementById('modal-root');

if (!viewport || !worldOverlay || !hudRoot || !modalRoot) {
  throw new Error('Missing required application mount containers');
}

let currentSettings: GameSettings = loadSettings();
let engine!: GameEngine;
let hud!: HudController;
let settingsModal!: SettingsModal;

const applyAndPersistSettings = (next: GameSettings): void => {
  currentSettings = { ...next };
  saveSettings(currentSettings);
  engine.applySettings(currentSettings);
  hud.applySettings(currentSettings);
  settingsModal.syncSettings(currentSettings);
};

engine = new GameEngine(viewport, currentSettings, {
  onHudUpdate: (snapshot) => {
    hud?.update(snapshot);
  },
  onFloatingNumber: (event) => {
    hud?.spawnFloatingNumber(event);
  },
  onSettingsChange: (next) => {
    applyAndPersistSettings(next);
  },
});

settingsModal = new SettingsModal(modalRoot, currentSettings, {
  onChange: (next) => {
    applyAndPersistSettings(next);
  },
  onClose: () => {
    engine.setPaused(false);
  },
  onPlayClick: () => {
    engine.sound.playUiClick();
  },
  onTestSfx: () => {
    engine.sound.playLaserShot();
  },
});

hud = new HudController(hudRoot, worldOverlay, currentSettings, {
  onSpawnPack: () => {
    engine.spawnForestPack();
  },
  onResetZone: () => {
    engine.resetZone();
  },
  onRespawnAtPod: () => {
    engine.resetPlayer();
  },
  onOpenSettings: () => {
    engine.sound.playUiClick();
    engine.setPaused(true);
    settingsModal.open();
  },
  onToggleMute: () => {
    engine.sound.playUiClick();
    applyAndPersistSettings({ ...currentSettings, muted: !currentSettings.muted });
  },
  onToggleHints: () => {
    engine.sound.playUiClick();
    applyAndPersistSettings({
      ...currentSettings,
      showControlsHint: !currentSettings.showControlsHint,
    });
  },
  onTriggerSkill: (skillId) => {
    engine.triggerSkill(skillId);
  },
  onUseFlask: (kind) => {
    engine.useFlask(kind);
  },
  getObstacles: () => engine.getObstacles(),
  projectWorldToScreen: (x, y, z) => engine.projectWorldToScreen(x, y, z),
});

// ESC toggles Settings modal & pause; TAB toggles Path of Exile minimap
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    e.preventDefault();
    engine.sound.playUiClick();
    if (settingsModal.getIsOpen()) {
      settingsModal.close();
    } else {
      engine.setPaused(true);
      settingsModal.open();
    }
  } else if (e.key === 'Tab' && !settingsModal.getIsOpen()) {
    e.preventDefault();
    engine.sound.playUiClick();
    hud.toggleMinimap();
  }
});
