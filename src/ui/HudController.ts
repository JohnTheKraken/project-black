import type { GameSettings } from '../config/settings';
import {
  SKILLS,
  type FloatingNumberEvent,
  type HudStateSnapshot,
  type SkillId,
} from '../game/entities';

export interface HudCallbacks {
  onSpawnSkeleton: () => void;
  onResetPlayer: () => void;
  onClearEnemies: () => void;
  onOpenSettings: () => void;
  onToggleMute: () => void;
  onToggleHints: () => void;
  onTriggerSkill: (skillId: SkillId) => void;
  onUseFlask: (kind: 'hp' | 'energy') => void;
  projectWorldToScreen: (x: number, y: number, z: number) => { x: number; y: number; visible: boolean };
}

const SKILL_ICONS: Record<SkillId, string> = {
  slash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 5L5 19"/><path d="M14 4l6 1-1 6"/><path d="M7 13l4 4"/></svg>`,
  rail: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12h14"/><path d="M14 7l7 5-7 5"/><path d="M5 8l3 4-3 4"/></svg>`,
  nova: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="9" stroke-dasharray="4 3"/><path d="M12 1v3M12 20v3M1 12h3M20 12h3"/></svg>`,
  lunge: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 17l7-7 3 3 6-6"/><path d="M15 7h5v5"/></svg>`,
  dash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 12h11"/><path d="M11 6l6 6-6 6"/><path d="M4 7h4M4 17h4"/></svg>`,
};

export class HudController {
  private readonly hudRoot: HTMLElement;
  private readonly worldOverlay: HTMLElement;
  private readonly callbacks: HudCallbacks;
  private settings: GameSettings;
  private enemyBarEls = new Map<number, HTMLElement>();

  // Cached DOM references
  private hpFillEl!: HTMLElement;
  private hpTextEl!: HTMLElement;
  private energyFillEl!: HTMLElement;
  private energyTextEl!: HTMLElement;
  private activeCountEl!: HTMLElement;
  private defeatedCountEl!: HTMLElement;
  private dpsValueEl!: HTMLElement;
  private fpsPillEl!: HTMLElement;
  private targetPlateEl!: HTMLElement;
  private targetNameEl!: HTMLElement;
  private targetStatusEl!: HTMLElement;
  private targetFillEl!: HTMLElement;
  private targetHpTextEl!: HTMLElement;
  private controlsStripEl!: HTMLElement;
  private controlsModeEl!: HTMLElement;
  private muteBtnEl!: HTMLButtonElement;
  private defeatBannerEl!: HTMLElement;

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
    const skillOrder: SkillId[] = ['slash', 'rail', 'nova', 'lunge', 'dash'];

    this.hudRoot.innerHTML = `
      <!-- Top-Left Testing Room Control Deck -->
      <aside class="hud-deck" aria-label="Testing Room Controls">
        <div class="deck-header">
          <span class="deck-tag">PROJECT BLACK</span>
          <span class="deck-room">SIM ROOM // 01</span>
        </div>

        <button type="button" class="btn-spawn" id="btn-spawn-skeleton">
          <span class="btn-spawn-icon" aria-hidden="true">+</span>
          <span class="btn-spawn-label">SPAWN SKELETON</span>
          <kbd class="btn-hotkey">T</kbd>
        </button>

        <div class="deck-sub-actions">
          <button type="button" class="btn-deck-mini" id="btn-reset-player" title="Return to Player Spawn Pad with full vitals">
            RESET SPAWN <kbd>R</kbd>
          </button>
          <button type="button" class="btn-deck-mini btn-danger-ghost" id="btn-clear-room" title="Remove all spawned hostiles">
            CLEAR ROOM
          </button>
        </div>

        <div class="deck-telemetry">
          <div class="tele-cell">
            <span class="tele-label">HOSTILES</span>
            <span class="tele-val" id="tele-active">0</span>
          </div>
          <div class="tele-cell">
            <span class="tele-label">DEFEATED</span>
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

      <!-- Top-Center Diablo 3 / PoE Target Nameplate -->
      <section class="target-plate is-hidden" id="target-plate" aria-live="polite">
        <div class="target-header">
          <span class="target-name" id="target-name">CHROME SKELETON</span>
          <span class="target-status" id="target-status">HOSTILE</span>
        </div>
        <div class="target-bar-track">
          <div class="target-bar-fill" id="target-fill"></div>
          <span class="target-hp-text" id="target-hp-text">120 / 120</span>
        </div>
      </section>

      <!-- Top-Right Quick Utility Actions -->
      <div class="hud-top-right">
        <button type="button" class="btn-utility" id="btn-quick-mute" title="Mute / Unmute Audio" aria-label="Toggle Mute">
          <span class="mute-icon">VOL</span>
        </button>
        <button type="button" class="btn-utility" id="btn-toggle-hints" title="Toggle Controls Legend">
          CONTROLS
        </button>
        <button type="button" class="btn-utility btn-settings-trigger" id="btn-open-settings" title="Open Settings (ESC)">
          SETTINGS <kbd>ESC</kbd>
        </button>
      </div>

      <!-- Bottom-Left Collapsible Controls Strip -->
      <aside class="controls-strip" id="controls-strip" aria-label="Controls Quick Reference">
        <div class="controls-strip-head">
          <span>COMBAT INPUTS</span>
          <span class="controls-mode-badge" id="controls-mode-badge">HYBRID</span>
        </div>
        <div class="controls-list">
          <span><kbd>LMB</kbd> Move / Slash</span>
          <span><kbd>WASD</kbd> Strafe</span>
          <span><kbd>RMB</kbd> Arc Rail</span>
          <span><kbd>Q</kbd> Pulse Nova</span>
          <span><kbd>E</kbd> Phase Strike</span>
          <span><kbd>SPACE</kbd> Dash</span>
          <span><kbd>1/2</kbd> Stims</span>
        </div>
      </aside>

      <!-- Bottom-Center ARPG Action Bar (PoE / Diablo 3 Core) -->
      <section class="action-bar-dock" aria-label="Combat Action Bar">
        <!-- Left Bio-Integrity Orb -->
        <div class="vital-orb vital-hp" title="Bio-Integrity (Health)">
          <div class="vital-orb-inner">
            <div class="vital-fill vital-fill-hp" id="hp-fill" style="height: 100%"></div>
            <div class="vital-readout">
              <span class="vital-label">BIO</span>
              <span class="vital-value" id="hp-text">100</span>
            </div>
          </div>
        </div>

        <!-- Center Flasks + Skills Rack -->
        <div class="skill-rack">
          <!-- PoE/D3 Flasks -->
          <div class="flask-group">
            <button type="button" class="flask-slot flask-hp" id="flask-hp" title="Nano-Stim [1]: Restores 45 Bio-Integrity. Refills on kills.">
              <span class="slot-key">1</span>
              <span class="flask-label">STIM</span>
              <span class="flask-pips" id="flask-hp-pips"></span>
              <span class="slot-cd-overlay" id="flask-hp-cd"></span>
            </button>
            <button type="button" class="flask-slot flask-energy" id="flask-energy" title="Synapse Cell [2]: Restores 50 Neural RAM. Refills on kills.">
              <span class="slot-key">2</span>
              <span class="flask-label">CELL</span>
              <span class="flask-pips" id="flask-energy-pips"></span>
              <span class="slot-cd-overlay" id="flask-energy-cd"></span>
            </button>
          </div>

          <div class="rack-divider" aria-hidden="true"></div>

          <!-- Active Skills -->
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
                    ${id === 'dash' ? `<span class="dash-charges" id="dash-charges">2</span>` : ''}
                    <span class="slot-cd-overlay" id="cd-${id}"></span>
                    <span class="slot-cd-text" id="cd-text-${id}"></span>
                  </button>
                `;
              })
              .join('')}
          </div>
        </div>

        <!-- Right Neural RAM Orb -->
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
          REBOOT AT SPAWN PAD <kbd class="btn-hotkey">R</kbd>
        </button>
      </div>
    `;

    // Cache DOM refs
    this.hpFillEl = this.hudRoot.querySelector('#hp-fill')!;
    this.hpTextEl = this.hudRoot.querySelector('#hp-text')!;
    this.energyFillEl = this.hudRoot.querySelector('#energy-fill')!;
    this.energyTextEl = this.hudRoot.querySelector('#energy-text')!;
    this.activeCountEl = this.hudRoot.querySelector('#tele-active')!;
    this.defeatedCountEl = this.hudRoot.querySelector('#tele-defeated')!;
    this.dpsValueEl = this.hudRoot.querySelector('#tele-dps')!;
    this.fpsPillEl = this.hudRoot.querySelector('#tele-fps-wrap')!;
    this.targetPlateEl = this.hudRoot.querySelector('#target-plate')!;
    this.targetNameEl = this.hudRoot.querySelector('#target-name')!;
    this.targetStatusEl = this.hudRoot.querySelector('#target-status')!;
    this.targetFillEl = this.hudRoot.querySelector('#target-fill')!;
    this.targetHpTextEl = this.hudRoot.querySelector('#target-hp-text')!;
    this.controlsStripEl = this.hudRoot.querySelector('#controls-strip')!;
    this.controlsModeEl = this.hudRoot.querySelector('#controls-mode-badge')!;
    this.muteBtnEl = this.hudRoot.querySelector('#btn-quick-mute')!;
    this.defeatBannerEl = this.hudRoot.querySelector('#defeat-banner')!;

    // Bind button clicks
    this.hudRoot.querySelector('#btn-spawn-skeleton')?.addEventListener('click', () => {
      this.callbacks.onSpawnSkeleton();
    });
    this.hudRoot.querySelector('#btn-reset-player')?.addEventListener('click', () => {
      this.callbacks.onResetPlayer();
    });
    this.hudRoot.querySelector('#btn-respawn-banner')?.addEventListener('click', () => {
      this.callbacks.onResetPlayer();
    });
    this.hudRoot.querySelector('#btn-clear-room')?.addEventListener('click', () => {
      this.callbacks.onClearEnemies();
    });
    this.hudRoot.querySelector('#btn-open-settings')?.addEventListener('click', () => {
      this.callbacks.onOpenSettings();
    });
    this.muteBtnEl.addEventListener('click', () => {
      this.callbacks.onToggleMute();
    });
    this.hudRoot.querySelector('#btn-toggle-hints')?.addEventListener('click', () => {
      this.callbacks.onToggleHints();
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
    if (muteIcon) muteIcon.textContent = next.muted ? 'MUTED' : `VOL ${Math.round(next.masterVolume * 100)}%`;
  }

  public update(snapshot: HudStateSnapshot): void {
    // Vitals
    const hpPct = Math.max(0, Math.min(100, (snapshot.hp / snapshot.maxHp) * 100));
    const energyPct = Math.max(0, Math.min(100, (snapshot.energy / snapshot.maxEnergy) * 100));
    this.hpFillEl.style.height = `${hpPct}%`;
    this.hpTextEl.textContent = `${snapshot.hp}`;
    this.energyFillEl.style.height = `${energyPct}%`;
    this.energyTextEl.textContent = `${snapshot.energy}`;

    // Telemetry
    this.activeCountEl.textContent = `${snapshot.telemetry.activeEnemies}`;
    this.defeatedCountEl.textContent = `${snapshot.telemetry.defeatedCount}`;
    this.dpsValueEl.textContent = `${snapshot.telemetry.dps}`;
    const fpsVal = this.hudRoot.querySelector('#tele-fps');
    if (fpsVal) fpsVal.textContent = `${snapshot.fps}`;

    // Defeat banner
    this.defeatBannerEl.classList.toggle('is-hidden', snapshot.alive);

    // Target nameplate
    if (snapshot.targetEnemy) {
      const t = snapshot.targetEnemy;
      this.targetPlateEl.classList.remove('is-hidden');
      this.targetNameEl.textContent = `${t.name} // LVL ${t.level}`;
      this.targetStatusEl.textContent =
        t.state === 'windup' ? 'TELEGRAPHING' : t.state === 'spawning' ? 'MATERIALIZING' : 'HOSTILE';
      this.targetStatusEl.classList.toggle('is-warning', t.state === 'windup');
      this.targetFillEl.style.width = `${Math.max(0, (t.hp / t.maxHp) * 100)}%`;
      this.targetHpTextEl.textContent = `${t.hp} / ${t.maxHp}`;
    } else {
      this.targetPlateEl.classList.add('is-hidden');
    }

    // Skill cooldown overlays & RAM affordability
    const updateSkill = (id: 'slash' | 'rail' | 'nova' | 'lunge', rem: number): void => {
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

    updateSkill('slash', snapshot.cooldowns.slash);
    updateSkill('rail', snapshot.cooldowns.rail);
    updateSkill('nova', snapshot.cooldowns.nova);
    updateSkill('lunge', snapshot.cooldowns.lunge);

    // Dash charges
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

    // World-space enemy overhead health bars
    this.syncEnemyOverheadBars(snapshot);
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
