import type { ElementId, Rarity } from '../core/types';

export interface ShowcaseTheme {
  gradient: string;
  haloColor: string;
  shadowColor: string;
  magicRingColor: string;
  sparkleColor: string;
  rimGlow: string;
  rarityLabel: string;
  rarityBg: string;
  rarityBorder: string;
  rarityText: string;
  elementBg: string;
}

export function getHeroShowcaseTheme(rarity: Rarity, element: ElementId): ShowcaseTheme {
  // Prioritize iconic Kaito warm golden-amber theme for Physical / Epic,
  // and consistent element/rarity color palettes for all heroes.
  if (rarity === 'mythic' || element === 'dark') {
    return {
      gradient: 'radial-gradient(circle at 50% 45%, #F3E5F5 0%, #CE93D8 34%, #8E24AA 78%, #4A148C 100%)',
      haloColor: 'rgba(243, 229, 245, 0.5)',
      shadowColor: 'rgba(60, 12, 92, 0.38)',
      magicRingColor: 'rgba(234, 200, 255, 0.45)',
      sparkleColor: '#FCE4EC',
      rimGlow: 'rgba(234, 180, 255, 0.72)',
      rarityLabel: 'Thần Thoại',
      rarityBg: 'linear-gradient(180deg, #E040FB 0%, #8E24AA 100%)',
      rarityBorder: '#F3E5F5',
      rarityText: '#FFFFFF',
      elementBg: 'linear-gradient(180deg, #BA68C8 0%, #6A1B9A 100%)',
    };
  }

  if (rarity === 'legendary' || element === 'fire') {
    return {
      gradient: 'radial-gradient(circle at 50% 45%, #FFE0B2 0%, #FF8A65 36%, #E53935 78%, #B71C1C 100%)',
      haloColor: 'rgba(255, 224, 178, 0.5)',
      shadowColor: 'rgba(120, 20, 16, 0.38)',
      magicRingColor: 'rgba(255, 224, 178, 0.45)',
      sparkleColor: '#FFF3E0',
      rimGlow: 'rgba(255, 195, 130, 0.72)',
      rarityLabel: 'Huyền Thoại',
      rarityBg: 'linear-gradient(180deg, #FF7043 0%, #D32F2F 100%)',
      rarityBorder: '#FFCCBC',
      rarityText: '#FFFFFF',
      elementBg: 'linear-gradient(180deg, #FF8A65 0%, #D84315 100%)',
    };
  }

  if (element === 'ice') {
    return {
      gradient: 'radial-gradient(circle at 50% 45%, #E1F5FE 0%, #81D4FA 36%, #0288D1 78%, #01579B 100%)',
      haloColor: 'rgba(225, 245, 254, 0.55)',
      shadowColor: 'rgba(6, 54, 96, 0.35)',
      magicRingColor: 'rgba(225, 245, 254, 0.48)',
      sparkleColor: '#E1F5FE',
      rimGlow: 'rgba(179, 229, 252, 0.78)',
      rarityLabel: rarity === 'epic' ? 'Sử Thi' : 'Hiếm',
      rarityBg:
        rarity === 'epic'
          ? 'linear-gradient(180deg, #FFB74D 0%, #F57C00 100%)'
          : 'linear-gradient(180deg, #4FC3F7 0%, #0288D1 100%)',
      rarityBorder: '#E1F5FE',
      rarityText: '#FFFFFF',
      elementBg: 'linear-gradient(180deg, #4FC3F7 0%, #0277BD 100%)',
    };
  }

  if (element === 'wind') {
    return {
      gradient: 'radial-gradient(circle at 50% 45%, #E8F5E9 0%, #A5D6A7 36%, #43A047 78%, #1B5E20 100%)',
      haloColor: 'rgba(232, 245, 233, 0.52)',
      shadowColor: 'rgba(20, 74, 30, 0.35)',
      magicRingColor: 'rgba(220, 255, 224, 0.45)',
      sparkleColor: '#F1F8E9',
      rimGlow: 'rgba(185, 246, 202, 0.75)',
      rarityLabel: rarity === 'epic' ? 'Sử Thi' : 'Hiếm',
      rarityBg:
        rarity === 'epic'
          ? 'linear-gradient(180deg, #FFB74D 0%, #F57C00 100%)'
          : 'linear-gradient(180deg, #4FC3F7 0%, #0288D1 100%)',
      rarityBorder: '#E8F5E9',
      rarityText: '#FFFFFF',
      elementBg: 'linear-gradient(180deg, #66BB6A 0%, #2E7D32 100%)',
    };
  }

  // Default Epic / Physical / Light: Kaito Warm Golden-Amber Spotlight!
  return {
    gradient: 'radial-gradient(circle at 50% 45%, #FFE082 0%, #FFD54F 30%, #F57C00 78%, #E65100 100%)',
    haloColor: 'rgba(255, 248, 204, 0.52)',
    shadowColor: 'rgba(122, 52, 8, 0.36)',
    magicRingColor: 'rgba(255, 242, 176, 0.44)',
    sparkleColor: '#FFF8D6',
    rimGlow: 'rgba(255, 232, 150, 0.76)',
    rarityLabel: rarity === 'epic' ? 'Sử Thi' : rarity === 'rare' ? 'Hiếm' : 'Thường',
    rarityBg: 'linear-gradient(180deg, #FFB74D 0%, #F57C00 100%)',
    rarityBorder: '#FFE0B2',
    rarityText: '#FFFFFF',
    elementBg: 'linear-gradient(180deg, #FFA726 0%, #E65100 100%)',
  };
}
