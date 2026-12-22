export type ElementId =
  | 'fire'
  | 'ice'
  | 'lightning'
  | 'wind'
  | 'light'
  | 'dark'
  | 'physical';

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';

export type EquipmentSlot =
  | 'weapon'
  | 'helmet'
  | 'armor'
  | 'gloves'
  | 'boots'
  | 'accessory';

export type StatKey =
  | 'attack'
  | 'maxHp'
  | 'critRate'
  | 'attackSpeed'
  | 'moveSpeed'
  | 'goldBonus'
  | 'expBonus'
  | 'armor';

export interface ElementPalette {
  primary: string;
  secondary: string;
  accent: string;
  glow: string;
  outline: string;
}

export interface ElementConfig {
  id: ElementId;
  name: string;
  icon: string;
  strongAgainst: ElementId[];
  weakAgainst: ElementId[];
  palette: ElementPalette;
}

export interface HeroStats {
  maxHp: number;
  attack: number;
  attackSpeed: number;
  attackRange: number;
  moveSpeed: number;
  critRate: number;
  critMultiplier: number;
  armor: number;
}

export interface HeroAppearance {
  skinColor: string;
  hairColor: string;
  hairStyle: 'twintails' | 'bob' | 'ponytail' | 'spiky';
  eyeColor: string;
  outfitPrimary: string;
  outfitSecondary: string;
  armorTrim: string;
  capeColor: string;
  bootColor: string;
  hatType: 'tiara' | 'witch' | 'crown' | 'ribbon' | 'none';
  weaponBladeColor: string;
  weaponGlowColor: string;
  outlineColor: string;
}

export interface HeroSkillMeta {
  name: string;
  icon: string;
  description: string;
  cooldown?: number;
}

export interface HeroStarMilestone {
  star: number;
  icon: string;
  description: string;
  dmgBonusPct?: number;
}

export interface HeroPassiveEffects {
  normalAttackDmgPct?: number;
  skillCooldownReductionPct?: number;
  moveSpeedPct?: number;
  attackSpeedPct?: number;
  skillDmgPct?: number;
  critRateBonus?: number;
  knockupChance?: number;
  afterimageTrail?: boolean;
  bodyShakeAura?: boolean;
  enhancedSkills?: boolean;
  aoeDmgPct?: number;
  compressedAirWave?: boolean;
  deathGateBurst?: boolean;
}

export interface HeroPassiveGate {
  level: number;
  unlockStar: number;
  name: string;
  icon: string;
  description: string;
  visualLabel: string;
  auraColor: string;
  spritePath?: string;
  effects: HeroPassiveEffects;
}

export interface HeroConfig {
  id: string;
  name: string;
  title: string;
  element: ElementId;
  elementIconOverride?: string;
  rarity: Rarity;
  weaponName: string;
  weaponType: 'sword' | 'staff' | 'greatsword' | 'bell' | 'gloves';
  attackStyle: 'melee_arc' | 'ranged_frost' | 'melee_fire' | 'ranged_heal' | 'melee_flurry';
  signatureSkill: string;
  linkedSkill: HeroSkillMeta;
  cbSkill: HeroSkillMeta;
  tkSkill: HeroSkillMeta;
  starMilestones: HeroStarMilestone[];
  passives?: HeroPassiveGate[];
  maxStars?: number;
  supportAuraText: string;
  supportBonus: Partial<Record<StatKey, number>>;
  unlockedByDefault: boolean;
  unlockShardCost?: number;
  modelPath: string | null;
  spritePath?: string | null;
  spriteAnims?: {
    idle: string[];
    run: string[];
    attack: string[];
    ultimate: string[];
  };
  stats: HeroStats;
  appearance: HeroAppearance;
}

export interface EnemyAppearance {
  bodyColor: string;
  bellyColor: string;
  accentColor: string;
  eyeColor: string;
  outlineColor: string;
}

export interface BossAbilityConfig {
  slamCooldown: number;
  slamTelegraphSeconds: number;
  slamRadius: number;
  slamDamageMultiplier: number;
}

export interface EnemyConfig {
  id: string;
  name: string;
  title?: string;
  archetype:
    | 'slime'
    | 'wolf'
    | 'mushroom'
    | 'golem'
    | 'imp'
    | 'puglin'
    | 'spider'
    | 'wasp'
    | 'frog'
    | 'goblin'
    | 'slime_boss'
    | 'wolf_boss'
    | 'golem_boss';
  element: ElementId;
  isBoss: boolean;
  modelPath?: string | null;
  spritePath?: string | null;
  skinTexturePath?: string | null;
  useSharedHumanoidAnims?: boolean;
  scale: number;
  radius: number;
  stats: {
    maxHp: number;
    attack: number;
    moveSpeed: number;
    expDrop: number;
    battleGoldDrop: number;
  };
  bossAbilities?: BossAbilityConfig;
  appearance: EnemyAppearance;
}

export interface SkillLevelData {
  count?: number;
  damage?: number;
  radius?: number;
  speed?: number;
  cooldown?: number;
  aoeRadius?: number;
  chains?: number;
  range?: number;
  tickInterval?: number;
  slow?: number;
  damageReduction?: number;
  attackSpeedBonus?: number;
  moveSpeedBonus?: number;
  damageBonus?: number;
  rangeBonus?: number;
  critRateBonus?: number;
  maxHpBonus?: number;
  instantHeal?: number;
  hpRegen?: number;
  expBonus?: number;
  battleGoldBonus?: number;
}

export interface SkillConfig {
  id: string;
  name: string;
  category: 'active' | 'passive';
  element: ElementId;
  icon: string;
  heroOnly?: string;
  maxLevel: number;
  evolutionName: string;
  description: string;
  levelDescriptions: string[];
  levels: SkillLevelData[];
}

export type BuildingTypeId = 'main_hall' | 'gold_mine' | 'magic_tower' | 'chibi_barracks';

export interface BuildingLevelConfig {
  cost: number;
  hp: number;
  incomePerRound?: number;
  heroAtkBonus?: number;
  heroHpBonus?: number;
  damage?: number;
  attackRange?: number;
  attackCooldown?: number;
  unitCount?: number;
  unitAttack?: number;
  unitHp?: number;
}

export interface BuildingConfig {
  id: BuildingTypeId;
  name: string;
  icon: string;
  description: string;
  accentColor: string;
  placeable: boolean;
  maxLevel: number;
  levels: BuildingLevelConfig[];
}

export interface RoundSubWave {
  delay: number;
  enemies: Array<{ id: string; count: number }>;
}

export interface RoundConfig {
  round: number;
  name: string;
  isBossRound: boolean;
  hpScale: number;
  atkScale: number;
  bonusIncome: number;
  subWaves: RoundSubWave[];
}

export interface StageThemePalette {
  skyColor: string;
  grassA: string;
  grassB: string;
  grassTuft: string;
  ringColor: string;
  treeColors: string[];
  stoneColor: string;
}

export interface StageConfig {
  id: string;
  chapter: number;
  name: string;
  subtitle: string;
  theme: 'pastel_meadow' | 'pastel_forest' | 'pastel_ruins';
  palette: StageThemePalette;
  arenaRadius: number;
  roundCount: number;
  baseRoundIncome: number;
  battleGoldToMetaRate: number;
  clearBonusGold: number;
  clearBonusGems: number;
  recommendedPower: number;
  rounds: RoundConfig[];
}

export interface EquipmentTemplate {
  id: string;
  name: string;
  slot: EquipmentSlot;
  icon: string;
  mainStatKey: StatKey;
  baseMainValue: number;
}

export interface EquipmentInstance {
  uid: string;
  templateId: string;
  name: string;
  slot: EquipmentSlot;
  icon: string;
  rarity: Rarity;
  itemLevel: number;
  enhanceLevel: number; // 0..20
  mainStat: { key: StatKey; value: number };
  subStats: Array<{ key: StatKey; value: number }>;
}

export interface MetaUpgradeConfig {
  id: string;
  name: string;
  icon: string;
  statKey: StatKey;
  description: string;
  maxLevel: number;
  baseCost: number;
  costStep: number;
  valuePerLevel: number;
  isPercent: boolean;
}

export interface DevSettings {
  godMode: boolean;
  oneHitBoss: boolean;
  useGlbModels: boolean;
  gameSpeed: 1 | 2 | 4;
  bonusAttack: number;
  bonusMaxHp: number;
  bonusMoveSpeed: number;
}

export interface ActiveSkillState {
  id: string;
  level: number;
}

export interface BuildingSlotSnapshot {
  slotIndex: number; // 0 = main_hall center, 1..6 = outer pads
  buildingId: BuildingTypeId | null;
  level: number;
  hp: number;
  maxHp: number;
}

export interface RoundIncomeBreakdown {
  roundCleared: number;
  baseIncome: number;
  mainHallBonus: number;
  goldMineBonus: number;
  roundBonus: number;
  totalIncome: number;
}

export interface CombatHudSnapshot {
  hp: number;
  maxHp: number;
  level: number;
  exp: number;
  expToNext: number;
  round: number;
  totalRounds: number;
  roundName: string;
  isBossRound: boolean;
  enemiesRemaining: number;
  kills: number;
  battleGold: number;
  totalBattleGoldEarned: number;
  projectedNextIncome: number;
  skills: ActiveSkillState[];
  buildings: BuildingSlotSnapshot[];
  buildingDiscount: number;
  isDungeon: boolean;
  dungeonElement?: ElementId;
  lastRoundIncome: RoundIncomeBreakdown | null;
  boss: {
    name: string;
    title?: string;
    hp: number;
    maxHp: number;
  } | null;
  bossBannerVisible: boolean;
  activeGateBadge?: {
    name: string;
    icon: string;
    level: number;
    auraColor: string;
    burstActive?: boolean;
  } | null;
  status: 'playing' | 'prep' | 'levelup' | 'paused' | 'victory' | 'defeat';
  fps: number;
}

export interface RunSummary {
  victory: boolean;
  isDungeon?: boolean;
  stageId: string;
  stageName: string;
  heroId: string;
  roundsCleared: number;
  totalRounds: number;
  levelReached: number;
  kills: number;
  totalBattleGold: number;
  metaGoldConverted: number;
  clearBonusGold: number;
  clearBonusGems: number;
  rewardForgeStones?: number;
  rewardSkillShards?: number;
  rewardElementalCore?: { element: ElementId; amount: number } | null;
  rewardEquipment: EquipmentInstance | null;
  skillsPicked: ActiveSkillState[];
}

export interface SkillDraftOption {
  skill: SkillConfig;
  currentLevel: number;
  nextLevel: number;
  isNew: boolean;
  nextDescription: string;
}

export interface ComputedPlayerBonuses {
  attack: number;
  maxHp: number;
  attackSpeedBonus: number;
  moveSpeedBonus: number;
  critRateBonus: number;
  armor: number;
  goldBonus: number;
  expBonus: number;
  elementalDmgBonus: number;
  resonanceLabel: string | null;
  powerScore: number;
}

export interface PetConfig {
  id: string;
  name: string;
  archetype: 'star_slime' | 'ember_dragon' | 'frost_owl' | 'cloud_fox';
  rarity: Rarity;
  element: ElementId;
  icon: string;
  description: string;
  skillName: string;
  skillCooldown: number;
  attackRatio: number;
  chillSlow?: number;
  healHeroPct?: number;
  passiveBonus: Partial<Record<StatKey, number>>;
  unlockCost: {
    gold: number;
    gems: number;
    core?: { element: 'fire' | 'ice' | 'lightning'; amount: number };
  };
  palette: {
    body: string;
    accent: string;
    glow: string;
    outline: string;
  };
}

export interface BaseHubBuildingConfig {
  id: 'gold_vault' | 'mana_generator' | 'mine_workshop' | 'training_hall';
  name: string;
  icon: string;
  description: string;
  maxLevel: number;
  baseGoldCost: number;
  goldCostStep: number;
  coreElement: 'fire' | 'ice' | 'lightning';
  coreCostPerLevel: number;
  effects: {
    patrolGoldPerHourPerLevel?: number;
    startingBattleGoldPerLevel?: number;
    attackPerLevel?: number;
    mainHallHpPerLevel?: number;
    goldBonusPctPerLevel?: number;
    unlockStartingBuildingAtLevel?: number;
    maxHpPerLevel?: number;
    expBonusPctPerLevel?: number;
  };
}

export interface BaseHubCombatPerks {
  startingBattleGoldBonus: number;
  mainHallHpBonus: number;
  startingSlot1Building: BuildingTypeId | null;
}
