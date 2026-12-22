import skillCodexJson from '../data/skillCodex.json';

export interface CodexQualityTier {
  tier: number;
  id: string;
  label: string;
  color: string;
  border: string;
  shardCost: number;
}

export interface SkillCodexEntry {
  starBonuses: string[];
  tierEffects: string[];
}

export interface SkillCodexDataset {
  starShardCosts: number[];
  qualityTiers: CodexQualityTier[];
  skills: Record<string, SkillCodexEntry>;
}

export const SKILL_CODEX_DATA = skillCodexJson as SkillCodexDataset;

export function getSkillCodexEntry(skillId: string): SkillCodexEntry | null {
  return SKILL_CODEX_DATA.skills[skillId] ?? null;
}
