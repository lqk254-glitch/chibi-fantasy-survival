import { DUNGEONS, STAGES } from '../data';
import type { RoundConfig, StageConfig } from '../core/types';
import type { ElementalDungeonConfig } from './dungeonTypes';

export function getDungeonById(id: string): ElementalDungeonConfig | null {
  return DUNGEONS.find((d) => d.id === id) ?? null;
}

/**
 * Converts an Elemental Dungeon config from dungeons.json into a full playable StageConfig
 * with themed arena colors, escalating rounds, and a final Elemental Boss Round!
 */
export function buildStageFromDungeon(dungeon: ElementalDungeonConfig): StageConfig {
  const baseStage =
    dungeon.element === 'fire'
      ? STAGES[2]
      : dungeon.element === 'ice'
        ? STAGES[1]
        : STAGES[0];

  const rounds: RoundConfig[] = [];
  for (let r = 1; r <= dungeon.roundCount; r++) {
    const isBoss = r === dungeon.roundCount;
    const scaleBase = dungeon.element === 'lightning' ? 1.55 : dungeon.element === 'ice' ? 1.25 : 1.05;
    const hpScale = isBoss ? scaleBase : Number((scaleBase + (r - 1) * 0.16).toFixed(2));
    const atkScale = isBoss ? scaleBase : Number((scaleBase + (r - 1) * 0.1).toFixed(2));

    if (isBoss) {
      rounds.push({
        round: r,
        name: `Boss ${dungeon.name}`,
        isBossRound: true,
        hpScale,
        atkScale,
        bonusIncome: 3,
        subWaves: [
          {
            delay: 0.5,
            enemies: [
              { id: dungeon.bossId, count: 1 },
              { id: dungeon.enemyPool[0], count: 4 },
            ],
          },
          {
            delay: 5.5,
            enemies: [{ id: dungeon.enemyPool[dungeon.enemyPool.length - 1], count: 4 }],
          },
        ],
      });
    } else {
      const e1 = dungeon.enemyPool[0];
      const e2 = dungeon.enemyPool[1 % dungeon.enemyPool.length];
      rounds.push({
        round: r,
        name: `${dungeon.name} • Đợt ${r}`,
        isBossRound: false,
        hpScale,
        atkScale,
        bonusIncome: r >= 3 ? 2 : 1,
        subWaves: [
          { delay: 0.4, enemies: [{ id: e1, count: 4 + r }, { id: e2, count: 2 + r }] },
          { delay: 4.0, enemies: [{ id: e1, count: 3 + r }, { id: e2, count: 3 + r }] },
        ],
      });
    }
  }

  return {
    id: dungeon.id,
    chapter: baseStage.chapter,
    name: dungeon.name,
    subtitle: `Dungeon Nguyên Tố • ${dungeon.roundCount} Round`,
    theme: baseStage.theme,
    palette: baseStage.palette,
    arenaRadius: 22,
    roundCount: dungeon.roundCount,
    baseRoundIncome: 4,
    battleGoldToMetaRate: 4.0,
    clearBonusGold: dungeon.rewards.metaGold,
    clearBonusGems: 25,
    recommendedPower: dungeon.element === 'fire' ? 260 : dungeon.element === 'ice' ? 420 : 600,
    rounds,
  };
}
