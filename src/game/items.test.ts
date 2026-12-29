import { describe, expect, it } from 'vitest';
import {
  computeCharacterStats,
  computeItemPower,
  createStarterEquipment,
  getStatLines,
  rollMonsterLootDrop,
} from './items';

describe('cyberpunk ARPG item and stat engine', () => {
  it('computes live character stats accurately from equipped gear', () => {
    const equipped = createStarterEquipment();
    const baseStats = computeCharacterStats(equipped);

    expect(baseStats.maxHp).toBe(112);
    expect(baseStats.pistolDamage).toBe(34);
    expect(baseStats.bladeDamage).toBe(29);
    expect(baseStats.pistolMaxCharge).toBe(10);
    expect(baseStats.damageReduction).toBeGreaterThan(0);

    equipped.pistol = {
      id: 'upgrade_pistol',
      name: 'Militech Apex Cell-9',
      baseType: 'Iconic Smart Laser',
      slot: 'pistol',
      rarity: 'iconic',
      itemLevel: 3,
      stats: { pistolDamage: 20, pistolMaxCharge: 5, critChance: 10 },
    };

    const upgraded = computeCharacterStats(equipped);
    expect(upgraded.pistolDamage).toBe(50);
    expect(upgraded.pistolMaxCharge).toBe(15);
    expect(upgraded.critChance).toBeCloseTo(0.26);
    expect(computeItemPower(equipped.pistol)).toBeGreaterThan(
      computeItemPower(createStarterEquipment().pistol),
    );
  });

  it('rolls guaranteed rare or iconic drops from rare alpha monsters and formats stat lines', () => {
    const iconicDrop = rollMonsterLootDrop(3, 'rare', () => 0.1);
    expect(iconicDrop.rarity).toBe('iconic');
    expect(getStatLines(iconicDrop.stats).length).toBeGreaterThan(0);

    const rareDrop = rollMonsterLootDrop(3, 'rare', () => 0.65);
    expect(rareDrop.rarity).toBe('rare');
    expect(getStatLines(rareDrop.stats).length).toBeGreaterThanOrEqual(2);
  });
});
