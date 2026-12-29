import {
  computeCharacterStats,
  computeItemPower,
  GEAR_SLOTS,
  getStatLines,
  RARITY_COLORS,
  SLOT_LABELS,
  type CharacterStats,
  type GearItem,
  type GearSlot,
  type InventorySnapshot,
} from '../game/items';

export interface GearModalCallbacks {
  onEquipFromBackpack: (itemId: string) => void;
  onUnequipSlot: (slot: GearSlot) => void;
  onSalvageFromBackpack: (itemId: string) => void;
  onEquipBest: () => void;
  onSalvageCommons: () => void;
  onClose: () => void;
  onPlayClick: () => void;
}

const SLOT_ICONS: Record<GearSlot, string> = {
  head: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 11a8 8 0 0 1 16 0v3l-3 2H7l-3-2v-3z"/><path d="M7 11h10"/></svg>`,
  chest: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 4l3 2h6l3-2 3 4-3 3v9H6v-9L3 8l3-4z"/></svg>`,
  cyberware: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3v18"/><path d="M8 7h8M7 12h10M8 17h8"/><circle cx="12" cy="7" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="12" cy="17" r="1.5"/></svg>`,
  boots: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M7 4h5v9l6 3v4H6V4h1z"/></svg>`,
  blade: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 4L6 18"/><path d="M15 3l6 1-1 6"/><path d="M4 16l4 4"/><path d="M3 21l3-3"/></svg>`,
  pistol: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 9h14l3 2-3 2H9l-2 5H4l2-5H3V9z"/><path d="M19 11h3"/></svg>`,
};

const SALVAGE_SCRAP_YIELD: Record<GearItem['rarity'], number> = {
  common: 6,
  magic: 14,
  rare: 30,
  iconic: 70,
};

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class GearModal {
  private readonly root: HTMLElement;
  private readonly callbacks: GearModalCallbacks;
  private snapshot: InventorySnapshot;
  private isOpen = false;
  private selectedSelection: { source: 'equipped'; slot: GearSlot } | { source: 'backpack'; itemId: string } | null =
    null;
  private hoveredBackpackId: string | null = null;

  constructor(
    root: HTMLElement,
    initialSnapshot: InventorySnapshot,
    callbacks: GearModalCallbacks,
  ) {
    this.root = root;
    this.snapshot = initialSnapshot;
    this.callbacks = callbacks;
  }

  public open(snapshot: InventorySnapshot): void {
    this.snapshot = snapshot;
    this.hoveredBackpackId = null;
    if (!this.isOpen) {
      this.isOpen = true;
      // Default selection to first backpack item if any, otherwise equipped blade
      if (snapshot.backpack.length > 0) {
        this.selectedSelection = { source: 'backpack', itemId: snapshot.backpack[0].id };
      } else {
        this.selectedSelection = { source: 'equipped', slot: 'blade' };
      }
    }
    this.render();
  }

  public close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.hoveredBackpackId = null;
    this.root.innerHTML = '';
    this.callbacks.onClose();
  }

  public getIsOpen(): boolean {
    return this.isOpen;
  }

  public syncInventory(snapshot: InventorySnapshot): void {
    this.snapshot = snapshot;
    if (this.selectedSelection?.source === 'backpack') {
      const selectedId = this.selectedSelection.itemId;
      const stillExists = snapshot.backpack.some((i) => i.id === selectedId);
      if (!stillExists) {
        this.selectedSelection =
          snapshot.backpack.length > 0
            ? { source: 'backpack', itemId: snapshot.backpack[0].id }
            : { source: 'equipped', slot: 'blade' };
      }
    }
    if (this.hoveredBackpackId && !snapshot.backpack.some((i) => i.id === this.hoveredBackpackId)) {
      this.hoveredBackpackId = null;
    }
    if (this.isOpen) {
      this.render();
    }
  }

  private getInspectedContext(): {
    item: GearItem | null;
    source: 'equipped' | 'backpack';
    slot: GearSlot;
  } | null {
    if (this.hoveredBackpackId) {
      const hovered = this.snapshot.backpack.find((i) => i.id === this.hoveredBackpackId);
      if (hovered) {
        return { item: hovered, source: 'backpack', slot: hovered.slot };
      }
    }
    if (!this.selectedSelection) return null;
    if (this.selectedSelection.source === 'equipped') {
      const slot = this.selectedSelection.slot;
      return { item: this.snapshot.equipped[slot], source: 'equipped', slot };
    }
    const selectedId = this.selectedSelection.itemId;
    const found = this.snapshot.backpack.find((i) => i.id === selectedId);
    if (found) {
      return { item: found, source: 'backpack', slot: found.slot };
    }
    return null;
  }

  private render(): void {
    const snap = this.snapshot;
    const inspected = this.getInspectedContext();
    const previewItem = inspected?.source === 'backpack' ? inspected.item : null;
    const simulatedStats: CharacterStats | null = previewItem
      ? computeCharacterStats({
          ...snap.equipped,
          [previewItem.slot]: previewItem,
        })
      : null;

    const commonCount = snap.backpack.filter((i) => i.rarity === 'common').length;

    this.root.innerHTML = `
      <div class="modal-backdrop" id="gear-backdrop" role="dialog" aria-modal="true" aria-labelledby="gear-title">
        <section class="gear-panel">
          <header class="settings-header">
            <div class="settings-title-group">
              <span class="settings-eyebrow">CYBER-RUNNER LOADOUT // NEURAL INVENTORY</span>
              <h2 id="gear-title">CHARACTER &amp; GEAR</h2>
            </div>
            <div class="gear-header-meta">
              <div class="scrap-pill" title="Salvaged Cyber-Scrap Components">
                <span class="scrap-label">SCRAP</span>
                <span class="scrap-val">${snap.scrap}</span>
              </div>
              <button type="button" class="btn-icon-close" id="btn-gear-close" aria-label="Close character screen">
                <span>I / ESC</span>
                <span aria-hidden="true">✕</span>
              </button>
            </div>
          </header>

          <div class="gear-body">
            <!-- Column 1: Equipped Loadout (6 Slots) -->
            <section class="gear-col gear-col-equipped" aria-label="Equipped Gear Slots">
              <div class="gear-col-head">
                <h3>EQUIPPED RIG</h3>
                <span class="gear-col-sub">CLICK TO INSPECT</span>
              </div>
              <div class="equipped-grid">
                ${GEAR_SLOTS.map((slot) => this.renderEquippedSlot(slot, snap.equipped[slot])).join('')}
              </div>
            </section>

            <!-- Column 2: Live Combat Stats + Inspector -->
            <section class="gear-col gear-col-center" aria-label="Character Stats and Item Inspector">
              <div class="gear-col-head">
                <h3>COMBAT TELEMETRY</h3>
                <span class="gear-col-sub">${previewItem ? 'PREVIEWING SWAP' : 'LIVE VALUES'}</span>
              </div>
              <div class="stats-ledger" id="gear-stats-ledger">
                ${this.renderStatsLedger(snap.stats, simulatedStats)}
              </div>

              <div class="gear-col-head gear-inspector-head">
                <h3>MODULE INSPECTOR</h3>
                <span class="gear-col-sub">${inspected ? SLOT_LABELS[inspected.slot] : 'SELECT ITEM'}</span>
              </div>
              <div class="item-inspector" id="gear-item-inspector">
                ${this.renderInspector(inspected)}
              </div>
            </section>

            <!-- Column 3: 24-Slot Backpack -->
            <section class="gear-col gear-col-backpack" aria-label="Backpack Inventory">
              <div class="gear-col-head">
                <h3>BACKPACK</h3>
                <span class="gear-col-sub">${snap.backpack.length} / ${snap.maxBackpack}</span>
              </div>

              <div class="backpack-toolbar">
                <button
                  type="button"
                  class="btn-chip btn-gear-best"
                  id="btn-equip-best"
                  ${snap.backpack.length === 0 ? 'disabled' : ''}
                >
                  EQUIP BEST
                </button>
                <button
                  type="button"
                  class="btn-chip btn-gear-salvage"
                  id="btn-salvage-commons"
                  ${commonCount === 0 ? 'disabled' : ''}
                >
                  SALVAGE COMMONS (${commonCount})
                </button>
              </div>

              <div class="backpack-grid" id="gear-backpack-grid">
                ${this.renderBackpackCells(snap)}
              </div>
            </section>
          </div>
        </section>
      </div>
    `;

    this.bindDomEvents();
  }

  private renderEquippedSlot(slot: GearSlot, item: GearItem | null): string {
    const isSelected =
      !this.hoveredBackpackId &&
      this.selectedSelection?.source === 'equipped' &&
      this.selectedSelection.slot === slot;
    const rarityClass = item ? `rarity-${item.rarity}` : 'is-empty';
    const power = computeItemPower(item);

    return `
      <button
        type="button"
        class="equip-slot-card ${rarityClass} ${isSelected ? 'is-selected' : ''}"
        data-equip-slot="${slot}"
      >
        <div class="equip-slot-top">
          <span class="equip-slot-icon">${SLOT_ICONS[slot]}</span>
          <span class="equip-slot-label">${SLOT_LABELS[slot]}</span>
          ${item ? `<span class="equip-slot-pwr">PWR ${power}</span>` : ''}
        </div>
        ${
          item
            ? `
              <div class="equip-slot-name" style="color:${RARITY_COLORS[item.rarity]}">${escapeHtml(item.name)}</div>
              <div class="equip-slot-sub">iLvl ${item.itemLevel} · ${escapeHtml(item.baseType)}</div>
            `
            : `<div class="equip-slot-empty-text">EMPTY SOCKET</div>`
        }
      </button>
    `;
  }

  private renderStatsLedger(cur: CharacterStats, sim: CharacterStats | null): string {
    const rows: Array<{
      label: string;
      val: string;
      delta: number;
      fmtDelta: (d: number) => string;
    }> = [
      {
        label: 'MAX LIFE',
        val: `${cur.maxHp}`,
        delta: sim ? sim.maxHp - cur.maxHp : 0,
        fmtDelta: (d) => `${d > 0 ? '+' : ''}${d}`,
      },
      {
        label: 'NEURAL RAM',
        val: `${cur.maxEnergy}`,
        delta: sim ? sim.maxEnergy - cur.maxEnergy : 0,
        fmtDelta: (d) => `${d > 0 ? '+' : ''}${d}`,
      },
      {
        label: 'LASER PISTOL DMG',
        val: `${cur.pistolDamage}`,
        delta: sim ? sim.pistolDamage - cur.pistolDamage : 0,
        fmtDelta: (d) => `${d > 0 ? '+' : ''}${d}`,
      },
      {
        label: 'PISTOL MAX CHARGE',
        val: `${cur.pistolMaxCharge} CELLS`,
        delta: sim ? sim.pistolMaxCharge - cur.pistolMaxCharge : 0,
        fmtDelta: (d) => `${d > 0 ? '+' : ''}${d}`,
      },
      {
        label: 'MELEE BLADE DMG',
        val: `${cur.bladeDamage}`,
        delta: sim ? sim.bladeDamage - cur.bladeDamage : 0,
        fmtDelta: (d) => `${d > 0 ? '+' : ''}${d}`,
      },
      {
        label: 'CRIT CHANCE',
        val: `${Math.round(cur.critChance * 100)}%`,
        delta: sim ? Math.round(sim.critChance * 100) - Math.round(cur.critChance * 100) : 0,
        fmtDelta: (d) => `${d > 0 ? '+' : ''}${d}%`,
      },
      {
        label: 'ARMOR MITIGATION',
        val: `${cur.armor} (${Math.round(cur.damageReduction * 100)}%)`,
        delta: sim ? sim.armor - cur.armor : 0,
        fmtDelta: (d) => `${d > 0 ? '+' : ''}${d}`,
      },
      {
        label: 'MOVE SPEED',
        val: `${cur.moveSpeed.toFixed(1)} m/s`,
        delta: sim ? Number((sim.moveSpeed - cur.moveSpeed).toFixed(1)) : 0,
        fmtDelta: (d) => `${d > 0 ? '+' : ''}${d.toFixed(1)}`,
      },
    ];

    return rows
      .map((r) => {
        const deltaHtml =
          r.delta !== 0
            ? `<span class="stat-delta ${r.delta > 0 ? 'is-pos' : 'is-neg'}">${r.fmtDelta(r.delta)}</span>`
            : '';
        return `
          <div class="stat-row">
            <span class="stat-name">${r.label}</span>
            <span class="stat-val-wrap">
              <span class="stat-val">${r.val}</span>
              ${deltaHtml}
            </span>
          </div>
        `;
      })
      .join('');
  }

  private renderInspector(
    ctx: { item: GearItem | null; source: 'equipped' | 'backpack'; slot: GearSlot } | null,
  ): string {
    if (!ctx || !ctx.item) {
      return `
        <div class="inspector-empty">
          <p>Slay Forest Stalkers to loot cyberware, weapons, and ballistic gear.</p>
          <p class="inspector-tip">Walk over or click glowing ground tags to collect items into your backpack.</p>
        </div>
      `;
    }

    const item = ctx.item;
    const statLines = getStatLines(item.stats);
    const power = computeItemPower(item);
    const equippedInSlot = this.snapshot.equipped[item.slot];
    const powerDiff = ctx.source === 'backpack' ? power - computeItemPower(equippedInSlot) : 0;

    return `
      <div class="inspector-card rarity-${item.rarity}">
        <div class="inspector-title-row">
          <div class="inspector-name" style="color:${RARITY_COLORS[item.rarity]}">${escapeHtml(item.name)}</div>
          <span class="inspector-rarity-pill rarity-pill-${item.rarity}">${item.rarity.toUpperCase()}</span>
        </div>
        <div class="inspector-sub">
          <span>${escapeHtml(item.baseType)}</span>
          <span>iLvl ${item.itemLevel} · PWR ${power}${
            ctx.source === 'backpack' && powerDiff !== 0
              ? ` <strong class="${powerDiff > 0 ? 'delta-pos' : 'delta-neg'}">(${powerDiff > 0 ? '+' : ''}${powerDiff})</strong>`
              : ''
          }</span>
        </div>

        <ul class="inspector-affixes">
          ${statLines.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}
        </ul>

        ${item.flavor ? `<p class="inspector-flavor">"${escapeHtml(item.flavor)}"</p>` : ''}

        <div class="inspector-actions">
          ${
            ctx.source === 'backpack'
              ? `
                <button type="button" class="btn-primary-cyber btn-inspector-action" data-action="equip" data-item-id="${item.id}">
                  EQUIP MODULE
                </button>
                <button type="button" class="btn-ghost-cyber btn-inspector-action" data-action="salvage" data-item-id="${item.id}">
                  SALVAGE (+${SALVAGE_SCRAP_YIELD[item.rarity]} SCRAP, +2 CELLS)
                </button>
              `
              : `
                <button type="button" class="btn-ghost-cyber btn-inspector-action" data-action="unequip" data-slot="${item.slot}">
                  UNEQUIP TO BACKPACK
                </button>
              `
          }
        </div>
      </div>
    `;
  }

  private renderBackpackCells(snap: InventorySnapshot): string {
    let html = '';
    for (let i = 0; i < snap.maxBackpack; i++) {
      const item = snap.backpack[i];
      if (!item) {
        html += `<div class="bag-cell is-empty" aria-hidden="true"></div>`;
        continue;
      }
      const isSelected =
        this.selectedSelection?.source === 'backpack' && this.selectedSelection.itemId === item.id;
      const power = computeItemPower(item);
      const eqPower = computeItemPower(snap.equipped[item.slot]);
      const isUpgrade = power > eqPower;

      html += `
        <button
          type="button"
          class="bag-cell rarity-${item.rarity} ${isSelected ? 'is-selected' : ''}"
          data-bag-item-id="${item.id}"
          title="${escapeHtml(item.name)} (${SLOT_LABELS[item.slot]}) — Click to inspect, double-click to equip"
        >
          <span class="bag-cell-top">
            <span class="bag-cell-slot">${SLOT_LABELS[item.slot].slice(0, 4)}</span>
            <span class="bag-cell-meta">
              ${isUpgrade ? `<span class="bag-upgrade-arrow" title="Higher power than equipped">▲</span>` : ''}
              <span class="bag-cell-pwr">${power}</span>
            </span>
          </span>
          <span class="bag-cell-icon" style="color:${RARITY_COLORS[item.rarity]}">${SLOT_ICONS[item.slot]}</span>
          <span class="bag-cell-name" style="color:${RARITY_COLORS[item.rarity]}">${escapeHtml(item.name)}</span>
        </button>
      `;
    }
    return html;
  }

  private updateCenterColumnOnly(): void {
    const ledgerEl = this.root.querySelector('#gear-stats-ledger');
    const inspectorEl = this.root.querySelector('#gear-item-inspector');
    const inspected = this.getInspectedContext();
    const previewItem = inspected?.source === 'backpack' ? inspected.item : null;
    const simulatedStats = previewItem
      ? computeCharacterStats({
          ...this.snapshot.equipped,
          [previewItem.slot]: previewItem,
        })
      : null;

    if (ledgerEl) {
      ledgerEl.innerHTML = this.renderStatsLedger(this.snapshot.stats, simulatedStats);
    }
    if (inspectorEl) {
      inspectorEl.innerHTML = this.renderInspector(inspected);
      this.bindInspectorButtons();
    }
  }

  private bindInspectorButtons(): void {
    this.root.querySelectorAll<HTMLButtonElement>('.btn-inspector-action').forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.dataset.action;
        if (action === 'equip' && btn.dataset.itemId) {
          this.callbacks.onEquipFromBackpack(btn.dataset.itemId);
        } else if (action === 'salvage' && btn.dataset.itemId) {
          this.callbacks.onSalvageFromBackpack(btn.dataset.itemId);
        } else if (action === 'unequip' && btn.dataset.slot) {
          this.callbacks.onUnequipSlot(btn.dataset.slot as GearSlot);
        }
      });
    });
  }

  private bindDomEvents(): void {
    const backdrop = this.root.querySelector<HTMLElement>('#gear-backdrop');
    backdrop?.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        this.callbacks.onPlayClick();
        this.close();
      }
    });

    this.root.querySelector('#btn-gear-close')?.addEventListener('click', () => {
      this.callbacks.onPlayClick();
      this.close();
    });

    this.root.querySelector('#btn-equip-best')?.addEventListener('click', () => {
      this.callbacks.onPlayClick();
      this.callbacks.onEquipBest();
    });

    this.root.querySelector('#btn-salvage-commons')?.addEventListener('click', () => {
      this.callbacks.onPlayClick();
      this.callbacks.onSalvageCommons();
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-equip-slot]').forEach((btn) => {
      const slot = btn.dataset.equipSlot as GearSlot;
      btn.addEventListener('click', () => {
        this.callbacks.onPlayClick();
        this.hoveredBackpackId = null;
        this.selectedSelection = { source: 'equipped', slot };
        this.render();
      });
      btn.addEventListener('dblclick', () => {
        if (this.snapshot.equipped[slot]) {
          this.callbacks.onUnequipSlot(slot);
        }
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-bag-item-id]').forEach((btn) => {
      const itemId = btn.dataset.bagItemId!;
      btn.addEventListener('mouseenter', () => {
        this.hoveredBackpackId = itemId;
        this.updateCenterColumnOnly();
      });
      btn.addEventListener('mouseleave', () => {
        if (this.hoveredBackpackId === itemId) {
          this.hoveredBackpackId = null;
          this.updateCenterColumnOnly();
        }
      });
      btn.addEventListener('click', () => {
        this.callbacks.onPlayClick();
        this.hoveredBackpackId = null;
        this.selectedSelection = { source: 'backpack', itemId };
        this.render();
      });
      btn.addEventListener('dblclick', () => {
        this.callbacks.onEquipFromBackpack(itemId);
      });
    });

    this.bindInspectorButtons();
  }
}
