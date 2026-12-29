import type { ItemRarity } from './items';

export interface Vec2 {
  x: number;
  z: number;
}

export interface ObstacleCircle {
  x: number;
  z: number;
  radius: number;
  kind: 'pod' | 'rock' | 'tree' | 'beacon';
}

export const WORLD_HALF_SIZE = 26.5;
export const ARENA_HALF_SIZE = WORLD_HALF_SIZE; // Backwards-compatible alias
export const PLAYER_RADIUS = 0.62;
export const STALKER_RADIUS = 0.68;

export const DROP_POD_POS: Readonly<Vec2> = { x: 0, z: 18.2 };
export const PLAYER_SPAWN: Readonly<Vec2> = { x: 0, z: 13.8 };
export const POD_RECHARGE_RADIUS = 4.6;

export const MAX_PISTOL_CHARGE = 10;

export type SkillId = 'blade' | 'pistol' | 'cyclone' | 'lunge' | 'dash';

export interface SkillDefinition {
  id: SkillId;
  keyLabel: string;
  name: string;
  cooldown: number;
  energyCost: number;
  pistolChargeCost?: number;
  description: string;
}

export const SKILLS: Record<SkillId, SkillDefinition> = {
  blade: {
    id: 'blade',
    keyLabel: 'LMB',
    name: 'Thermal Greatsword',
    cooldown: 0.42,
    energyCost: 0,
    description: '3-stage heavy blade cleave. Kills & finishers siphon +1 Pistol Charge & +8 RAM.',
  },
  pistol: {
    id: 'pistol',
    keyLabel: 'RMB',
    name: 'Laser Pistol',
    cooldown: 0.28,
    energyCost: 0,
    pistolChargeCost: 1,
    description: 'Precision high-velocity laser bolt. Uses limited Charge — switch to Blade when dry.',
  },
  cyclone: {
    id: 'cyclone',
    keyLabel: 'Q',
    name: 'Thermal Cyclone',
    cooldown: 4.0,
    energyCost: 24,
    description: 'Wide 360° greatsword whirlwind cleave that knocks back surrounding forest stalkers.',
  },
  lunge: {
    id: 'lunge',
    keyLabel: 'E',
    name: 'Blink Cleave',
    cooldown: 3.0,
    energyCost: 18,
    description: 'Path-of-Exile style kinetic dash slicing cleanly through every monster in line.',
  },
  dash: {
    id: 'dash',
    keyLabel: 'SPACE',
    name: 'Thruster Dash',
    cooldown: 1.9,
    energyCost: 0,
    description: 'Instant evasive burst with brief invulnerability frames (2 charges).',
  },
};

export interface SkillCooldownState {
  blade: number;
  pistol: number;
  cyclone: number;
  lunge: number;
  dashCharges: number;
  dashMaxCharges: number;
  dashRecharge: number;
}

export interface FlaskState {
  hpCharges: number;
  hpMaxCharges: number;
  hpCooldown: number;
  energyCharges: number;
  energyMaxCharges: number;
  energyCooldown: number;
}

export interface DamageRoll {
  amount: number;
  isCrit: boolean;
}

export interface CombatTelemetry {
  activeEnemies: number;
  defeatedCount: number;
  totalDamageDealt: number;
  lastHitDamage: number;
  lastHitCrit: boolean;
  dps: number;
}

export interface FloatingNumberEvent {
  id: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  text: string;
  kind: 'normal' | 'crit' | 'player-hit' | 'heal' | 'energy' | 'status' | 'charge';
}

export interface EnemyHudSnapshot {
  id: number;
  name: string;
  level: number;
  rarity: 'normal' | 'rare';
  modifier?: string;
  hp: number;
  maxHp: number;
  state: 'idle' | 'spawning' | 'chase' | 'windup' | 'recover';
  worldX: number;
  worldZ: number;
  screenX: number;
  screenY: number;
  visible: boolean;
  hovered: boolean;
}

export interface LootPickupSnapshot {
  id: number;
  kind: 'cell' | 'gear';
  label: string;
  rarity?: ItemRarity;
  slotLabel?: string;
  worldX: number;
  worldZ: number;
  screenX: number;
  screenY: number;
  visible: boolean;
}

export interface HudStateSnapshot {
  zoneName: string;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  pistolCharge: number;
  pistolMaxCharge: number;
  activeWeapon: 'pistol' | 'blade';
  nearDropPod: boolean;
  alive: boolean;
  bagCount: number;
  unreadLootCount: number;
  playerX: number;
  playerZ: number;
  playerFacing: number;
  cooldowns: SkillCooldownState;
  flasks: FlaskState;
  telemetry: CombatTelemetry;
  fps: number;
  targetEnemy: EnemyHudSnapshot | null;
  enemies: EnemyHudSnapshot[];
  pickups: LootPickupSnapshot[];
}

export function clampToArena(pos: Vec2, margin = 1.4): Vec2 {
  const limit = WORLD_HALF_SIZE - margin;
  return {
    x: Math.max(-limit, Math.min(limit, pos.x)),
    z: Math.max(-limit, Math.min(limit, pos.z)),
  };
}

/**
 * Smooth circle-vs-circle obstacle sliding so characters navigate naturally around
 * the Drop Pod, mossy basalt boulders, trees, and survey beacons.
 */
export function resolveWorldObstacles(
  pos: Vec2,
  entityRadius: number,
  obstacles: readonly ObstacleCircle[],
): Vec2 {
  let x = pos.x;
  let z = pos.z;
  for (const obs of obstacles) {
    const dx = x - obs.x;
    const dz = z - obs.z;
    const minDist = entityRadius + obs.radius;
    const distSq = dx * dx + dz * dz;
    if (distSq < minDist * minDist) {
      const dist = Math.sqrt(distSq);
      if (dist < 0.0001) {
        z += minDist;
      } else {
        const push = minDist - dist;
        x += (dx / dist) * push;
        z += (dz / dist) * push;
      }
    }
  }
  return clampToArena({ x, z }, 1.2);
}

export function distance2D(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function rollDamage(
  baseDamage: number,
  critChance: number,
  critMultiplier = 1.75,
  rng: () => number = Math.random,
): DamageRoll {
  const variance = 0.9 + rng() * 0.22;
  const isCrit = rng() < critChance;
  const raw = baseDamage * variance * (isCrit ? critMultiplier : 1);
  return {
    amount: Math.max(1, Math.round(raw)),
    isCrit,
  };
}

export function isTargetInArc(
  origin: Vec2,
  facingAngle: number,
  target: Vec2,
  maxRange: number,
  halfArcRadians: number,
): boolean {
  const dx = target.x - origin.x;
  const dz = target.z - origin.z;
  const dist = Math.hypot(dx, dz);
  if (dist > maxRange) return false;
  if (dist < 0.001) return true;

  const forwardX = Math.sin(facingAngle);
  const forwardZ = Math.cos(facingAngle);
  const dot = (dx * forwardX + dz * forwardZ) / dist;
  return dot >= Math.cos(halfArcRadians);
}
