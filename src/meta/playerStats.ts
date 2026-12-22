import { BASE_HUB_BUILDINGS, HEROES, META_UPGRADES, getHeroById, getPetById } from '../data';
import { getEquipmentTotalStats } from '../equipment/equipmentManager';
import { computeSquadResonance } from './elements';
import type { ComputedPlayerBonuses, HeroPassiveGate, MetaUpgradeConfig, StatKey } from '../core/types';
import type { SaveDataV2 } from '../save/saveManager';

export function getMetaUpgradeCost(cfg: MetaUpgradeConfig, currentLevel: number): number {
  return Math.round(cfg.baseCost + currentLevel * cfg.costStep + Math.pow(currentLevel, 1.35) * 14);
}

export function getHeroLevelUpCost(currentLevel: number): number {
  return Math.round(50 + currentLevel * 45 + Math.pow(currentLevel, 1.3) * 15);
}

export function getHeroMaxStars(heroId: string): number {
  const cfg = getHeroById(heroId);
  return cfg.maxStars ?? cfg.passives?.length ?? 5;
}

export function getHeroStarUpShardCost(currentStars: number): number {
  // 1★->2★: 15, 2★->3★: 25, 3★->4★: 40, 4★->5★: 60, 5★->6★: 85, 6★->7★: 115, 7★->8★: 150
  const table = [15, 25, 40, 60, 85, 115, 150];
  return table[Math.min(table.length - 1, Math.max(0, currentStars - 1))];
}

export const HERO_SHARD_PACK_SIZE = 10;
export const HERO_SHARD_PACK_GOLD_COST = 180;
export const HERO_SHARD_PACK_GEM_COST = 45;

export interface ComputedHeroPassives {
  unlockedGates: HeroPassiveGate[];
  highestGate: HeroPassiveGate | null;
  normalAttackDmgPct: number;
  skillCooldownReductionPct: number;
  moveSpeedPct: number;
  attackSpeedPct: number;
  skillDmgPct: number;
  critRateBonus: number;
  knockupChance: number;
  afterimageTrail: boolean;
  bodyShakeAura: boolean;
  enhancedSkills: boolean;
  aoeDmgPct: number;
  compressedAirWave: boolean;
  deathGateBurst: boolean;
}

export function computeHeroPassives(
  heroId: string,
  stars: number,
  unlocked = true,
): ComputedHeroPassives {
  const cfg = getHeroById(heroId);
  const all = cfg.passives ?? [];
  const effectiveStars = unlocked ? Math.max(1, stars) : 0;
  const unlockedGates = all.filter((g) => g.unlockStar <= effectiveStars);
  const highestGate = unlockedGates.length > 0 ? unlockedGates[unlockedGates.length - 1] : null;

  let normalAttackDmgPct = 0;
  let skillCooldownReductionPct = 0;
  let moveSpeedPct = 0;
  let attackSpeedPct = 0;
  let skillDmgPct = 0;
  let critRateBonus = 0;
  let knockupChance = 0;
  let afterimageTrail = false;
  let bodyShakeAura = false;
  let enhancedSkills = false;
  let aoeDmgPct = 0;
  let compressedAirWave = false;
  let deathGateBurst = false;

  for (const g of unlockedGates) {
    const e = g.effects;
    normalAttackDmgPct += e.normalAttackDmgPct ?? 0;
    skillCooldownReductionPct += e.skillCooldownReductionPct ?? 0;
    moveSpeedPct += e.moveSpeedPct ?? 0;
    attackSpeedPct += e.attackSpeedPct ?? 0;
    skillDmgPct += e.skillDmgPct ?? 0;
    critRateBonus += e.critRateBonus ?? 0;
    knockupChance = Math.max(knockupChance, e.knockupChance ?? 0);
    if (e.afterimageTrail) afterimageTrail = true;
    if (e.bodyShakeAura) bodyShakeAura = true;
    if (e.enhancedSkills) enhancedSkills = true;
    aoeDmgPct += e.aoeDmgPct ?? 0;
    if (e.compressedAirWave) compressedAirWave = true;
    if (e.deathGateBurst) deathGateBurst = true;
  }

  return {
    unlockedGates,
    highestGate,
    normalAttackDmgPct,
    skillCooldownReductionPct: Math.min(0.45, skillCooldownReductionPct),
    moveSpeedPct,
    attackSpeedPct,
    skillDmgPct,
    critRateBonus,
    knockupChance,
    afterimageTrail,
    bodyShakeAura,
    enhancedSkills,
    aoeDmgPct,
    compressedAirWave,
    deathGateBurst,
  };
}

export function getHeroScaledStats(heroId: string, level: number, stars: number) {
  const cfg = getHeroById(heroId);
  const lvlMult = 1 + (level - 1) * 0.08;
  const starMult = 1 + (stars - 1) * 0.16;
  const totalMult = lvlMult * starMult;

  return {
    maxHp: Math.round(cfg.stats.maxHp * totalMult),
    attack: Math.round(cfg.stats.attack * totalMult),
    attackSpeed: cfg.stats.attackSpeed,
    attackRange: cfg.stats.attackRange,
    moveSpeed: cfg.stats.moveSpeed,
    critRate: cfg.stats.critRate + (stars - 1) * 0.015,
    critMultiplier: cfg.stats.critMultiplier,
    armor: cfg.stats.armor + Math.floor((level - 1) / 3) + (stars - 1),
  };
}

export function computeTotalPlayerBonuses(save: SaveDataV2): ComputedPlayerBonuses {
  const totals: Record<StatKey, number> = {
    attack: 0,
    maxHp: 0,
    critRate: 0,
    attackSpeed: 0,
    moveSpeed: 0,
    goldBonus: 0,
    expBonus: 0,
    armor: 0,
  };

  // 1. Main Hero level/star bonus above base stats
  const mainId = save.squad.mainHeroId;
  const mainCfg = getHeroById(mainId);
  const mainProg = save.heroes[mainId] ?? { unlocked: true, level: 1, stars: 1, shards: 0 };
  const scaled = getHeroScaledStats(mainId, mainProg.level, mainProg.stars);

  totals.attack += scaled.attack - mainCfg.stats.attack;
  totals.maxHp += scaled.maxHp - mainCfg.stats.maxHp;
  totals.critRate += scaled.critRate - mainCfg.stats.critRate;
  totals.armor += scaled.armor - mainCfg.stats.armor;

  // 1b. Main Hero Out-of-Battle Passive Gates (Level 1 unlocked by default on unlock, higher tiers via Star-Up!)
  const mainPassives = computeHeroPassives(mainId, mainProg.stars, mainProg.unlocked);
  totals.moveSpeed += mainPassives.moveSpeedPct;
  totals.attackSpeed += mainPassives.attackSpeedPct;
  totals.critRate += mainPassives.critRateBonus;

  // 2. Support Heroes (up to 2) aura bonuses
  for (const supId of save.squad.supportHeroIds.slice(0, 2)) {
    const supCfg = HEROES.find((h) => h.id === supId);
    const supProg = save.heroes[supId];
    if (!supCfg || !supProg?.unlocked) continue;
    const starScale = 1 + (supProg.stars - 1) * 0.2;
    for (const [k, v] of Object.entries(supCfg.supportBonus)) {
      const key = k as StatKey;
      totals[key] += (v ?? 0) * starScale;
    }
  }

  // 3. Equipped 6-slot Gear
  for (const uid of Object.values(save.equipped)) {
    if (!uid) continue;
    const item = save.inventory.find((eq) => eq.uid === uid);
    if (!item) continue;
    const eqStats = getEquipmentTotalStats(item);
    for (const [k, v] of Object.entries(eqStats)) {
      const key = k as StatKey;
      totals[key] += v ?? 0;
    }
  }

  // 4. Permanent Meta Tree upgrades
  for (const upg of META_UPGRADES) {
    const lvl = save.metaUpgrades[upg.id] ?? 0;
    if (lvl <= 0) continue;
    totals[upg.statKey] += upg.valuePerLevel * lvl;
  }

  // 4b. Active Pet passive bonuses (Phase 4)
  if (save.pets?.activePetId) {
    const pet = getPetById(save.pets.activePetId);
    if (pet && save.pets.unlockedIds.includes(pet.id)) {
      for (const [k, v] of Object.entries(pet.passiveBonus)) {
        const key = k as StatKey;
        totals[key] += v ?? 0;
      }
    }
  }

  // 4c. Base Hub permanent bonuses (Phase 4)
  if (save.baseHub?.levels) {
    for (const b of BASE_HUB_BUILDINGS) {
      const lvl = save.baseHub.levels[b.id] ?? 0;
      if (lvl <= 0) continue;
      if (b.effects.attackPerLevel) totals.attack += b.effects.attackPerLevel * lvl;
      if (b.effects.maxHpPerLevel) totals.maxHp += b.effects.maxHpPerLevel * lvl;
      if (b.effects.goldBonusPctPerLevel) totals.goldBonus += b.effects.goldBonusPctPerLevel * lvl;
      if (b.effects.expBonusPctPerLevel) totals.expBonus += b.effects.expBonusPctPerLevel * lvl;
    }
  }

  // 5. Squad Elemental Resonance bonuses (Phase 3)
  const resonance = computeSquadResonance(save);
  totals.critRate += resonance.critRateBonus;
  totals.goldBonus += resonance.roundGoldBonusPct;

  const finalAtk = (mainCfg.stats.attack + totals.attack) * (1 + resonance.attackBonusPct);
  const finalHp = (mainCfg.stats.maxHp + totals.maxHp) * (1 + resonance.hpBonusPct);
  const finalCrit = mainCfg.stats.critRate + totals.critRate;
  const powerScore = Math.round(
    finalAtk * 5.2 +
      finalHp * 0.85 +
      finalCrit * 420 +
      totals.attackSpeed * 260 +
      totals.armor * 14,
  );

  return {
    attack: Math.round(totals.attack + (mainCfg.stats.attack + totals.attack) * resonance.attackBonusPct),
    maxHp: Math.round(totals.maxHp + (mainCfg.stats.maxHp + totals.maxHp) * resonance.hpBonusPct),
    attackSpeedBonus: totals.attackSpeed,
    moveSpeedBonus: totals.moveSpeed,
    critRateBonus: totals.critRate,
    armor: Math.round(totals.armor),
    goldBonus: totals.goldBonus,
    expBonus: totals.expBonus,
    elementalDmgBonus: resonance.attackBonusPct,
    resonanceLabel: resonance.label,
    powerScore,
  };
}
