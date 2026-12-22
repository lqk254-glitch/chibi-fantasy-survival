import type { ElementId } from '../core/types';

export interface ElementalDungeonConfig {
  id: string;
  name: string;
  element: ElementId;
  recommendedCounter: ElementId;
  icon: string;
  unlockCondition: {
    type: 'clear_stage';
    stageId: string;
    label: string;
  };
  roundCount: number;
  enemyPool: string[];
  bossId: string;
  rewards: {
    metaGold: number;
    forgeStones: number;
    skillShards: number;
    elementalCore: {
      element: ElementId;
      amount: number;
    };
  };
}
