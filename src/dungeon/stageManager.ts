import { STAGES, getStageById } from '../data';
import type { RoundConfig, StageConfig } from '../core/types';

export function getAllStages(): StageConfig[] {
  return STAGES;
}

export function getStage(stageId: string): StageConfig {
  return getStageById(stageId);
}

export function getRoundConfig(stage: StageConfig, roundNumber: number): RoundConfig {
  const found = stage.rounds.find((r) => r.round === roundNumber);
  return found ?? stage.rounds[stage.rounds.length - 1];
}
