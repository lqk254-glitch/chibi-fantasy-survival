import { SKILLS, getSkillById } from '../data';
import type { ActiveSkillState, SkillDraftOption, SkillLevelData } from '../core/types';

export const MAX_SKILL_SLOTS = 6;

export interface AggregatedPassiveBonuses {
  attackSpeedBonus: number;
  moveSpeedBonus: number;
  damageBonus: number;
  rangeBonus: number;
  critRateBonus: number;
  maxHpBonus: number;
  hpRegen: number;
  expBonus: number;
  battleGoldBonus: number;
  damageReduction: number;
}

export function getSkillLevelData(skillId: string, level: number): SkillLevelData | null {
  if (level <= 0) return null;
  const cfg = getSkillById(skillId);
  const idx = Math.min(cfg.levels.length - 1, Math.max(0, level - 1));
  return cfg.levels[idx];
}

export function computePassiveBonuses(equipped: ActiveSkillState[]): AggregatedPassiveBonuses {
  const result: AggregatedPassiveBonuses = {
    attackSpeedBonus: 0,
    moveSpeedBonus: 0,
    damageBonus: 0,
    rangeBonus: 0,
    critRateBonus: 0,
    maxHpBonus: 0,
    hpRegen: 0,
    expBonus: 0,
    battleGoldBonus: 0,
    damageReduction: 0,
  };

  for (const s of equipped) {
    const data = getSkillLevelData(s.id, s.level);
    if (!data) continue;
    result.attackSpeedBonus += data.attackSpeedBonus ?? 0;
    result.moveSpeedBonus += data.moveSpeedBonus ?? 0;
    result.damageBonus += data.damageBonus ?? 0;
    result.rangeBonus += data.rangeBonus ?? 0;
    result.critRateBonus += data.critRateBonus ?? 0;
    result.maxHpBonus += data.maxHpBonus ?? 0;
    result.hpRegen += data.hpRegen ?? 0;
    result.expBonus += data.expBonus ?? 0;
    result.battleGoldBonus += data.battleGoldBonus ?? 0;
    result.damageReduction += data.damageReduction ?? 0;
  }

  result.damageReduction = Math.min(0.65, result.damageReduction);
  return result;
}

export function generateSkillDraftOptions(
  equipped: ActiveSkillState[],
  count = 3,
  heroId?: string,
): SkillDraftOption[] {
  const levelMap = new Map<string, number>();
  for (const s of equipped) {
    levelMap.set(s.id, s.level);
  }

  const slotsFull = equipped.length >= MAX_SKILL_SLOTS;

  const candidates = SKILLS.filter((skill) => {
    if (skill.heroOnly && skill.heroOnly !== heroId) return false;
    const cur = levelMap.get(skill.id) ?? 0;
    if (cur >= skill.maxLevel) return false;
    if (cur === 0 && slotsFull) return false;
    return true;
  });

  // Prioritize Hero signature skills (e.g., Kaito's 3 Taijutsu skills!) so players regularly evolve them to Lv6
  const signaturePool = candidates.filter((s) => s.heroOnly && s.heroOnly === heroId);
  const genericPool = candidates.filter((s) => !s.heroOnly);

  const shuffle = <T,>(arr: T[]) => {
    const out = [...arr];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };

  const sShuf = shuffle(signaturePool);
  const gShuf = shuffle(genericPool);
  // Guarantee at least 1-2 hero signature skills in each draft whenever available!
  const picked = [...sShuf.slice(0, Math.min(2, sShuf.length)), ...gShuf];
  if (picked.length < count) {
    for (const extra of sShuf.slice(2)) picked.push(extra);
  }

  return picked.slice(0, count).map((skill) => {
    const currentLevel = levelMap.get(skill.id) ?? 0;
    const nextLevel = currentLevel + 1;
    const nextDescription =
      skill.levelDescriptions[nextLevel - 1] ?? skill.description;
    return {
      skill,
      currentLevel,
      nextLevel,
      isNew: currentLevel === 0,
      nextDescription,
    };
  });
}
