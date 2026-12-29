import type { GameSettings } from '../config/settings';
import {
  SKILLS,
  WORLD_HALF_SIZE,
  type FloatingNumberEvent,
  type HudStateSnapshot,
  type ObstacleCircle,
  type SkillId,
} from '../game/entities';
import { RARITY_COLORS } from '../game/items';

export interface HudCallbacks {
  onSpawnPack: () => void;
  onResetZone: () => void;
  onRespawnAtPod: () => void;
  onOpenSettings: () => void;
  onOpenGear: () => void;
  onPickupLoot: (pickupId: number) => void;
  onToggleMute: () => void;
  onToggleHints: () => void;
  onTriggerSkill: (skillId: SkillId) => void;
  onUseFlask: (kind: 'hp' | 'energy') => void;
  getObstacles: () => readonly ObstacleCircle[];
  projectWorldToScreen: (x: number, y: number, z: number) => { x: number; y: number; visible: boolean };
}

const SKILL_ICONS: Record<SkillId, string> = {
  blade: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 4L6 18"/><path d="M15 3l6 1-1 6"/><path d="M4 16l4 4"/><path d="M3 21l3-3"/></svg>`,
  pistol: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9h14l3 2-3 2H9l-2 5H4l2-5H3V9z"/><path d="M19 11h3"/></svg>`,
  cyclone: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/><circle cx="12" cy="12" r="3"/></svg>`,
  lunge: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 17l7-7 3 3 6-6"/><path d="M15 7h5v5"/></svg>`,
  dash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 12h11"/><path d="M11 6l6 6-6 6"/><path d="M4 7h4M4 17h4"/></svg>`,
};

export class HudController {
  private readonly hudRoot: HTMLElement;
  private readonly worldOverlay: HTMLElement;
  private readonly callbacks: HudCallbacks;
  private settings: GameSettings;
  private enemyBarEls = new Map<number, HTMLElement>();
  private lootTagEls = new Map<number, HTMLElement>();
  private minimapVisible = true;

  // Cached DOM refs
  private hpFillEl!: HTMLElement;
  private hpTextEl!: HTMLElement;
  private energyFillEl!: HTMLElement;
  private energyTextEl!: HTMLElement;
  private activeCountEl!: HTMLElement;
  private defeatedCountEl!: HTMLElement;
  private dpsValueEl!: HTMLElement;
  private fpsPillEl!: HTMLElement;
  private chargePipsEl!: HTMLElement;
  private chargeTextEl!: HTMLElement;
  private chargeStatusEl!: HTMLElement;
  private targetPlateEl!: HTMLElement;
  private targetNameEl!: HTMLElement;
  private targetModEl!: HTMLElement;
  private targetStatusEl!: HTMLElement;
  private targetFillEl!: HTMLElement;
  private targetHpTextEl!: HTMLElement;
  private controlsStripEl!: HTMLElement;
  private controlsModeEl!: HTMLElement;
  private muteBtnEl!: HTMLButtonElement;
  private gearBtnEl!: HTMLButtonElement;
  private gearBadgeEl!: HTMLElement;
  private defeatBannerEl!: HTMLElement;
  private minimapWrapEl!: HTMLElement;
  private minimapCtx!: CanvasRenderingContext2D | null;

  constructor(
    hudRoot: HTMLElement,
    worldOverlay: HTMLElement,
    initialSettings: GameSettings,
    callbacks: HudCallbacks,
  ) {
    this.hudRoot = hudRoot;
    this.worldOverlay = worldOverlay;
    this.settings = { ...initialSettings };
    this.callbacks = callbacks;

    this.mountMarkup();
    this.applySettings(this.settings);
  }

  private mountMarkup(): void {
    const skillOrder: SkillId[] = ['blade', 'pistol', 'cyclone', 'lunge', 'dash'];

    this.hudRoot.innerHTML = `
      <!-- Top-Left Area Telemetry & Weapon Charge Deck -->
      <aside class="hud-deck" aria-label="Zone Controls and Weapon Telemetry">
        <div class="deck-header">
          <span class="deck-tag">PROJECT BLACK</span>
          <span class="deck-room">AREA 01 // DROPZONE</span>
        </div>

        <div class="charge-panel" id="charge-panel">
          <div class="charge-head">
            <span class="charge-label">LASER PISTOL CHARGE</span>
            <span class="charge-readout" id="charge-text">10 / 10</span>
          </div>
          <div class="charge-pips" id="charge-pips"></div>
          <div class="charge-status" id="charge-status">READY // BLADE ON BACK</div>
        </div>

        <div class="deck-sub-actions">
          <button type="button" class="btn-deck-mini btn-accent-ghost" id="btn-spawn-pack" title="Spawn another Stalker pack ahead [T]">
            + SPAWN PACK <kbd>T</kbd>
          </button>
          <button type="button" class="btn-deck-mini" id="btn-reset-zone" title="Reset Area 1 and redeploy at Drop Pod [R]">
            RESET ZONE <kbd>R</kbd>
          </button>
        </div>

        <div class="deck-telemetry">
          <div class="tele-cell">
            <span class="tele-label">HOSTILES</span>
            <span class="tele-val" id="tele-active">0</span>
          </div>
          <div class="tele-cell">
            <span class="tele-label">SLAIN</span>
            <span class="tele-val" id="tele-defeated">0</span>
          </div>
          <div class="tele-cell">
            <span class="tele-label">5S DPS</span>
            <span class="tele-val tele-accent" id="tele-dps">0</span>
          </div>
          <div class="tele-cell is-hidden" id="tele-fps-wrap">
            <span class="tele-label">FPS</span>
            <span class="tele-val" id="tele-fps">60</span>
          </div>
        </div>
      </aside>

      <!-- Top-Center Path of Exile Target Nameplate -->
      <section class="target-plate is-hidden" id="target-plate" aria-live="polite">
        <div class="target-header">
          <span class="target-name" id="target-name">MYCELIAL STALKER</span>
          <span class="target-status" id="target-status">HOSTILE</span>
        </div>
        <div class="target-mod is-hidden" id="target-mod"></div>
        <div class="target-bar-track">
          <div class="target-bar-fill" id="target-fill"></div>
          <span class="target-hp-text" id="target-hp-text">95 / 95</span>
        </div>
      </section>

      <!-- Top-Right Utility Bar + Path of Exile Corner Minimap -->
      <div class="hud-top-right-col">
        <div class="hud-top-right">
          <button type="button" class="btn-utility btn-gear-trigger" id="btn-open-gear" title="Open Character & Gear Screen [I / C]">
            GEAR <kbd>I</kbd>
            <span class="gear-badge is-hidden" id="gear-btn-badge">0</span>
          </button>
          <button type="button" class="btn-utility" id="btn-quick-mute" title="Mute / Unmute Audio" aria-label="Toggle Mute">
            <span class="mute-icon">VOL</span>
          </button>
          <button type="button" class="btn-utility" id="btn-toggle-map" title="Toggle Tactical Minimap [TAB]">
            MAP <kbd>TAB</kbd>
          </button>
          <button type="button" class="btn-utility" id="btn-toggle-hints" title="Toggle Controls Legend">
            CONTROLS
          </button>
          <button type="button" class="btn-utility btn-settings-trigger" id="btn-open-settings" title="Open Settings (ESC)">
            SETTINGS <kbd>ESC</kbd>
          </button>
        </div>

        <aside class="minimap-panel" id="minimap-panel" aria-label="Tactical Forest Minimap">
          <div class="minimap-head">
            <span>VERDANT DROPZONE</span>
            <span class="minimap-coord">N ↑</span>
          </div>
          <canvas id="poe-minimap" width="164" height="164"></canvas>
        </aside>
      </div>

      <!-- Bottom-Left Collapsible Controls Strip -->
      <aside class="controls-strip" id="controls-strip" aria-label="Controls Quick Reference">
        <div class="controls-strip-head">
          <span>COMBAT INPUTS</span>
          <span class="controls-mode-badge" id="controls-mode-badge">HYBRID</span>
        </div>
        <div class="controls-list">
          <span><kbd>LMB</kbd> Move / Blade</span>
          <span><kbd>RMB</kbd> Laser Pistol</span>
          <span><kbd>WASD</kbd> Strafe</span>
          <span><kbd>Q</kbd> Cyclone</span>
          <span><kbd>E</kbd> Blink Cleave</span>
          <span><kbd>SPACE</kbd> Dash</span>
          <span><kbd>1/2</kbd> Flasks</span>
          <span><kbd>I</kbd> Gear Screen</span>
          <span><kbd>TAB</kbd> Minimap</span>
        </div>
      </aside>

      <!-- Bottom-Center Path of Exile Action Bar -->
      <section class="action-bar-dock" aria-label="Combat Action Bar">
        <div class="vital-orb vital-hp" title="Bio-Integrity (Life)">
          <div class="vital-orb-inner">
            <div class="vital-fill vital-fill-hp" id="hp-fill" style="height: 100%"></div>
            <div class="vital-readout">
              <span class="vital-label">LIFE</span>
              <span class="vital-value" id="hp-text">100</span>
            </div>
          </div>
        </div>

        <div class="skill-rack">
          <div class="flask-group">
            <button type="button" class="flask-slot flask-hp" id="flask-hp" title="Life Flask [1]: Restores 48 Life. Refills on kills.">
              <span class="slot-key">1</span>
              <span class="flask-label">LIFE</span>
              <span class="flask-pips" id="flask-hp-pips"></span>
              <span class="slot-cd-overlay" id="flask-hp-cd"></span>
            </button>
            <button type="button" class="flask-slot flask-energy" id="flask-energy" title="Neural Flask [2]: Restores 52 RAM. Refills on kills.">
              <span class="slot-key">2</span>
              <span class="flask-label">RAM</span>
              <span class="flask-pips" id="flask-energy-pips"></span>
              <span class="slot-cd-overlay" id="flask-energy-cd"></span>
            </button>
          </div>

          <div class="rack-divider" aria-hidden="true"></div>

          <div class="skill-group">
            ${skillOrder
              .map((id) => {
                const def = SKILLS[id];
                return `
                  <button
                    type="button"
                    class="skill-slot"
                    id="skill-${id}"
                    data-skill="${id}"
                    title="${def.name} [${def.keyLabel}] — ${def.description}${def.energyCost > 0 ? ` (Cost: ${def.energyCost} RAM)` : ''}"
                  >
                    <span class="slot-key">${def.keyLabel}</span>
                    <span class="skill-icon">${SKILL_ICONS[id]}</span>
                    ${def.energyCost > 0 ? `<span class="skill-cost">${def.energyCost}</span>` : ''}
                    ${id === 'pistol' ? `<span class="pistol-badge" id="pistol-slot-charge">10</span>` : ''}
                    ${id === 'dash' ? `<span class="dash-charges" id="dash-charges">2</span>` : ''}
                    <span class="slot-cd-overlay" id="cd-${id}"></span>
                    <span class="slot-cd-text" id="cd-text-${id}"></span>
                  </button>
                `;
              })
              .join('')}
          </div>
        </div>

        <div class="vital-orb vital-energy" title="Neural RAM (Energy)">
          <div class="vital-orb-inner">
            <div class="vital-fill vital-fill-energy" id="energy-fill" style="height: 100%"></div>
            <div class="vital-readout">
              <span class="vital-label">RAM</span>
              <span class="vital-value" id="energy-text">100</span>
            </div>
          </div>
        </div>
      </section>

      <!-- Defeated / Flatline Banner -->
      <div class="defeat-banner is-hidden" id="defeat-banner" role="alert">
        <span class="defeat-eyebrow">NEURAL LINK INTERRUPTED</span>
        <h2>FLATLINED</h2>
        <button type="button" class="btn-spawn" id="btn-respawn-banner">
          REDEPLOY AT DROP POD <kbd class="btn-hotkey">R</kbd>
        </button>
      </div>
    `;

    this.hpFillEl = this.hudRoot.querySelector('#hp-fill')!;
    this.hpTextEl = this.hudRoot.querySelector('#hp-text')!;
    this.energyFillEl = this.hudRoot.querySelector('#energy-fill')!;
    this.energyTextEl = this.hudRoot.querySelector('#energy-text')!;
    this.activeCountEl = this.hudRoot.querySelector('#tele-active')!;
    this.defeatedCountEl = this.hudRoot.querySelector('#tele-defeated')!;
    this.dpsValueEl = this.hudRoot.querySelector('#tele-dps')!;
    this.fpsPillEl = this.hudRoot.querySelector('#tele-fps-wrap')!;
    this.chargePipsEl = this.hudRoot.querySelector('#charge-pips')!;
    this.chargeTextEl = this.hudRoot.querySelector('#charge-text')!;
    this.chargeStatusEl = this.hudRoot.querySelector('#charge-status')!;
    this.targetPlateEl = this.hudRoot.querySelector('#target-plate')!;
    this.targetNameEl = this.hudRoot.querySelector('#target-name')!;
    this.targetModEl = this.hudRoot.querySelector('#target-mod')!;
    this.targetStatusEl = this.hudRoot.querySelector('#target-status')!;
    this.targetFillEl = this.hudRoot.querySelector('#target-fill')!;
    this.targetHpTextEl = this.hudRoot.querySelector('#target-hp-text')!;
    this.controlsStripEl = this.hudRoot.querySelector('#controls-strip')!;
    this.controlsModeEl = this.hudRoot.querySelector('#controls-mode-badge')!;
    this.muteBtnEl = this.hudRoot.querySelector('#btn-quick-mute')!;
    this.gearBtnEl = this.hudRoot.querySelector('#btn-open-gear')!;
    this.gearBadgeEl = this.hudRoot.querySelector('#gear-btn-badge')!;
    this.defeatBannerEl = this.hudRoot.querySelector('#defeat-banner')!;
    this.minimapWrapEl = this.hudRoot.querySelector('#minimap-panel')!;
    const canvas = this.hudRoot.querySelector<HTMLCanvasElement>('#poe-minimap');
    this.minimapCtx = canvas?.getContext('2d') ?? null;

    this.hudRoot.querySelector('#btn-spawn-pack')?.addEventListener('click', () => {
      this.callbacks.onSpawnPack();
    });
    this.hudRoot.querySelector('#btn-reset-zone')?.addEventListener('click', () => {
      this.callbacks.onResetZone();
    });
    this.hudRoot.querySelector('#btn-respawn-banner')?.addEventListener('click', () => {
      this.callbacks.onRespawnAtPod();
    });
    this.hudRoot.querySelector('#btn-open-settings')?.addEventListener('click', () => {
      this.callbacks.onOpenSettings();
    });
    this.gearBtnEl.addEventListener('click', () => {
      this.callbacks.onOpenGear();
    });
    this.muteBtnEl.addEventListener('click', () => {
      this.callbacks.onToggleMute();
    });
    this.hudRoot.querySelector('#btn-toggle-hints')?.addEventListener('click', () => {
      this.callbacks.onToggleHints();
    });
    this.hudRoot.querySelector('#btn-toggle-map')?.addEventListener('click', () => {
      this.toggleMinimap();
    });
    this.hudRoot.querySelector('#flask-hp')?.addEventListener('click', () => {
      this.callbacks.onUseFlask('hp');
    });
    this.hudRoot.querySelector('#flask-energy')?.addEventListener('click', () => {
      this.callbacks.onUseFlask('energy');
    });
    this.hudRoot.querySelectorAll<HTMLButtonElement>('.skill-slot').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.skill as SkillId | undefined;
        if (id) this.callbacks.onTriggerSkill(id);
      });
    });
  }

  public toggleMinimap(): void {
    this.minimapVisible = !this.minimapVisible;
    this.minimapWrapEl.classList.toggle('is-hidden', !this.minimapVisible);
  }

  public applySettings(next: GameSettings): void {
    this.settings = { ...next };
    document.documentElement.style.setProperty('--ui-scale', String(next.uiScale));

    const scanlinesEl = document.getElementById('scanlines-layer');
    if (scanlinesEl) {
      scanlinesEl.classList.toggle('is-disabled', !next.scanlines || next.reducedMotion);
    }

    this.fpsPillEl.classList.toggle('is-hidden', !next.showFps);
    this.controlsStripEl.classList.toggle('is-hidden', !next.showControlsHint);
    this.controlsModeEl.textContent =
      next.movementMode === 'hybrid'
        ? 'HYBRID'
        : next.movementMode === 'click'
          ? 'CLICK-TO-MOVE'
          : 'WASD';

    this.muteBtnEl.classList.toggle('is-muted', next.muted);
    const muteIcon = this.muteBtnEl.querySelector('.mute-icon');
    if (muteIcon) {
      muteIcon.textContent = next.muted ? 'MUTED' : `VOL ${Math.round(next.masterVolume * 100)}%`;
    }
  }

  public update(snapshot: HudStateSnapshot): void {
    const hpPct = Math.max(0, Math.min(100, (snapshot.hp / snapshot.maxHp) * 100));
    const energyPct = Math.max(0, Math.min(100, (snapshot.energy / snapshot.maxEnergy) * 100));
    this.hpFillEl.style.height = `${hpPct}%`;
    this.hpTextEl.textContent = `${snapshot.hp}`;
    this.energyFillEl.style.height = `${energyPct}%`;
    this.energyTextEl.textContent = `${snapshot.energy}`;

    // Laser Pistol Charge Bar
    this.chargeTextEl.textContent = `${snapshot.pistolCharge} / ${snapshot.pistolMaxCharge}`;
    const isDepleted = snapshot.pistolCharge === 0;
    const isLow = snapshot.pistolCharge > 0 && snapshot.pistolCharge <= 3;

    let pipHtml = '';
    for (let i = 0; i < snapshot.pistolMaxCharge; i++) {
      const filled = i < snapshot.pistolCharge;
      const cls = filled ? (isLow ? 'c-pip is-low' : 'c-pip is-full') : 'c-pip';
      pipHtml += `<span class="${cls}"></span>`;
    }
    this.chargePipsEl.innerHTML = pipHtml;

    if (snapshot.nearDropPod && snapshot.pistolCharge < snapshot.pistolMaxCharge) {
      this.chargeStatusEl.textContent = 'DROP POD DOCK // RECHARGING CELLS';
      this.chargeStatusEl.className = 'charge-status is-recharging';
    } else if (isDepleted) {
      this.chargeStatusEl.textContent = 'DEPLETED // CLEAVE WITH BLADE TO RECHARGE';
      this.chargeStatusEl.className = 'charge-status is-empty';
    } else if (snapshot.activeWeapon === 'blade') {
      this.chargeStatusEl.textContent = 'THERMAL BLADE DRAWN // RMB FOR PISTOL';
      this.chargeStatusEl.className = 'charge-status is-blade';
    } else {
      this.chargeStatusEl.textContent = 'LASER PISTOL ACTIVE // LMB FOR LARGE BLADE';
      this.chargeStatusEl.className = 'charge-status';
    }

    // Active weapon highlights on action bar
    this.hudRoot
      .querySelector('#skill-blade')
      ?.classList.toggle('is-active-weapon', snapshot.activeWeapon === 'blade');
    const pistolSlot = this.hudRoot.querySelector('#skill-pistol');
    pistolSlot?.classList.toggle('is-active-weapon', snapshot.activeWeapon === 'pistol');
    pistolSlot?.classList.toggle('is-depleted', isDepleted);
    const pistolBadge = this.hudRoot.querySelector('#pistol-slot-charge');
    if (pistolBadge) {
      pistolBadge.textContent = `${snapshot.pistolCharge}`;
      pistolBadge.classList.toggle('is-empty', isDepleted);
    }

    // Telemetry
    this.activeCountEl.textContent = `${snapshot.telemetry.activeEnemies}`;
    this.defeatedCountEl.textContent = `${snapshot.telemetry.defeatedCount}`;
    this.dpsValueEl.textContent = `${snapshot.telemetry.dps}`;
    const fpsVal = this.hudRoot.querySelector('#tele-fps');
    if (fpsVal) fpsVal.textContent = `${snapshot.fps}`;

    // Gear button bag count / unread loot indicator
    const hasUnread = snapshot.unreadLootCount > 0;
    this.gearBtnEl.classList.toggle('has-unread', hasUnread);
    if (hasUnread) {
      this.gearBadgeEl.textContent = `+${snapshot.unreadLootCount}`;
      this.gearBadgeEl.classList.remove('is-hidden');
    } else if (snapshot.bagCount > 0) {
      this.gearBadgeEl.textContent = `${snapshot.bagCount}`;
      this.gearBadgeEl.classList.remove('is-hidden');
    } else {
      this.gearBadgeEl.classList.add('is-hidden');
    }

    this.defeatBannerEl.classList.toggle('is-hidden', snapshot.alive);

    // Target Nameplate (Path of Exile normal vs. Rare gold frame!)
    if (snapshot.targetEnemy) {
      const t = snapshot.targetEnemy;
      this.targetPlateEl.classList.remove('is-hidden');
      this.targetPlateEl.classList.toggle('is-rare', t.rarity === 'rare');
      this.targetNameEl.textContent = `${t.name} // LVL ${t.level}`;
      if (t.modifier) {
        this.targetModEl.textContent = t.modifier;
        this.targetModEl.classList.remove('is-hidden');
      } else {
        this.targetModEl.classList.add('is-hidden');
      }
      this.targetStatusEl.textContent =
        t.state === 'windup' ? 'TELEGRAPHING' : t.rarity === 'rare' ? 'RARE ALPHA' : 'HOSTILE';
      this.targetStatusEl.classList.toggle('is-warning', t.state === 'windup' || t.rarity === 'rare');
      this.targetFillEl.style.width = `${Math.max(0, (t.hp / t.maxHp) * 100)}%`;
      this.targetHpTextEl.textContent = `${t.hp} / ${t.maxHp}`;
    } else {
      this.targetPlateEl.classList.add('is-hidden');
    }

    // Cooldowns
    const updateSkill = (id: 'blade' | 'pistol' | 'cyclone' | 'lunge', rem: number): void => {
      const def = SKILLS[id];
      const slot = this.hudRoot.querySelector<HTMLElement>(`#skill-${id}`);
      const overlay = this.hudRoot.querySelector<HTMLElement>(`#cd-${id}`);
      const text = this.hudRoot.querySelector<HTMLElement>(`#cd-text-${id}`);
      if (overlay) {
        overlay.style.height = rem > 0 ? `${Math.min(100, (rem / def.cooldown) * 100)}%` : '0%';
      }
      if (text) {
        text.textContent = rem > 0.15 ? rem.toFixed(1) : '';
      }
      if (slot) {
        slot.classList.toggle('is-low-energy', snapshot.energy < def.energyCost);
      }
    };

    updateSkill('blade', snapshot.cooldowns.blade);
    updateSkill('pistol', snapshot.cooldowns.pistol);
    updateSkill('cyclone', snapshot.cooldowns.cyclone);
    updateSkill('lunge', snapshot.cooldowns.lunge);

    const dashChargesEl = this.hudRoot.querySelector('#dash-charges');
    if (dashChargesEl) dashChargesEl.textContent = `${snapshot.cooldowns.dashCharges}`;
    const dashOverlay = this.hudRoot.querySelector<HTMLElement>('#cd-dash');
    if (dashOverlay) {
      const ratio =
        snapshot.cooldowns.dashCharges === 0
          ? (snapshot.cooldowns.dashRecharge / SKILLS.dash.cooldown) * 100
          : 0;
      dashOverlay.style.height = `${Math.min(100, ratio)}%`;
    }

    // Flasks
    this.renderFlaskPips('#flask-hp-pips', snapshot.flasks.hpCharges, snapshot.flasks.hpMaxCharges);
    this.renderFlaskPips('#flask-energy-pips', snapshot.flasks.energyCharges, snapshot.flasks.energyMaxCharges);
    const hpFlaskCd = this.hudRoot.querySelector<HTMLElement>('#flask-hp-cd');
    if (hpFlaskCd) hpFlaskCd.style.height = `${Math.min(100, snapshot.flasks.hpCooldown * 100)}%`;
    const enFlaskCd = this.hudRoot.querySelector<HTMLElement>('#flask-energy-cd');
    if (enFlaskCd) enFlaskCd.style.height = `${Math.min(100, snapshot.flasks.energyCooldown * 100)}%`;

    this.syncEnemyOverheadBars(snapshot);
    this.syncLootPickupTags(snapshot);
    if (this.minimapVisible) {
      this.drawMinimap(snapshot);
    }
  }

  private drawMinimap(snapshot: HudStateSnapshot): void {
    const ctx = this.minimapCtx;
    if (!ctx) return;
    const size = 164;
    const pad = 10;
    const span = WORLD_HALF_SIZE * 2;
    const mapX = (wx: number) => pad + ((wx + WORLD_HALF_SIZE) / span) * (size - pad * 2);
    const mapY = (wz: number) => pad + ((wz + WORLD_HALF_SIZE) / span) * (size - pad * 2);

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(7, 13, 17, 0.92)';
    ctx.fillRect(0, 0, size, size);

    // Subtle perimeter ring
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.16)';
    ctx.lineWidth = 1;
    ctx.strokeRect(pad, pad, size - pad * 2, size - pad * 2);

    // Obstacles (rocks, trees, beacons)
    for (const obs of this.callbacks.getObstacles()) {
      const mx = mapX(obs.x);
      const my = mapY(obs.z);
      if (obs.kind === 'pod') {
        ctx.fillStyle = '#ff981a';
        ctx.beginPath();
        ctx.arc(mx, my, 5.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (obs.kind === 'beacon') {
        ctx.fillStyle = 'rgba(0, 229, 255, 0.65)';
        ctx.fillRect(mx - 2, my - 2, 4, 4);
      } else if (obs.kind === 'rock') {
        ctx.fillStyle = 'rgba(130, 155, 165, 0.35)';
        ctx.beginPath();
        ctx.arc(mx, my, 3.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(26, 98, 76, 0.55)';
        ctx.beginPath();
        ctx.arc(mx, my, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Energy cell & rarity-colored gear drops on minimap
    for (const p of snapshot.pickups) {
      const mx = mapX(p.worldX);
      const my = mapY(p.worldZ);
      if (p.kind === 'gear' && p.rarity) {
        ctx.fillStyle = RARITY_COLORS[p.rarity];
        const sz = p.rarity === 'iconic' || p.rarity === 'rare' ? 4.5 : 3.2;
        ctx.fillRect(mx - sz * 0.5, my - sz * 0.5, sz, sz);
      } else {
        ctx.fillStyle = '#00f0ff';
        ctx.fillRect(mx - 1.5, my - 1.5, 3, 3);
      }
    }

    // Forest Stalker blips (Rare Alpha in gold diamond!)
    for (const e of snapshot.enemies) {
      const ex = mapX(e.worldX);
      const ey = mapY(e.worldZ);
      if (e.rarity === 'rare') {
        ctx.fillStyle = '#fcee0a';
        ctx.beginPath();
        ctx.moveTo(ex, ey - 4.5);
        ctx.lineTo(ex + 4.5, ey);
        ctx.lineTo(ex, ey + 4.5);
        ctx.lineTo(ex - 4.5, ey);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = '#ff2e4c';
        ctx.beginPath();
        ctx.arc(ex, ey, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Player directional triangle
    const px = mapX(snapshot.playerX);
    const py = mapY(snapshot.playerZ);
    ctx.save();
    ctx.translate(px, py);
    // In canvas +Y is south (+Z in world), so facing angle (atan2(dx, dz)) maps cleanly
    ctx.rotate(-snapshot.playerFacing + Math.PI);
    ctx.fillStyle = '#00f0ff';
    ctx.beginPath();
    ctx.moveTo(0, -5.5);
    ctx.lineTo(3.8, 4.2);
    ctx.lineTo(-3.8, 4.2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private renderFlaskPips(selector: string, current: number, max: number): void {
    const el = this.hudRoot.querySelector<HTMLElement>(selector);
    if (!el) return;
    let html = '';
    for (let i = 0; i < max; i++) {
      html += `<span class="pip ${i < current ? 'is-full' : ''}"></span>`;
    }
    el.innerHTML = html;
  }

  private syncEnemyOverheadBars(snapshot: HudStateSnapshot): void {
    const mode = this.settings.enemyHealthBars;
    const seenIds = new Set<number>();

    if (mode !== 'off') {
      for (const enemy of snapshot.enemies) {
        if (!enemy.visible) continue;
        if (mode === 'damaged' && enemy.hp >= enemy.maxHp) continue;

        seenIds.add(enemy.id);
        let el = this.enemyBarEls.get(enemy.id);
        if (!el) {
          el = document.createElement('div');
          el.className = 'enemy-overhead-bar';
          el.innerHTML = `<div class="enemy-overhead-fill"></div>`;
          this.worldOverlay.appendChild(el);
          this.enemyBarEls.set(enemy.id, el);
        }

        el.style.transform = `translate3d(${enemy.screenX}px, ${enemy.screenY}px, 0) translate(-50%, -100%)`;
        el.classList.toggle('is-hovered', enemy.hovered);
        el.classList.toggle('is-rare', enemy.rarity === 'rare');
        el.classList.toggle('is-windup', enemy.state === 'windup');
        const fill = el.firstElementChild as HTMLElement | null;
        if (fill) {
          fill.style.width = `${Math.max(0, (enemy.hp / enemy.maxHp) * 100)}%`;
        }
      }
    }

    for (const [id, el] of this.enemyBarEls.entries()) {
      if (!seenIds.has(id)) {
        el.remove();
        this.enemyBarEls.delete(id);
      }
    }
  }

  private syncLootPickupTags(snapshot: HudStateSnapshot): void {
    const seen = new Set<number>();
    for (const p of snapshot.pickups) {
      if (!p.visible) continue;
      seen.add(p.id);
      let el = this.lootTagEls.get(p.id);
      if (!el) {
        const btn = document.createElement('button');
        btn.type = 'button';
        const rarityCls = p.kind === 'gear' && p.rarity ? `loot-${p.rarity}` : 'loot-cell';
        btn.className = `loot-ground-tag ${rarityCls}`;
        if (p.kind === 'gear' && p.slotLabel) {
          const slotSpan = document.createElement('span');
          slotSpan.className = 'loot-tag-slot';
          slotSpan.textContent = p.slotLabel;
          btn.appendChild(slotSpan);
          const nameSpan = document.createElement('span');
          nameSpan.textContent = p.label;
          btn.appendChild(nameSpan);
        } else {
          btn.textContent = p.label;
        }
        btn.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
        });
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.callbacks.onPickupLoot(p.id);
        });
        el = btn;
        this.worldOverlay.appendChild(el);
        this.lootTagEls.set(p.id, el);
      }
      el.style.transform = `translate3d(${p.screenX}px, ${p.screenY}px, 0) translate(-50%, -100%)`;
    }

    for (const [id, el] of this.lootTagEls.entries()) {
      if (!seen.has(id)) {
        el.remove();
        this.lootTagEls.delete(id);
      }
    }
  }

  public spawnFloatingNumber(ev: FloatingNumberEvent): void {
    const pos = this.callbacks.projectWorldToScreen(ev.worldX, ev.worldY, ev.worldZ);
    if (!pos.visible) return;

    const el = document.createElement('div');
    el.className = `float-num float-${ev.kind}${this.settings.reducedMotion ? ' is-static' : ''}`;
    el.textContent = ev.text;
    el.style.left = `${pos.x}px`;
    el.style.top = `${pos.y}px`;
    this.worldOverlay.appendChild(el);

    window.setTimeout(() => {
      el.remove();
    }, 820);
  }
}
