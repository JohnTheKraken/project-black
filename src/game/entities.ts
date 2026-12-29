export interface Vec2 {
  x: number;
  z: number;
}

export const ARENA_HALF_SIZE = 16.5;
export const PLAYER_RADIUS = 0.65;
export const SKELETON_RADIUS = 0.62;

export const PLAYER_SPAWN: Readonly<Vec2> = { x: 0, z: 7.5 };
export const ENEMY_SPAWN_CENTER: Readonly<Vec2> = { x: 0, z: -6.5 };

export type SkillId = 'slash' | 'rail' | 'nova' | 'lunge' | 'dash';

export interface SkillDefinition {
  id: SkillId;
  keyLabel: string;
  name: string;
  cooldown: number;
  energyCost: number;
  description: string;
}

export const SKILLS: Record<SkillId, SkillDefinition> = {
  slash: {
    id: 'slash',
    keyLabel: 'LMB',
    name: 'Mono-Edge Slash',
    cooldown: 0.34,
    energyCost: 0,
    description: '3-hit cyber-katana cleave. Generates +6 Neural RAM on hit.',
  },
  rail: {
    id: 'rail',
    keyLabel: 'RMB',
    name: 'Arc Rail',
    cooldown: 0.55,
    energyCost: 14,
    description: 'Fires a piercing plasma bolt toward your cursor.',
  },
  nova: {
    id: 'nova',
    keyLabel: 'Q',
    name: 'Pulse Nova',
    cooldown: 4.5,
    energyCost: 26,
    description: 'Emits a 360° EMP shockwave that damages and knocks back hostiles.',
  },
  lunge: {
    id: 'lunge',
    keyLabel: 'E',
    name: 'Phase Strike',
    cooldown: 3.2,
    energyCost: 20,
    description: 'High-velocity cyber-lunge slicing through every target in its path.',
  },
  dash: {
    id: 'dash',
    keyLabel: 'SPACE',
    name: 'Phase Dash',
    cooldown: 2.0,
    energyCost: 0,
    description: 'Instant evasion blink with brief invulnerability frames (2 charges).',
  },
};

export interface SkillCooldownState {
  slash: number;
  rail: number;
  nova: number;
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
  kind: 'normal' | 'crit' | 'player-hit' | 'heal' | 'energy' | 'status';
}

export interface EnemyHudSnapshot {
  id: number;
  name: string;
  level: number;
  hp: number;
  maxHp: number;
  state: 'spawning' | 'chase' | 'windup' | 'recover';
  screenX: number;
  screenY: number;
  visible: boolean;
  hovered: boolean;
}

export interface HudStateSnapshot {
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  alive: boolean;
  cooldowns: SkillCooldownState;
  flasks: FlaskState;
  telemetry: CombatTelemetry;
  fps: number;
  targetEnemy: EnemyHudSnapshot | null;
  enemies: EnemyHudSnapshot[];
}

export function clampToArena(pos: Vec2, margin = 0.85): Vec2 {
  const limit = ARENA_HALF_SIZE - margin;
  return {
    x: Math.max(-limit, Math.min(limit, pos.x)),
    z: Math.max(-limit, Math.min(limit, pos.z)),
  };
}

export function distance2D(a: Vec2, b: Vec2): number {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return Math.hypot(dx, dz);
}

/**
 * Computes a clean, non-overlapping spawn position around the enemy spawn pad
 * when spawning one or more default skeletons.
 */
export function computeSkeletonSpawnPosition(existingCount: number): Vec2 {
  if (existingCount === 0) {
    return { x: ENEMY_SPAWN_CENTER.x, z: ENEMY_SPAWN_CENTER.z };
  }
  const ringIndex = Math.floor((existingCount - 1) / 6) + 1;
  const slot = (existingCount - 1) % 6;
  const angle = (slot / 6) * Math.PI * 2 + ringIndex * 0.45;
  const radius = 2.4 * ringIndex;
  return clampToArena(
    {
      x: ENEMY_SPAWN_CENTER.x + Math.cos(angle) * radius,
      z: ENEMY_SPAWN_CENTER.z + Math.sin(angle) * radius,
    },
    1.5,
  );
}

/**
 * Rolls ARPG damage with variance and critical strike multiplier.
 */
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

/**
 * Checks whether a target lies within a forward melee cleave arc.
 */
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
