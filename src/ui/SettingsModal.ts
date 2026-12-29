import {
  DEFAULT_SETTINGS,
  type GameSettings,
  type HealthBarMode,
  type MovementMode,
  type QualityPreset,
} from '../config/settings';

type SettingsTab = 'audio' | 'graphics' | 'gameplay' | 'accessibility';

export interface SettingsModalCallbacks {
  onChange: (next: GameSettings) => void;
  onClose: () => void;
  onPlayClick: () => void;
  onTestSfx: () => void;
}

export class SettingsModal {
  private readonly root: HTMLElement;
  private readonly callbacks: SettingsModalCallbacks;
  private settings: GameSettings;
  private activeTab: SettingsTab = 'audio';
  private isOpen = false;

  constructor(
    root: HTMLElement,
    initialSettings: GameSettings,
    callbacks: SettingsModalCallbacks,
  ) {
    this.root = root;
    this.settings = { ...initialSettings };
    this.callbacks = callbacks;
  }

  public open(): void {
    if (this.isOpen) return;
    this.isOpen = true;
    this.render();
  }

  public close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.root.innerHTML = '';
    this.callbacks.onClose();
  }

  public toggle(): void {
    if (this.isOpen) {
      this.close();
    } else {
      this.open();
    }
  }

  public getIsOpen(): boolean {
    return this.isOpen;
  }

  public syncSettings(next: GameSettings): void {
    this.settings = { ...next };
    if (this.isOpen) {
      this.render();
    }
  }

  private updateSetting<K extends keyof GameSettings>(key: K, value: GameSettings[K]): void {
    this.settings = { ...this.settings, [key]: value };
    this.callbacks.onChange({ ...this.settings });
  }

  private render(): void {
    const s = this.settings;
    const pct = (v: number): string => `${Math.round(v * 100)}%`;

    this.root.innerHTML = `
      <div class="modal-backdrop" id="settings-backdrop" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <section class="settings-panel">
          <header class="settings-header">
            <div class="settings-title-group">
              <span class="settings-eyebrow">SYSTEM CALIBRATION // NEURAL LINK</span>
              <h2 id="settings-title">SETTINGS</h2>
            </div>
            <button type="button" class="btn-icon-close" id="btn-settings-close" aria-label="Close settings">
              <span>ESC</span>
              <span aria-hidden="true">✕</span>
            </button>
          </header>

          <div class="settings-body">
            <nav class="settings-tabs" aria-label="Settings categories">
              ${this.renderTabButton('audio', '01', 'AUDIO')}
              ${this.renderTabButton('graphics', '02', 'GRAPHICS')}
              ${this.renderTabButton('gameplay', '03', 'GAMEPLAY')}
              ${this.renderTabButton('accessibility', '04', 'ACCESSIBILITY')}
            </nav>

            <div class="settings-content">
              ${this.activeTab === 'audio' ? this.renderAudioTab(s, pct) : ''}
              ${this.activeTab === 'graphics' ? this.renderGraphicsTab(s, pct) : ''}
              ${this.activeTab === 'gameplay' ? this.renderGameplayTab(s, pct) : ''}
              ${this.activeTab === 'accessibility' ? this.renderAccessibilityTab(s) : ''}
            </div>
          </div>

          <footer class="settings-footer">
            <button type="button" class="btn-secondary" id="btn-settings-reset">RESET DEFAULTS</button>
            <button type="button" class="btn-primary" id="btn-settings-resume">RESUME SIMULATION</button>
          </footer>
        </section>
      </div>
    `;

    this.bindDomEvents();
  }

  private renderTabButton(tab: SettingsTab, code: string, label: string): string {
    const active = this.activeTab === tab ? 'is-active' : '';
    return `
      <button type="button" class="settings-tab ${active}" data-tab="${tab}" id="tab-${tab}">
        <span class="tab-code">${code}</span>
        <span class="tab-label">${label}</span>
      </button>
    `;
  }

  private renderSliderRow(
    id: string,
    label: string,
    hint: string,
    value: number,
    min: number,
    max: number,
    step: number,
    displayValue: string,
  ): string {
    return `
      <div class="setting-row">
        <div class="setting-meta">
          <label class="setting-label" for="${id}">${label}</label>
          <span class="setting-hint">${hint}</span>
        </div>
        <div class="setting-control setting-slider-wrap">
          <input
            type="range"
            id="${id}"
            class="cyber-slider"
            min="${min}"
            max="${max}"
            step="${step}"
            value="${value}"
          />
          <span class="slider-value" id="${id}-val">${displayValue}</span>
        </div>
      </div>
    `;
  }

  private renderToggleRow(id: string, label: string, hint: string, checked: boolean): string {
    return `
      <div class="setting-row">
        <div class="setting-meta">
          <label class="setting-label" for="${id}">${label}</label>
          <span class="setting-hint">${hint}</span>
        </div>
        <div class="setting-control">
          <label class="cyber-switch">
            <input type="checkbox" id="${id}" ${checked ? 'checked' : ''} />
            <span class="switch-track">
              <span class="switch-thumb"></span>
            </span>
            <span class="switch-state">${checked ? 'ON' : 'OFF'}</span>
          </label>
        </div>
      </div>
    `;
  }

  private renderSegmentedRow<T extends string>(
    groupKey: string,
    label: string,
    hint: string,
    current: T,
    options: Array<{ value: T; label: string }>,
  ): string {
    return `
      <div class="setting-row">
        <div class="setting-meta">
          <span class="setting-label">${label}</span>
          <span class="setting-hint">${hint}</span>
        </div>
        <div class="setting-control segmented-control" role="group" aria-label="${label}">
          ${options
            .map(
              (opt) => `
              <button
                type="button"
                class="seg-btn ${current === opt.value ? 'is-active' : ''}"
                data-seg-key="${groupKey}"
                data-seg-val="${opt.value}"
              >${opt.label}</button>
            `,
            )
            .join('')}
        </div>
      </div>
    `;
  }

  private renderAudioTab(s: GameSettings, pct: (v: number) => string): string {
    return `
      <div class="tab-section-head">
        <h3>AUDIO MIXER</h3>
        <button type="button" class="btn-chip" id="btn-test-sfx">TEST COMBAT SFX</button>
      </div>
      ${this.renderToggleRow('set-muted', 'Mute All Audio', 'Immediately silence all sound buses.', s.muted)}
      ${this.renderSliderRow('set-master-vol', 'Master Volume', 'Overall output level for the game.', s.masterVolume, 0, 1, 0.01, pct(s.masterVolume))}
      ${this.renderSliderRow('set-music-vol', 'Ambient Synth Volume', 'Cyber-noir testing room background synth.', s.musicVolume, 0, 1, 0.01, pct(s.musicVolume))}
      ${this.renderSliderRow('set-sfx-vol', 'Combat SFX Volume', 'Blades, railgun bolts, impacts, and enemy cues.', s.sfxVolume, 0, 1, 0.01, pct(s.sfxVolume))}
      ${this.renderSliderRow('set-ui-vol', 'Interface Audio Volume', 'HUD buttons, tactical toggles, and menu clicks.', s.uiVolume, 0, 1, 0.01, pct(s.uiVolume))}
    `;
  }

  private renderGraphicsTab(s: GameSettings, pct: (v: number) => string): string {
    return `
      <div class="tab-section-head">
        <h3>DISPLAY &amp; VISUAL FIDELITY</h3>
      </div>
      ${this.renderSegmentedRow<QualityPreset>(
        'quality',
        'Visual Quality Preset',
        'Controls shadow resolution, particle count, and pixel density cap.',
        s.quality,
        [
          { value: 'low', label: 'LOW' },
          { value: 'medium', label: 'MEDIUM' },
          { value: 'high', label: 'HIGH' },
        ],
      )}
      ${this.renderSegmentedRow<string>(
        'renderScale',
        'Render Resolution Scale',
        'Trade crispness for higher frame rates on integrated GPUs.',
        String(s.renderScale),
        [
          { value: '0.75', label: '75%' },
          { value: '1', label: '100%' },
          { value: '1.25', label: '125%' },
        ],
      )}
      ${this.renderToggleRow('set-shadows', 'Dynamic Shadows', 'Cast soft directional shadows across the arena.', s.shadows)}
      ${this.renderSliderRow('set-shake', 'Camera Shake Intensity', 'Impact recoil on heavy strikes, novas, and hits.', s.cameraShake, 0, 1, 0.05, pct(s.cameraShake))}
      ${this.renderToggleRow('set-hitflash', 'Combat Hit Flash', 'Brief silhouette flash when attacks connect.', s.hitFlash)}
      ${this.renderToggleRow('set-scanlines', 'Subtle HUD Scanlines', 'Light cyber-optics scanline overlay.', s.scanlines)}
      ${this.renderToggleRow('set-fps', 'Show FPS Counter', 'Display live frame rate in the testing room telemetry deck.', s.showFps)}
    `;
  }

  private renderGameplayTab(s: GameSettings, pct: (v: number) => string): string {
    return `
      <div class="tab-section-head">
        <h3>ARPG CONTROLS &amp; COMBAT READABILITY</h3>
      </div>
      ${this.renderSegmentedRow<MovementMode>(
        'movementMode',
        'Movement Control Scheme',
        'Use classic PoE/Diablo click-to-move, WASD, or both seamlessly.',
        s.movementMode,
        [
          { value: 'hybrid', label: 'HYBRID' },
          { value: 'click', label: 'CLICK-TO-MOVE' },
          { value: 'wasd', label: 'WASD' },
        ],
      )}
      ${this.renderSliderRow('set-zoom', 'Isometric Camera Zoom', 'Adjust camera distance from the combat floor.', s.cameraZoom, 0.7, 1.4, 0.05, pct(s.cameraZoom))}
      ${this.renderToggleRow('set-scroll-zoom', 'Mouse Wheel Zoom', 'Allow scrolling the mouse wheel to zoom in and out.', s.scrollZoom)}
      ${this.renderToggleRow('set-dmg-nums', 'Floating Damage Numbers', 'Show crisp normal and critical hit values in world space.', s.damageNumbers)}
      ${this.renderSegmentedRow<HealthBarMode>(
        'enemyHealthBars',
        'Enemy Overhead Health Bars',
        'Control when hostile health bars appear above skeletons.',
        s.enemyHealthBars,
        [
          { value: 'always', label: 'ALWAYS' },
          { value: 'damaged', label: 'DAMAGED' },
          { value: 'off', label: 'OFF' },
        ],
      )}
      ${this.renderToggleRow('set-autotarget', 'Melee Auto-Aim Assist', 'Automatically snap melee slashes toward nearby hostiles.', s.autoTarget)}
    `;
  }

  private renderAccessibilityTab(s: GameSettings): string {
    return `
      <div class="tab-section-head">
        <h3>ACCESSIBILITY &amp; INTERFACE</h3>
      </div>
      ${this.renderSegmentedRow<string>(
        'uiScale',
        'HUD Interface Scale',
        'Resize action bars, target plate, and testing controls.',
        String(s.uiScale),
        [
          { value: '0.85', label: '85%' },
          { value: '1', label: '100%' },
          { value: '1.15', label: '115%' },
        ],
      )}
      ${this.renderToggleRow('set-high-contrast', 'High-Contrast Enemy Telegraphs', 'Boost enemy strike cones to high-visibility cyber yellow.', s.highContrastTelegraphs)}
      ${this.renderToggleRow('set-reduced-motion', 'Reduced Motion', 'Disables camera shake, hit-stop pauses, and cursor look-ahead.', s.reducedMotion)}
      ${this.renderToggleRow('set-controls-hint', 'Show Controls Reference Strip', 'Display quick keybind legend in the bottom-left corner.', s.showControlsHint)}

      <div class="keybind-sheet">
        <h4>KEYBIND REFERENCE</h4>
        <div class="keybind-grid">
          <div><kbd>LMB</kbd><span>Move / Thermal Greatsword</span></div>
          <div><kbd>SHIFT+LMB</kbd><span>Stand &amp; Cleave</span></div>
          <div><kbd>RMB</kbd><span>Laser Pistol (Limited Charge)</span></div>
          <div><kbd>Q</kbd><span>Thermal Cyclone (360° Blade)</span></div>
          <div><kbd>E</kbd><span>Blink Cleave (Dash-Slice)</span></div>
          <div><kbd>SPACE</kbd><span>Thruster Dash (i-Frames)</span></div>
          <div><kbd>1 / 2</kbd><span>Life Flask / Neural Flask</span></div>
          <div><kbd>I / C</kbd><span>Character &amp; Gear Screen</span></div>
          <div><kbd>TAB / R</kbd><span>Minimap / Reset Dropzone</span></div>
        </div>
      </div>
    `;
  }

  private bindDomEvents(): void {
    const backdrop = this.root.querySelector<HTMLElement>('#settings-backdrop');
    backdrop?.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        this.callbacks.onPlayClick();
        this.close();
      }
    });

    this.root.querySelector('#btn-settings-close')?.addEventListener('click', () => {
      this.callbacks.onPlayClick();
      this.close();
    });

    this.root.querySelector('#btn-settings-resume')?.addEventListener('click', () => {
      this.callbacks.onPlayClick();
      this.close();
    });

    this.root.querySelector('#btn-settings-reset')?.addEventListener('click', () => {
      this.callbacks.onPlayClick();
      this.settings = { ...DEFAULT_SETTINGS };
      this.callbacks.onChange({ ...this.settings });
      this.render();
    });

    this.root.querySelector('#btn-test-sfx')?.addEventListener('click', () => {
      this.callbacks.onTestSfx();
    });

    // Tabs
    this.root.querySelectorAll<HTMLButtonElement>('.settings-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTab = btn.dataset.tab as SettingsTab | undefined;
        if (nextTab && nextTab !== this.activeTab) {
          this.callbacks.onPlayClick();
          this.activeTab = nextTab;
          this.render();
        }
      });
    });

    // Segmented buttons
    this.root.querySelectorAll<HTMLButtonElement>('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.segKey;
        const val = btn.dataset.segVal;
        if (!key || !val) return;
        this.callbacks.onPlayClick();

        if (key === 'quality') {
          this.updateSetting('quality', val as QualityPreset);
        } else if (key === 'renderScale') {
          this.updateSetting('renderScale', Number(val));
        } else if (key === 'movementMode') {
          this.updateSetting('movementMode', val as MovementMode);
        } else if (key === 'enemyHealthBars') {
          this.updateSetting('enemyHealthBars', val as HealthBarMode);
        } else if (key === 'uiScale') {
          this.updateSetting('uiScale', Number(val));
        }
        this.render();
      });
    });

    // Sliders
    this.bindSlider('set-master-vol', 'masterVolume');
    this.bindSlider('set-music-vol', 'musicVolume');
    this.bindSlider('set-sfx-vol', 'sfxVolume');
    this.bindSlider('set-ui-vol', 'uiVolume');
    this.bindSlider('set-shake', 'cameraShake');
    this.bindSlider('set-zoom', 'cameraZoom');

    // Toggles
    this.bindToggle('set-muted', 'muted');
    this.bindToggle('set-shadows', 'shadows');
    this.bindToggle('set-hitflash', 'hitFlash');
    this.bindToggle('set-scanlines', 'scanlines');
    this.bindToggle('set-fps', 'showFps');
    this.bindToggle('set-scroll-zoom', 'scrollZoom');
    this.bindToggle('set-dmg-nums', 'damageNumbers');
    this.bindToggle('set-autotarget', 'autoTarget');
    this.bindToggle('set-high-contrast', 'highContrastTelegraphs');
    this.bindToggle('set-reduced-motion', 'reducedMotion');
    this.bindToggle('set-controls-hint', 'showControlsHint');
  }

  private bindSlider(
    elementId: string,
    key: 'masterVolume' | 'musicVolume' | 'sfxVolume' | 'uiVolume' | 'cameraShake' | 'cameraZoom',
  ): void {
    const input = this.root.querySelector<HTMLInputElement>(`#${elementId}`);
    const valEl = this.root.querySelector<HTMLElement>(`#${elementId}-val`);
    if (!input) return;
    input.addEventListener('input', () => {
      const value = Number(input.value);
      if (valEl) valEl.textContent = `${Math.round(value * 100)}%`;
      this.updateSetting(key, value);
    });
  }

  private bindToggle(
    elementId: string,
    key:
      | 'muted'
      | 'shadows'
      | 'hitFlash'
      | 'scanlines'
      | 'showFps'
      | 'scrollZoom'
      | 'damageNumbers'
      | 'autoTarget'
      | 'highContrastTelegraphs'
      | 'reducedMotion'
      | 'showControlsHint',
  ): void {
    const input = this.root.querySelector<HTMLInputElement>(`#${elementId}`);
    if (!input) return;
    input.addEventListener('change', () => {
      this.callbacks.onPlayClick();
      this.updateSetting(key, input.checked);
      const stateSpan = input.closest('.cyber-switch')?.querySelector('.switch-state');
      if (stateSpan) stateSpan.textContent = input.checked ? 'ON' : 'OFF';
    });
  }
}
