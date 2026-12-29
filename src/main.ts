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
    engine.sound.playHit(true);
  },
});

hud = new HudController(hudRoot, worldOverlay, currentSettings, {
  onSpawnSkeleton: () => {
    engine.spawnSkeleton();
  },
  onResetPlayer: () => {
    engine.resetPlayer();
  },
  onClearEnemies: () => {
    engine.clearEnemies();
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
  projectWorldToScreen: (x, y, z) => engine.projectWorldToScreen(x, y, z),
});

// ESC toggles Settings modal & simulation pause cleanly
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
  }
});
