import { HEROES } from '../data';
import { createEquipmentInstance, rollRarity } from '../equipment/equipmentManager';
import type { EquipmentInstance, HeroConfig, Rarity } from '../core/types';
import type { SaveDataV2 } from '../save/saveManager';

export interface HeroGachaPullResult {
  type: 'hero' | 'hero_shards';
  hero: HeroConfig;
  rarity: Rarity;
  shardsGained: number;
  isNewHero: boolean;
}

export interface EquipmentGachaPullResult {
  item: EquipmentInstance;
}

export const HERO_BANNER_COST = {
  singleGems: 80,
  tenGems: 720,
  pityLimit: 20,
};

export const GEAR_BANNER_COST = {
  singleGold: 120,
  tenGold: 1080,
  singleGems: 40,
  pityLimit: 15,
};

export function performHeroGacha(
  draft: SaveDataV2,
  count: 1 | 10,
): HeroGachaPullResult[] {
  const cost = count === 10 ? HERO_BANNER_COST.tenGems : HERO_BANNER_COST.singleGems;
  if (draft.currencies.gems < cost) {
    throw new Error('Không đủ Kim Cương!');
  }
  draft.currencies.gems -= cost;

  const results: HeroGachaPullResult[] = [];
  for (let i = 0; i < count; i++) {
    draft.gachaPity.hero += 1;
    const isPity = draft.gachaPity.hero >= HERO_BANNER_COST.pityLimit;
    const roll = Math.random();

    let picked: HeroConfig;
    if (isPity || roll < 0.14) {
      // Guaranteed Legendary or Epic hero
      draft.gachaPity.hero = 0;
      const highPool = HEROES.filter((h) => h.rarity === 'legendary' || h.rarity === 'epic');
      picked = highPool[Math.floor(Math.random() * highPool.length)];
    } else if (roll < 0.45) {
      picked = HEROES[Math.floor(Math.random() * HEROES.length)];
    } else {
      // Shard bundle for a random hero
      const randomHero = HEROES[Math.floor(Math.random() * HEROES.length)];
      const shards = 8 + Math.floor(Math.random() * 8);
      if (!draft.heroes[randomHero.id]) {
        draft.heroes[randomHero.id] = { unlocked: false, level: 1, stars: 1, shards: 0 };
      }
      draft.heroes[randomHero.id].shards += shards;
      draft.currencies.heroShards += shards;
      results.push({
        type: 'hero_shards',
        hero: randomHero,
        rarity: 'rare',
        shardsGained: shards,
        isNewHero: false,
      });
      continue;
    }

    if (!draft.heroes[picked.id]) {
      draft.heroes[picked.id] = { unlocked: false, level: 1, stars: 1, shards: 0 };
    }
    const prog = draft.heroes[picked.id];
    if (!prog.unlocked) {
      prog.unlocked = true;
      results.push({
        type: 'hero',
        hero: picked,
        rarity: picked.rarity,
        shardsGained: 0,
        isNewHero: true,
      });
    } else {
      // Duplicate hero converts into star shards!
      const dupShards = picked.rarity === 'legendary' ? 40 : 25;
      prog.shards += dupShards;
      draft.currencies.heroShards += dupShards;
      results.push({
        type: 'hero',
        hero: picked,
        rarity: picked.rarity,
        shardsGained: dupShards,
        isNewHero: false,
      });
    }
  }

  return results;
}

export function performGearGacha(
  draft: SaveDataV2,
  count: 1 | 10,
): EquipmentGachaPullResult[] {
  const cost = count === 10 ? GEAR_BANNER_COST.tenGold : GEAR_BANNER_COST.singleGold;
  if (draft.currencies.gold < cost) {
    throw new Error('Không đủ Vàng!');
  }
  draft.currencies.gold -= cost;

  const results: EquipmentGachaPullResult[] = [];
  for (let i = 0; i < count; i++) {
    draft.gachaPity.equipment += 1;
    const isPity = draft.gachaPity.equipment >= GEAR_BANNER_COST.pityLimit;
    let rarity: Rarity;
    if (isPity) {
      draft.gachaPity.equipment = 0;
      rarity = Math.random() < 0.35 ? 'legendary' : 'epic';
    } else {
      rarity = rollRarity();
      if (rarity === 'epic' || rarity === 'legendary' || rarity === 'mythic') {
        draft.gachaPity.equipment = 0;
      }
    }

    const item = createEquipmentInstance(rarity, undefined, Math.max(1, draft.clearedStages.length + 1));
    draft.inventory.unshift(item);
    results.push({ item });
  }

  return results;
}
