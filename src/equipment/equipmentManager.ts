import { EQUIPMENT_TEMPLATES } from '../data';
import type { EquipmentInstance, EquipmentSlot, Rarity, StatKey } from '../core/types';

export const EQUIPMENT_SLOTS: Array<{ id: EquipmentSlot; label: string; icon: string }> = [
  { id: 'weapon', label: 'Vũ Khí', icon: '⚔️' },
  { id: 'helmet', label: 'Mũ', icon: '👑' },
  { id: 'armor', label: 'Giáp', icon: '🛡️' },
  { id: 'gloves', label: 'Găng', icon: '🧤' },
  { id: 'boots', label: 'Giày', icon: '👢' },
  { id: 'accessory', label: 'Phụ Kiện', icon: '🍀' },
];

export const RARITY_INFO: Record<
  Rarity,
  {
    label: string;
    color: string;
    bg: string;
    border: string;
    statMult: number;
    subStatCount: number;
    dismantleGold: number;
    dismantleStones: number;
  }
> = {
  common: {
    label: 'Thường',
    color: '#6b7280',
    bg: '#f3f4f6',
    border: '#d1d5db',
    statMult: 1.0,
    subStatCount: 1,
    dismantleGold: 30,
    dismantleStones: 2,
  },
  rare: {
    label: 'Hiếm',
    color: '#2563eb',
    bg: '#e0f2fe',
    border: '#7dd3fc',
    statMult: 1.45,
    subStatCount: 2,
    dismantleGold: 65,
    dismantleStones: 5,
  },
  epic: {
    label: 'Sử Thi',
    color: '#7c3aed',
    bg: '#f3e8ff',
    border: '#c4b5fd',
    statMult: 2.05,
    subStatCount: 3,
    dismantleGold: 140,
    dismantleStones: 12,
  },
  legendary: {
    label: 'Huyền Thoại',
    color: '#d97706',
    bg: '#fef3c7',
    border: '#fcd34d',
    statMult: 2.85,
    subStatCount: 4,
    dismantleGold: 300,
    dismantleStones: 25,
  },
  mythic: {
    label: 'Thần Thoại',
    color: '#db2777',
    bg: '#fce7f3',
    border: '#f472b6',
    statMult: 3.9,
    subStatCount: 4,
    dismantleGold: 600,
    dismantleStones: 50,
  },
};

export const STAT_META: Record<StatKey, { label: string; isPercent: boolean }> = {
  attack: { label: 'Công', isPercent: false },
  maxHp: { label: 'HP tối đa', isPercent: false },
  critRate: { label: 'Chí mạng', isPercent: true },
  attackSpeed: { label: 'Tốc đánh', isPercent: true },
  moveSpeed: { label: 'Tốc chạy', isPercent: true },
  goldBonus: { label: 'Vàng nhận', isPercent: true },
  expBonus: { label: 'EXP nhận', isPercent: true },
  armor: { label: 'Giáp', isPercent: false },
};

const SUB_STAT_POOL: Array<{ key: StatKey; base: number }> = [
  { key: 'attack', base: 4 },
  { key: 'maxHp', base: 18 },
  { key: 'critRate', base: 0.015 },
  { key: 'attackSpeed', base: 0.025 },
  { key: 'moveSpeed', base: 0.02 },
  { key: 'goldBonus', base: 0.04 },
  { key: 'expBonus', base: 0.04 },
  { key: 'armor', base: 1 },
];

export function formatStatValue(key: StatKey, value: number): string {
  const meta = STAT_META[key];
  if (meta.isPercent) {
    return `${(value * 100).toFixed(1)}%`;
  }
  return `${Math.round(value)}`;
}

export function formatStatLine(key: StatKey, value: number): string {
  const sign = value >= 0 ? '+' : '';
  return `${STAT_META[key].label} ${sign}${formatStatValue(key, value)}`;
}

export function rollRarity(minRarity?: Rarity): Rarity {
  const roll = Math.random();
  let result: Rarity;
  if (roll < 0.02) result = 'mythic';
  else if (roll < 0.1) result = 'legendary';
  else if (roll < 0.3) result = 'epic';
  else if (roll < 0.65) result = 'rare';
  else result = 'common';

  const order: Rarity[] = ['common', 'rare', 'epic', 'legendary', 'mythic'];
  if (minRarity && order.indexOf(result) < order.indexOf(minRarity)) {
    return minRarity;
  }
  return result;
}

export function createEquipmentInstance(
  forcedRarity?: Rarity,
  forcedSlot?: EquipmentSlot,
  itemLevel = 1,
): EquipmentInstance {
  const pool = forcedSlot
    ? EQUIPMENT_TEMPLATES.filter((t) => t.slot === forcedSlot)
    : EQUIPMENT_TEMPLATES;
  const tpl = pool[Math.floor(Math.random() * pool.length)] ?? EQUIPMENT_TEMPLATES[0];
  const rarity = forcedRarity ?? rollRarity();
  const rInfo = RARITY_INFO[rarity];

  const levelMult = 1 + (itemLevel - 1) * 0.18;
  const variance = 0.92 + Math.random() * 0.18;
  const rawMain = tpl.baseMainValue * rInfo.statMult * levelMult * variance;
  const mainVal = STAT_META[tpl.mainStatKey].isPercent
    ? Number(rawMain.toFixed(3))
    : Math.max(1, Math.round(rawMain));

  // Roll distinct sub-stats
  const availableSubs = SUB_STAT_POOL.filter((s) => s.key !== tpl.mainStatKey);
  for (let i = availableSubs.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [availableSubs[i], availableSubs[j]] = [availableSubs[j], availableSubs[i]];
  }

  const subStats = availableSubs.slice(0, rInfo.subStatCount).map((sub) => {
    const val = sub.base * (0.75 + rInfo.statMult * 0.45) * (0.85 + Math.random() * 0.3);
    return {
      key: sub.key,
      value: STAT_META[sub.key].isPercent ? Number(val.toFixed(3)) : Math.max(1, Math.round(val)),
    };
  });

  return {
    uid: `eq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    templateId: tpl.id,
    name: tpl.name,
    slot: tpl.slot,
    icon: tpl.icon,
    rarity,
    itemLevel,
    enhanceLevel: 0,
    mainStat: { key: tpl.mainStatKey, value: mainVal },
    subStats,
  };
}

export function getEnhancedMainStatValue(item: EquipmentInstance): number {
  const mult = 1 + item.enhanceLevel * 0.12;
  const raw = item.mainStat.value * mult;
  return STAT_META[item.mainStat.key].isPercent
    ? Number(raw.toFixed(3))
    : Math.round(raw);
}

export function getEquipmentTotalStats(item: EquipmentInstance): Partial<Record<StatKey, number>> {
  const out: Partial<Record<StatKey, number>> = {};
  const mainVal = getEnhancedMainStatValue(item);
  out[item.mainStat.key] = (out[item.mainStat.key] ?? 0) + mainVal;
  for (const sub of item.subStats) {
    out[sub.key] = (out[sub.key] ?? 0) + sub.value;
  }
  return out;
}

export function getEnhanceCost(item: EquipmentInstance): { gold: number; stones: number } {
  const next = item.enhanceLevel + 1;
  const rarityFactor = RARITY_INFO[item.rarity].statMult;
  return {
    gold: Math.round((35 + next * 28) * Math.sqrt(rarityFactor)),
    stones: Math.max(1, Math.floor(1 + next * 0.65)),
  };
}

export function getDismantleRewards(item: EquipmentInstance): { gold: number; stones: number } {
  const r = RARITY_INFO[item.rarity];
  return {
    gold: r.dismantleGold + item.enhanceLevel * 20,
    stones: r.dismantleStones + Math.floor(item.enhanceLevel * 0.8),
  };
}

export function compareEquipmentStats(
  candidate: EquipmentInstance,
  current: EquipmentInstance | null,
): Array<{ key: StatKey; candidateVal: number; delta: number }> {
  const candStats = getEquipmentTotalStats(candidate);
  const curStats = current ? getEquipmentTotalStats(current) : {};
  const keys = new Set<StatKey>([
    ...(Object.keys(candStats) as StatKey[]),
    ...(Object.keys(curStats) as StatKey[]),
  ]);
  return Array.from(keys).map((key) => {
    const cVal = candStats[key] ?? 0;
    const oldVal = curStats[key] ?? 0;
    return {
      key,
      candidateVal: cVal,
      delta: cVal - oldVal,
    };
  });
}
