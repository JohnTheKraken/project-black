export type GearSlot = 'pistol' | 'blade' | 'head' | 'chest' | 'cyberware' | 'boots';
export type ItemRarity = 'common' | 'magic' | 'rare' | 'iconic';

export interface ItemStats {
  maxHp?: number;
  maxEnergy?: number;
  pistolDamage?: number;
  pistolMaxCharge?: number;
  bladeDamage?: number;
  critChance?: number; // percentage points, e.g. 6 = +6%
  armor?: number;
  moveSpeedPct?: number; // percentage points, e.g. 10 = +10%
}

export interface GearItem {
  id: string;
  name: string;
  baseType: string;
  slot: GearSlot;
  rarity: ItemRarity;
  itemLevel: number;
  stats: ItemStats;
  flavor?: string;
}

export type EquippedGear = Record<GearSlot, GearItem | null>;

export interface CharacterStats {
  maxHp: number;
  maxEnergy: number;
  pistolMaxCharge: number;
  bladeDamage: number;
  pistolDamage: number;
  critChance: number; // 0..0.75
  armor: number;
  damageReduction: number; // 0..0.6
  moveSpeed: number;
}

export interface InventorySnapshot {
  equipped: EquippedGear;
  backpack: GearItem[];
  maxBackpack: number;
  scrap: number;
  stats: CharacterStats;
}

export const GEAR_SLOTS: GearSlot[] = ['head', 'chest', 'cyberware', 'boots', 'blade', 'pistol'];
export const MAX_BACKPACK_SLOTS = 24;

export const SLOT_LABELS: Record<GearSlot, string> = {
  pistol: 'SIDEARM',
  blade: 'MELEE BLADE',
  head: 'OPTIC VISOR',
  chest: 'ARMOR RIG',
  cyberware: 'NEURAL SPINE',
  boots: 'CYBER-BOOTS',
};

export const RARITY_COLORS: Record<ItemRarity, string> = {
  common: '#d6e0eb',
  magic: '#4da6ff',
  rare: '#fcee0a',
  iconic: '#ff7b1a',
};

interface BaseItemTemplate {
  slot: GearSlot;
  baseType: string;
  implicit: ItemStats;
}

const BASE_TEMPLATES: BaseItemTemplate[] = [
  // Sidearms
  { slot: 'pistol', baseType: 'Militech M-10 Laser', implicit: { pistolDamage: 6, pistolMaxCharge: 1 } },
  { slot: 'pistol', baseType: 'Kang Tao Pulse Sidearm', implicit: { pistolDamage: 8, critChance: 3 } },
  { slot: 'pistol', baseType: 'Arasaka Raiju Emitter', implicit: { pistolDamage: 7, pistolMaxCharge: 2 } },
  // Melee Blades
  { slot: 'blade', baseType: 'Thermal Mono-Odachi', implicit: { bladeDamage: 8, critChance: 3 } },
  { slot: 'blade', baseType: 'Vibro-Carbon Claymore', implicit: { bladeDamage: 11 } },
  { slot: 'blade', baseType: 'Serrated Plasma Edge', implicit: { bladeDamage: 9, critChance: 5 } },
  // Head / Visors
  { slot: 'head', baseType: 'Kiroshi Mk.I Visor', implicit: { critChance: 4, maxEnergy: 10 } },
  { slot: 'head', baseType: 'Trauma Spec Net-Helm', implicit: { maxHp: 14, armor: 10 } },
  // Chest / Jackets
  { slot: 'chest', baseType: 'Samurai Carbon Jacket', implicit: { maxHp: 22, armor: 14 } },
  { slot: 'chest', baseType: 'Ballistic Exo-Vest', implicit: { maxHp: 18, armor: 20 } },
  // Cyberware / Spine
  { slot: 'cyberware', baseType: 'Sandevistan Link', implicit: { moveSpeedPct: 6, critChance: 3 } },
  { slot: 'cyberware', baseType: 'Synapse Capacitor', implicit: { maxEnergy: 18, pistolMaxCharge: 2 } },
  // Boots
  { slot: 'boots', baseType: 'Kinetic Stride Greaves', implicit: { moveSpeedPct: 8, armor: 8 } },
  { slot: 'boots', baseType: 'Lynx Thruster Boots', implicit: { moveSpeedPct: 10, maxHp: 10 } },
];

interface AffixDef {
  key: keyof ItemStats;
  prefix: string;
  suffix: string;
  min: number;
  max: number;
  slots: GearSlot[];
}

const AFFIX_POOL: AffixDef[] = [
  { key: 'pistolDamage', prefix: 'Overclocked', suffix: 'of Voltage', min: 4, max: 11, slots: ['pistol', 'head', 'cyberware'] },
  { key: 'pistolMaxCharge', prefix: 'High-Capacity', suffix: 'of Cells', min: 1, max: 3, slots: ['pistol', 'cyberware', 'chest'] },
  { key: 'bladeDamage', prefix: 'Superheated', suffix: 'of Cleaving', min: 5, max: 14, slots: ['blade', 'cyberware', 'chest'] },
  { key: 'critChance', prefix: 'Targeting', suffix: 'of Precision', min: 3, max: 9, slots: ['pistol', 'blade', 'head', 'cyberware'] },
  { key: 'maxHp', prefix: 'Reinforced', suffix: 'of Vitality', min: 12, max: 34, slots: ['head', 'chest', 'boots', 'cyberware'] },
  { key: 'maxEnergy', prefix: 'Neural', suffix: 'of Bandwidth', min: 10, max: 28, slots: ['head', 'cyberware', 'chest', 'pistol'] },
  { key: 'armor', prefix: 'Titanium', suffix: 'of Plating', min: 8, max: 24, slots: ['head', 'chest', 'boots'] },
  { key: 'moveSpeedPct', prefix: 'Accelerated', suffix: 'of Velocity', min: 4, max: 12, slots: ['boots', 'cyberware'] },
];

const RARE_FIRST_WORDS = [
  'Neon', 'Chrome', 'Vortex', 'Kuroi', 'Apex', 'Synapse', 'Phantom', 'Zero', 'Carbon', 'Aether',
];
const RARE_SECOND_WORDS = [
  'Fang', 'Protocol', 'Revenant', 'Pulse', 'Edge', 'Specter', 'Breaker', 'Vector', 'Shroud', 'Talon',
];

const ICONIC_CATALOG: Array<Omit<GearItem, 'id' | 'itemLevel'>> = [
  {
    name: 'Rattlesnake Thermal Edge',
    baseType: 'Iconic Thermal Mono-Odachi',
    slot: 'blade',
    rarity: 'iconic',
    stats: { bladeDamage: 24, critChance: 11, moveSpeedPct: 6 },
    flavor: 'Superheated Arasaka prototype blade recovered from a rogue orbital drop.',
  },
  {
    name: 'Militech Apex Cell-9',
    baseType: 'Iconic Smart Laser Sidearm',
    slot: 'pistol',
    rarity: 'iconic',
    stats: { pistolDamage: 20, pistolMaxCharge: 5, critChance: 10 },
    flavor: 'Experimental compact capacitor pistol that runs hot enough to melt chitin.',
  },
  {
    name: 'Kiroshi Zero-Point',
    baseType: 'Iconic Combat Optic Visor',
    slot: 'head',
    rarity: 'iconic',
    stats: { critChance: 14, maxEnergy: 28, pistolDamage: 9, maxHp: 20 },
    flavor: 'Predictive ballistics overlay tuned for low-light exoplanet canopies.',
  },
  {
    name: 'Sandevistan Proto-IV',
    baseType: 'Iconic Neural Spine Link',
    slot: 'cyberware',
    rarity: 'iconic',
    stats: { moveSpeedPct: 16, critChance: 9, bladeDamage: 12, pistolMaxCharge: 3 },
    flavor: 'Military-grade spinal accelerator humming with overclocked neon coolant.',
  },
];

let nextItemUid = 1;

function makeId(): string {
  return `itm_${nextItemUid++}_${Math.floor(Math.random() * 10000)}`;
}

function addStats(target: ItemStats, source: ItemStats): void {
  const keys: Array<keyof ItemStats> = [
    'maxHp',
    'maxEnergy',
    'pistolDamage',
    'pistolMaxCharge',
    'bladeDamage',
    'critChance',
    'armor',
    'moveSpeedPct',
  ];
  for (const k of keys) {
    const v = source[k];
    if (v) {
      target[k] = (target[k] ?? 0) + v;
    }
  }
}

export function createStarterEquipment(): EquippedGear {
  return {
    pistol: {
      id: 'starter_pistol',
      name: 'Issue M-10 Laser Sidearm',
      baseType: 'Militech M-10 Laser',
      slot: 'pistol',
      rarity: 'common',
      itemLevel: 1,
      stats: { pistolDamage: 4 },
      flavor: 'Standard drop-pod survival sidearm with a limited 10-cell capacitor.',
    },
    blade: {
      id: 'starter_blade',
      name: 'Drop-Spec Thermal Blade',
      baseType: 'Thermal Mono-Odachi',
      slot: 'blade',
      rarity: 'common',
      itemLevel: 1,
      stats: { bladeDamage: 5 },
      flavor: 'Heavy mono-edged backup greatsword for when your cells run dry.',
    },
    chest: {
      id: 'starter_chest',
      name: 'Samurai Recon Jacket',
      baseType: 'Samurai Carbon Jacket',
      slot: 'chest',
      rarity: 'common',
      itemLevel: 1,
      stats: { maxHp: 12, armor: 8 },
    },
    head: null,
    cyberware: null,
    boots: null,
  };
}

export function computeItemPower(item: GearItem | null): number {
  if (!item) return 0;
  const s = item.stats;
  return Math.round(
    (s.bladeDamage ?? 0) * 3.0 +
      (s.pistolDamage ?? 0) * 3.0 +
      (s.pistolMaxCharge ?? 0) * 7.5 +
      (s.critChance ?? 0) * 3.5 +
      (s.maxHp ?? 0) * 1.1 +
      (s.maxEnergy ?? 0) * 0.8 +
      (s.armor ?? 0) * 1.4 +
      (s.moveSpeedPct ?? 0) * 2.2,
  );
}

export function computeCharacterStats(equipped: EquippedGear): CharacterStats {
  const sum: ItemStats = {};
  for (const slot of GEAR_SLOTS) {
    const item = equipped[slot];
    if (item) addStats(sum, item.stats);
  }

  const armor = sum.armor ?? 0;
  const damageReduction = Math.min(0.6, armor / (armor + 95));
  const critChance = Math.min(0.75, 0.16 + (sum.critChance ?? 0) / 100);
  const moveSpeed = 8.4 * (1 + (sum.moveSpeedPct ?? 0) / 100);

  return {
    maxHp: 100 + (sum.maxHp ?? 0),
    maxEnergy: 100 + (sum.maxEnergy ?? 0),
    pistolMaxCharge: 10 + (sum.pistolMaxCharge ?? 0),
    bladeDamage: 24 + (sum.bladeDamage ?? 0),
    pistolDamage: 30 + (sum.pistolDamage ?? 0),
    critChance,
    armor,
    damageReduction,
    moveSpeed,
  };
}

export function formatStatLine(key: keyof ItemStats, val: number): string {
  switch (key) {
    case 'maxHp':
      return `+${val} Max Life`;
    case 'maxEnergy':
      return `+${val} Max Neural RAM`;
    case 'pistolDamage':
      return `+${val} Laser Pistol Damage`;
    case 'pistolMaxCharge':
      return `+${val} Max Pistol Charge`;
    case 'bladeDamage':
      return `+${val} Melee Blade Damage`;
    case 'critChance':
      return `+${val}% Critical Strike Chance`;
    case 'armor':
      return `+${val} Armor Rating`;
    case 'moveSpeedPct':
      return `+${val}% Movement Speed`;
  }
}

export function getStatLines(stats: ItemStats): string[] {
  const order: Array<keyof ItemStats> = [
    'pistolDamage',
    'pistolMaxCharge',
    'bladeDamage',
    'critChance',
    'maxHp',
    'armor',
    'maxEnergy',
    'moveSpeedPct',
  ];
  const lines: string[] = [];
  for (const k of order) {
    const v = stats[k];
    if (v && v !== 0) {
      lines.push(formatStatLine(k, v));
    }
  }
  return lines;
}

/**
 * Rolls a procedural Path of Exile / Cyberpunk 2077 gear drop scaled by monster
 * level and rarity (Rare Alpha Stalkers guarantee Rare or Cyber-Iconic drops!).
 */
export function rollMonsterLootDrop(
  monsterLevel: number,
  monsterRarity: 'normal' | 'rare',
  rng: () => number = Math.random,
): GearItem {
  const rRoll = rng();
  let rarity: ItemRarity;
  if (monsterRarity === 'rare') {
    rarity = rRoll < 0.42 ? 'iconic' : 'rare';
  } else {
    rarity = rRoll < 0.2 ? 'rare' : rRoll < 0.65 ? 'magic' : 'common';
  }

  if (rarity === 'iconic') {
    const pick = ICONIC_CATALOG[Math.floor(rng() * ICONIC_CATALOG.length)];
    return {
      ...pick,
      id: makeId(),
      itemLevel: Math.max(1, monsterLevel),
      stats: { ...pick.stats },
    };
  }

  const base = BASE_TEMPLATES[Math.floor(rng() * BASE_TEMPLATES.length)];
  const levelMult = 1 + (monsterLevel - 1) * 0.16;
  const stats: ItemStats = {};
  for (const [k, v] of Object.entries(base.implicit) as Array<[keyof ItemStats, number]>) {
    stats[k] = Math.max(1, Math.round(v * levelMult));
  }

  const eligibleAffixes = AFFIX_POOL.filter((a) => a.slots.includes(base.slot));
  const affixCount = rarity === 'common' ? 0 : rarity === 'magic' ? (rng() < 0.5 ? 1 : 2) : rng() < 0.5 ? 3 : 4;

  const chosen: AffixDef[] = [];
  const pool = [...eligibleAffixes];
  for (let i = 0; i < affixCount && pool.length > 0; i++) {
    const idx = Math.floor(rng() * pool.length);
    const affix = pool.splice(idx, 1)[0];
    chosen.push(affix);
    const val = Math.max(
      1,
      Math.round((affix.min + rng() * (affix.max - affix.min)) * levelMult),
    );
    stats[affix.key] = (stats[affix.key] ?? 0) + val;
  }

  let name = base.baseType;
  if (rarity === 'magic' && chosen.length > 0) {
    name =
      chosen.length === 1
        ? `${chosen[0].prefix} ${base.baseType}`
        : `${chosen[0].prefix} ${base.baseType} ${chosen[1].suffix}`;
  } else if (rarity === 'rare') {
    const w1 = RARE_FIRST_WORDS[Math.floor(rng() * RARE_FIRST_WORDS.length)];
    const w2 = RARE_SECOND_WORDS[Math.floor(rng() * RARE_SECOND_WORDS.length)];
    name = `${w1} ${w2}`;
  }

  return {
    id: makeId(),
    name,
    baseType: base.baseType,
    slot: base.slot,
    rarity,
    itemLevel: Math.max(1, monsterLevel),
    stats,
  };
}
