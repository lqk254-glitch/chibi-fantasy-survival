import type { SkillCodexProgress } from '../save/saveManager';

export interface SkillCodexCombatMods {
  damageMult: number;
  extraCount: number;
  radiusMult: number;
  burnDot: boolean;
  paralyzeSlow: boolean;
  freezePulse: boolean;
  buildingDiscount: number; // e.g., 0.12 = 12% off
  mineIncomeBonus: number;  // e.g., 0.20 = +20% Mỏ Vàng
  doubleRoundGoldChance: number;
  startExpPct: number;
  levelUpKnockback: boolean;
}

export function getSkillCodexCombatMods(
  codexMap: Record<string, SkillCodexProgress>,
  skillId: string,
): SkillCodexCombatMods {
  const prog = codexMap[skillId] ?? { tier: 1, stars: 1, shards: 0 };
  const tier = prog.tier;
  const stars = prog.stars;

  return {
    // Each star grants +6% damage/effect, plus Tier 4 grants +25% skill power
    damageMult: 1 + stars * 0.06 + (tier >= 4 ? 0.25 : 0),
    extraCount:
      tier >= 5 && (skillId === 'orbit_blades' || skillId === 'fireball')
        ? skillId === 'orbit_blades'
          ? 2
          : 1
        : 0,
    radiusMult: tier >= 3 && (skillId === 'orbit_blades' || skillId === 'frost_shield') ? 1.2 : 1.0,
    burnDot: skillId === 'fireball' && tier >= 3,
    paralyzeSlow: skillId === 'chain_lightning' && tier >= 3,
    freezePulse: skillId === 'frost_shield' && tier >= 3,
    buildingDiscount: skillId === 'lucky_pouch' && tier >= 4 ? 0.12 : 0,
    mineIncomeBonus: skillId === 'lucky_pouch' && tier >= 3 ? 0.2 : 0,
    doubleRoundGoldChance: skillId === 'lucky_pouch' && tier >= 5 ? 0.35 : 0,
    startExpPct: skillId === 'exp_aura' && tier >= 3 ? 0.3 : 0,
    levelUpKnockback: skillId === 'exp_aura' && tier >= 4,
  };
}
