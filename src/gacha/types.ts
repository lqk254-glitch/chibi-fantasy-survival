// Phase 2 Gacha system scaffold (in-game currency banners + pity + hero shard conversion)
export interface GachaBannerConfig {
  id: string;
  name: string;
  currency: 'gold' | 'gems';
  costSingle: number;
  costTen: number;
  pityLimit: number;
}

export const PHASE2_GACHA_PLACEHOLDER: GachaBannerConfig[] = [];
