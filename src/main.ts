import { loadSettings, saveSettings, type GameSettings } from './config/settings';
import { GameEngine } from './game/GameEngine';
import { GearModal } from './ui/GearModal';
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

const settingsMount = document.createElement('div');
const gearMount = document.createElement('div');
modalRoot.appendChild(settingsMount);
modalRoot.appendChild(gearMount);

let currentSettings: GameSettings = loadSettings();
let engine!: GameEngine;
let hud!: HudController;
let settingsModal!: SettingsModal;
let gearModal!: GearModal;

const applyAndPersistSettings = (next: GameSettings): void => {
  currentSettings = { ...next };
  saveSettings(currentSettings);
  engine.applySettings(currentSettings);
  hud.applySettings(currentSettings);
  settingsModal.syncSettings(currentSettings);
};

const syncPauseState = (): void => {
  engine.setPaused(settingsModal.getIsOpen() || gearModal.getIsOpen());
};

const openGearScreen = (): void => {
  if (settingsModal.getIsOpen()) settingsModal.close();
  engine.sound.playUiClick();
  engine.clearUnreadLoot();
  gearModal.open(engine.getInventorySnapshot());
  syncPauseState();
};

const openSettingsScreen = (): void => {
  if (gearModal.getIsOpen()) gearModal.close();
  engine.sound.playUiClick();
  settingsModal.open();
  syncPauseState();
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
  onInventoryChange: (inv) => {
    gearModal?.syncInventory(inv);
  },
});

settingsModal = new SettingsModal(settingsMount, currentSettings, {
  onChange: (next) => {
    applyAndPersistSettings(next);
  },
  onClose: () => {
    syncPauseState();
  },
  onPlayClick: () => {
    engine.sound.playUiClick();
  },
  onTestSfx: () => {
    engine.sound.playLaserShot();
  },
});

gearModal = new GearModal(gearMount, engine.getInventorySnapshot(), {
  onEquipFromBackpack: (itemId) => {
    engine.equipFromBackpack(itemId);
  },
  onUnequipSlot: (slot) => {
    engine.unequipSlot(slot);
  },
  onSalvageFromBackpack: (itemId) => {
    engine.salvageFromBackpack(itemId);
  },
  onEquipBest: () => {
    engine.equipBestGear();
  },
  onSalvageCommons: () => {
    engine.salvageCommons();
  },
  onClose: () => {
    syncPauseState();
  },
  onPlayClick: () => {
    engine.sound.playUiClick();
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
    openSettingsScreen();
  },
  onOpenGear: () => {
    if (gearModal.getIsOpen()) {
      engine.sound.playUiClick();
      gearModal.close();
    } else {
      openGearScreen();
    }
  },
  onPickupLoot: (pickupId) => {
    engine.pickupLootById(pickupId);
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

// ESC closes open modal or opens Settings; I / C toggles Character & Gear; TAB toggles Minimap
window.addEventListener('keydown', (e) => {
  const target = e.target as HTMLElement | null;
  if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) {
    return;
  }

  const key = e.key.toLowerCase();
  if (e.key === 'Escape') {
    e.preventDefault();
    engine.sound.playUiClick();
    if (gearModal.getIsOpen()) {
      gearModal.close();
    } else if (settingsModal.getIsOpen()) {
      settingsModal.close();
    } else {
      openSettingsScreen();
    }
  } else if (key === 'i' || key === 'c') {
    e.preventDefault();
    if (gearModal.getIsOpen()) {
      engine.sound.playUiClick();
      gearModal.close();
    } else {
      openGearScreen();
    }
  } else if (e.key === 'Tab' && !settingsModal.getIsOpen() && !gearModal.getIsOpen()) {
    e.preventDefault();
    engine.sound.playUiClick();
    hud.toggleMinimap();
  }
});
