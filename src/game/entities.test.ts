import { describe, expect, it } from 'vitest';
import {
  ARENA_HALF_SIZE,
  clampToArena,
  computeSkeletonSpawnPosition,
  ENEMY_SPAWN_CENTER,
  isTargetInArc,
  rollDamage,
} from './entities';

describe('arena and combat helpers', () => {
  it('clamps coordinates cleanly within arena walls', () => {
    const clamped = clampToArena({ x: 99, z: -99 }, 1.0);
    expect(clamped.x).toBe(ARENA_HALF_SIZE - 1.0);
    expect(clamped.z).toBe(-(ARENA_HALF_SIZE - 1.0));
  });

  it('places the first skeleton on the hostile pad and spaces additional spawns without overlap', () => {
    const first = computeSkeletonSpawnPosition(0);
    expect(first).toEqual(ENEMY_SPAWN_CENTER);

    const second = computeSkeletonSpawnPosition(1);
    const third = computeSkeletonSpawnPosition(2);
    expect(Math.hypot(second.x - first.x, second.z - first.z)).toBeGreaterThan(2.0);
    expect(Math.hypot(third.x - second.x, third.z - second.z)).toBeGreaterThan(2.0);
  });

  it('detects targets inside the forward cleave cone and rejects targets behind', () => {
    const origin = { x: 0, z: 0 };
    const facingNorth = Math.PI; // +Z is 0, -Z is PI

    expect(isTargetInArc(origin, facingNorth, { x: 0, z: -2.0 }, 3.0, Math.PI / 3)).toBe(true);
    expect(isTargetInArc(origin, facingNorth, { x: 0, z: 2.0 }, 3.0, Math.PI / 3)).toBe(false);
    expect(isTargetInArc(origin, facingNorth, { x: 0, z: -4.5 }, 3.0, Math.PI / 3)).toBe(false);
  });

  it('applies critical strike multipliers deterministically', () => {
    let call = 0;
    const critRng = () => (call++ === 0 ? 0.5 : 0.05);
    const critRoll = rollDamage(40, 0.2, 2.0, critRng);
    expect(critRoll.isCrit).toBe(true);
    expect(critRoll.amount).toBeGreaterThanOrEqual(72);

    call = 0;
    const normalRng = () => (call++ === 0 ? 0.5 : 0.9);
    const normalRoll = rollDamage(40, 0.2, 2.0, normalRng);
    expect(normalRoll.isCrit).toBe(false);
    expect(normalRoll.amount).toBeLessThan(50);
  });
});
