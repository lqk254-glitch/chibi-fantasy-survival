import { ELEMENTS, ELEMENT_MULTIPLIERS, getHeroById } from '../data';
import type { ElementId } from '../core/types';
import type { SaveDataV2 } from '../save/saveManager';

export interface SquadResonanceResult {
  id: string | null;
  label: string | null;
  description: string | null;
  attackBonusPct: number;
  hpBonusPct: number;
  critRateBonus: number;
  roundGoldBonusPct: number;
}

export function getElementalMultiplier(attacker: ElementId, defender: ElementId): number {
  const atkCfg = ELEMENTS[attacker];
  if (!atkCfg) return ELEMENT_MULTIPLIERS.neutral;
  if (atkCfg.strongAgainst.includes(defender)) return ELEMENT_MULTIPLIERS.strong;
  if (atkCfg.weakAgainst.includes(defender)) return ELEMENT_MULTIPLIERS.weak;
  return ELEMENT_MULTIPLIERS.neutral;
}

export function computeSquadResonance(save: SaveDataV2): SquadResonanceResult {
  const heroIds = [save.squad.mainHeroId, ...save.squad.supportHeroIds.slice(0, 2)];
  const counts = new Map<ElementId, number>();

  for (const id of heroIds) {
    const hero = getHeroById(id);
    counts.set(hero.element, (counts.get(hero.element) ?? 0) + 1);
  }

  let maxSame = 0;
  let dominantElement: ElementId | null = null;
  for (const [el, cnt] of counts.entries()) {
    if (cnt > maxSame) {
      maxSame = cnt;
      dominantElement = el;
    }
  }

  if (maxSame >= 3 && dominantElement) {
    return {
      id: 'same_element_3',
      label: `Cộng Hưởng 3 ${ELEMENTS[dominantElement].icon} ${ELEMENTS[dominantElement].name}`,
      description: '+22% ST Nguyên Tố & +8% Chí Mạng',
      attackBonusPct: 0.22,
      hpBonusPct: 0,
      critRateBonus: 0.08,
      roundGoldBonusPct: 0,
    };
  }

  if (maxSame === 2 && dominantElement) {
    return {
      id: 'same_element_2',
      label: `Cộng Hưởng 2 ${ELEMENTS[dominantElement].icon} ${ELEMENTS[dominantElement].name}`,
      description: '+10% ST Nguyên Tố',
      attackBonusPct: 0.1,
      hpBonusPct: 0,
      critRateBonus: 0,
      roundGoldBonusPct: 0,
    };
  }

  if (heroIds.length >= 3 && counts.size >= 3) {
    return {
      id: 'trinity_diverse',
      label: 'Đa Nguyên Tố (3 Hệ)',
      description: '+12% HP tối đa & +10% Vàng cuối Round',
      attackBonusPct: 0,
      hpBonusPct: 0.12,
      critRateBonus: 0,
      roundGoldBonusPct: 0.1,
    };
  }

  return {
    id: null,
    label: null,
    description: null,
    attackBonusPct: 0,
    hpBonusPct: 0,
    critRateBonus: 0,
    roundGoldBonusPct: 0,
  };
}
