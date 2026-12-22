import type { Rarity } from '../core/types';

export type EquipmentSlot =
  | 'weapon'
  | 'helmet'
  | 'armor'
  | 'gloves'
  | 'boots'
  | 'accessory';

export interface EquipmentItem {
  uid: string;
  templateId: string;
  name: string;
  slot: EquipmentSlot;
  rarity: Rarity;
  enhanceLevel: number;
  baseStats: Record<string, number>;
}

// Phase 2 will expand full inventory, +1..+20 enhancement, dismantling & forging.
export const EQUIPMENT_SLOTS: EquipmentSlot[] = [
  'weapon',
  'helmet',
  'armor',
  'gloves',
  'boots',
  'accessory',
];
