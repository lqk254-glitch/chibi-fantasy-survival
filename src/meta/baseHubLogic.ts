import { BASE_HUB_BUILDINGS } from '../data';
import type { BaseHubBuildingConfig, BaseHubCombatPerks } from '../core/types';
import type { SaveDataV2 } from '../save/saveManager';

export function getBaseHubUpgradeCost(
  cfg: BaseHubBuildingConfig,
  currentLevel: number,
): { gold: number; coreElement: 'fire' | 'ice' | 'lightning'; coreAmount: number } {
  return {
    gold: cfg.baseGoldCost + currentLevel * cfg.goldCostStep,
    coreElement: cfg.coreElement,
    // Lv.0 -> Lv.1 needs 0 cores so players can start upgrading right away with Gold; Lv.1+ uses Elemental Cores!
    coreAmount: currentLevel === 0 ? 0 : cfg.coreCostPerLevel * currentLevel,
  };
}

export function computeBaseHubCombatPerks(save: SaveDataV2): BaseHubCombatPerks {
  const levels = save.baseHub.levels;
  const vaultLvl = levels.gold_vault ?? 0;
  const genLvl = levels.mana_generator ?? 0;
  const workshopLvl = levels.mine_workshop ?? 0;

  const vaultCfg = BASE_HUB_BUILDINGS.find((b) => b.id === 'gold_vault');
  const genCfg = BASE_HUB_BUILDINGS.find((b) => b.id === 'mana_generator');

  // Base starting gold is strictly 8 coins; upgrading Kho Vàng Phép beyond Lv.1 adds +1 coin/level!
  const startingBattleGoldBonus =
    Math.max(0, vaultLvl - 1) * (vaultCfg?.effects.startingBattleGoldPerLevel ?? 1);
  const mainHallHpBonus = genLvl * (genCfg?.effects.mainHallHpPerLevel ?? 80);

  return {
    startingBattleGoldBonus,
    mainHallHpBonus,
    startingSlot1Building: workshopLvl >= 1 ? save.baseHub.startingSlot1Building : null,
  };
}

/**
 * Pure 100% offline idle patrol stash calculated from elapsed wall-clock minutes (capped at 12 hours).
 */
export function computePatrolPendingRewards(
  save: SaveDataV2,
  nowMs = Date.now(),
): { minutes: number; gold: number; forgeStones: number; goldPerHour: number } {
  const vaultLvl = Math.max(1, save.baseHub.levels.gold_vault ?? 1);
  const vaultCfg = BASE_HUB_BUILDINGS.find((b) => b.id === 'gold_vault');
  const goldPerHour = 60 + vaultLvl * (vaultCfg?.effects.patrolGoldPerHourPerLevel ?? 90);

  const elapsedMs = Math.max(0, nowMs - save.baseHub.lastClaimAt);
  const minutes = Math.min(12 * 60, Math.floor(elapsedMs / 60000));
  const gold = Math.floor((minutes / 60) * goldPerHour);
  const forgeStones = Math.floor(minutes / 20);

  return { minutes, gold, forgeStones, goldPerHour };
}
