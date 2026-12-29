import { describe, expect, it } from 'vitest';
import {
  clampToArena,
  isTargetInArc,
  resolveWorldObstacles,
  rollDamage,
  WORLD_HALF_SIZE,
} from './entities';

describe('forest dropzone bounds, collisions, and combat helpers', () => {
  it('clamps coordinates cleanly within forest zone boundaries', () => {
    const clamped = clampToArena({ x: 99, z: -99 }, 1.2);
    expect(clamped.x).toBe(WORLD_HALF_SIZE - 1.2);
    expect(clamped.z).toBe(-(WORLD_HALF_SIZE - 1.2));
  });

  it('pushes entities smoothly outside rock and drop pod obstacle circles', () => {
    const obstacles = [{ x: 0, z: 0, radius: 2.0, kind: 'pod' as const }];
    const resolved = resolveWorldObstacles({ x: 1.0, z: 0 }, 0.6, obstacles);
    expect(Math.hypot(resolved.x, resolved.z)).toBeGreaterThanOrEqual(2.59);
  });

  it('detects targets inside the forward blade cleave arc and rejects targets behind', () => {
    const origin = { x: 0, z: 0 };
    const facingNorth = Math.PI;

    expect(isTargetInArc(origin, facingNorth, { x: 0, z: -2.4 }, 3.2, Math.PI / 3)).toBe(true);
    expect(isTargetInArc(origin, facingNorth, { x: 0, z: 2.0 }, 3.2, Math.PI / 3)).toBe(false);
    expect(isTargetInArc(origin, facingNorth, { x: 0, z: -4.5 }, 3.2, Math.PI / 3)).toBe(false);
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
