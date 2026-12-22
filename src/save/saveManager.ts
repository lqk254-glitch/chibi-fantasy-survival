import { HEROES, PETS, SKILLS, STAGES } from '../data';
import { createEquipmentInstance } from '../equipment/equipmentManager';
import type { BuildingTypeId, EquipmentInstance, EquipmentSlot, RunSummary } from '../core/types';

export const SAVE_VERSION = 2;
const LOCAL_STORAGE_KEY = 'chibi_fantasy_survival_save_v2';
const LEGACY_V1_KEY = 'chibi_fantasy_survival_save_v1';
const IDB_NAME = 'ChibiFantasySurvivalDB';
const IDB_STORE = 'saves';
const IDB_KEY = 'primary_v2';

export interface HeroProgress {
  unlocked: boolean;
  level: number;
  stars: number;
  shards: number;
}

export interface SkillCodexProgress {
  tier: number; // 1=Siêu Việt, 2=Tinh Anh, 3=Sử Thi, 4=Huyền Thoại, 5=Thần Thoại
  stars: number; // 0..5
  shards: number;
}

export interface SaveDataV2 {
  version: number;
  updatedAt: number;
  selectedStageId: string;
  currencies: {
    gold: number;
    gems: number;
    heroShards: number;
    skillShards: number;
    forgeStones: number;
    elementalCores: {
      fire: number;
      ice: number;
      lightning: number;
    };
  };
  heroes: Record<string, HeroProgress>;
  skillCodex: Record<string, SkillCodexProgress>;
  squad: {
    mainHeroId: string;
    supportHeroIds: string[];
  };
  inventory: EquipmentInstance[];
  equipped: Record<EquipmentSlot, string | null>;
  metaUpgrades: Record<string, number>;
  pets: {
    unlockedIds: string[];
    activePetId: string | null;
  };
  baseHub: {
    levels: Record<string, number>;
    startingSlot1Building: BuildingTypeId | null;
    lastClaimAt: number;
  };
  gachaPity: {
    hero: number;
    equipment: number;
    skillFundExp: number;
  };
  unlockedStages: string[];
  clearedStages: string[];
  settings: {
    sfxMuted: boolean;
  };
  stats: {
    totalRuns: number;
    totalVictories: number;
    totalKills: number;
    highestRound: number;
    highestLevel: number;
  };
  bestiarySeen: string[];
  bestiaryClaimed: string[];
  recentRuns: Array<{
    timestamp: number;
    victory: boolean;
    stageId: string;
    roundsCleared: number;
    kills: number;
    metaGoldEarned: number;
    levelReached: number;
  }>;
}

export type SaveDataV1 = SaveDataV2;

export function createDefaultSave(): SaveDataV2 {
  const heroes: Record<string, HeroProgress> = {};
  for (const h of HEROES) {
    heroes[h.id] = {
      unlocked: h.unlockedByDefault,
      level: 1,
      stars: 1,
      shards: 0,
    };
  }

  const skillCodex: Record<string, SkillCodexProgress> = {};
  for (const s of SKILLS) {
    skillCodex[s.id] = {
      tier: 1,
      stars: 1,
      shards: 20,
    };
  }

  const starterWeapon = createEquipmentInstance('rare', 'weapon', 1);
  const starterHelmet = createEquipmentInstance('common', 'helmet', 1);

  return {
    version: SAVE_VERSION,
    updatedAt: Date.now(),
    selectedStageId: STAGES[0].id,
    currencies: {
      gold: 350,
      gems: 240,
      heroShards: 15,
      skillShards: 40,
      forgeStones: 16,
      elementalCores: {
        fire: 0,
        ice: 0,
        lightning: 0,
      },
    },
    heroes,
    skillCodex,
    squad: {
      mainHeroId: 'aria_starblade',
      supportHeroIds: [],
    },
    inventory: [starterWeapon, starterHelmet],
    equipped: {
      weapon: starterWeapon.uid,
      helmet: starterHelmet.uid,
      armor: null,
      gloves: null,
      boots: null,
      accessory: null,
    },
    metaUpgrades: {},
    pets: {
      unlockedIds: [PETS[0].id],
      activePetId: PETS[0].id,
    },
    baseHub: {
      levels: {
        gold_vault: 1,
        mana_generator: 0,
        mine_workshop: 0,
        training_hall: 0,
      },
      startingSlot1Building: null,
      lastClaimAt: Date.now() - 1000 * 60 * 35, // Give new players a small welcome patrol stash!
    },
    gachaPity: {
      hero: 0,
      equipment: 0,
      skillFundExp: 40,
    },
    unlockedStages: [STAGES[0].id],
    clearedStages: [],
    settings: {
      sfxMuted: false,
    },
    stats: {
      totalRuns: 0,
      totalVictories: 0,
      totalKills: 0,
      highestRound: 0,
      highestLevel: 1,
    },
    bestiarySeen: [],
    bestiaryClaimed: [],
    recentRuns: [],
  };
}

function migrateSave(raw: unknown): SaveDataV2 {
  const base = createDefaultSave();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;

  // Migrate from v1 save cleanly
  const rawCurrencies = (obj.currencies ?? {}) as Partial<SaveDataV2['currencies']>;
  const rawStats = (obj.stats ?? {}) as Partial<SaveDataV2['stats']>;

  const mergedHeroes: Record<string, HeroProgress> = { ...base.heroes };
  if (obj.heroes && typeof obj.heroes === 'object') {
    for (const [id, val] of Object.entries(obj.heroes as Record<string, Partial<HeroProgress>>)) {
      if (mergedHeroes[id]) {
        mergedHeroes[id] = {
          ...mergedHeroes[id],
          ...val,
        };
      }
    }
  } else if (Array.isArray(obj.unlockedHeroes)) {
    for (const id of obj.unlockedHeroes as string[]) {
      if (mergedHeroes[id]) mergedHeroes[id].unlocked = true;
    }
  }

  const rawSquad = (obj.squad ?? {}) as Partial<SaveDataV2['squad']>;
  const mainHeroId =
    typeof rawSquad.mainHeroId === 'string' && mergedHeroes[rawSquad.mainHeroId]?.unlocked
      ? rawSquad.mainHeroId
      : 'aria_starblade';
  const supportHeroIds = Array.isArray(rawSquad.supportHeroIds)
    ? (rawSquad.supportHeroIds as string[])
        .filter((id) => id !== mainHeroId && mergedHeroes[id]?.unlocked)
        .slice(0, 2)
    : [];

  const inventory = Array.isArray(obj.inventory)
    ? (obj.inventory as EquipmentInstance[])
    : base.inventory;
  const equipped =
    obj.equipped && typeof obj.equipped === 'object'
      ? { ...base.equipped, ...(obj.equipped as Partial<SaveDataV2['equipped']>) }
      : base.equipped;

  const unlockedStages =
    Array.isArray(obj.unlockedStages) && (obj.unlockedStages as string[]).length > 0
      ? (obj.unlockedStages as string[])
      : base.unlockedStages;

  const mergedCodex: Record<string, SkillCodexProgress> = { ...base.skillCodex };
  if (obj.skillCodex && typeof obj.skillCodex === 'object') {
    for (const [id, val] of Object.entries(
      obj.skillCodex as Record<string, Partial<SkillCodexProgress>>,
    )) {
      if (mergedCodex[id]) {
        mergedCodex[id] = { ...mergedCodex[id], ...val };
      }
    }
  }

  return {
    ...base,
    version: SAVE_VERSION,
    updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : Date.now(),
    selectedStageId:
      typeof obj.selectedStageId === 'string' && STAGES.some((s) => s.id === obj.selectedStageId)
        ? obj.selectedStageId
        : base.selectedStageId,
    currencies: {
      ...base.currencies,
      ...rawCurrencies,
      elementalCores: {
        ...base.currencies.elementalCores,
        ...(rawCurrencies.elementalCores ?? {}),
      },
    },
    heroes: mergedHeroes,
    skillCodex: mergedCodex,
    squad: {
      mainHeroId,
      supportHeroIds,
    },
    inventory,
    equipped,
    metaUpgrades:
      obj.metaUpgrades && typeof obj.metaUpgrades === 'object'
        ? (obj.metaUpgrades as Record<string, number>)
        : {},
    pets:
      obj.pets && typeof obj.pets === 'object'
        ? {
            unlockedIds: Array.isArray((obj.pets as Partial<SaveDataV2['pets']>).unlockedIds)
              ? ((obj.pets as Partial<SaveDataV2['pets']>).unlockedIds as string[])
              : base.pets.unlockedIds,
            activePetId:
              typeof (obj.pets as Partial<SaveDataV2['pets']>).activePetId === 'string'
                ? ((obj.pets as Partial<SaveDataV2['pets']>).activePetId as string)
                : base.pets.activePetId,
          }
        : base.pets,
    baseHub:
      obj.baseHub && typeof obj.baseHub === 'object'
        ? {
            levels: {
              ...base.baseHub.levels,
              ...((obj.baseHub as Partial<SaveDataV2['baseHub']>).levels ?? {}),
            },
            startingSlot1Building:
              (obj.baseHub as Partial<SaveDataV2['baseHub']>).startingSlot1Building ?? null,
            lastClaimAt:
              typeof (obj.baseHub as Partial<SaveDataV2['baseHub']>).lastClaimAt === 'number'
                ? ((obj.baseHub as Partial<SaveDataV2['baseHub']>).lastClaimAt as number)
                : base.baseHub.lastClaimAt,
          }
        : base.baseHub,
    gachaPity:
      obj.gachaPity && typeof obj.gachaPity === 'object'
        ? { ...base.gachaPity, ...(obj.gachaPity as Partial<SaveDataV2['gachaPity']>) }
        : base.gachaPity,
    unlockedStages,
    clearedStages: Array.isArray(obj.clearedStages) ? (obj.clearedStages as string[]) : [],
    settings:
      obj.settings && typeof obj.settings === 'object'
        ? { ...base.settings, ...(obj.settings as Partial<SaveDataV2['settings']>) }
        : base.settings,
    stats: {
      ...base.stats,
      ...rawStats,
    },
    bestiarySeen: Array.isArray(obj.bestiarySeen) ? (obj.bestiarySeen as string[]) : [],
    bestiaryClaimed: Array.isArray(obj.bestiaryClaimed) ? (obj.bestiaryClaimed as string[]) : [],
    recentRuns: Array.isArray(obj.recentRuns)
      ? (obj.recentRuns as SaveDataV2['recentRuns']).slice(0, 12)
      : [],
  };
}

function openDB(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(IDB_NAME, 2);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readFromIDB(): Promise<SaveDataV2 | null> {
  const db = await openDB();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(IDB_KEY);
      req.onsuccess = () => {
        db.close();
        resolve(req.result ? migrateSave(req.result) : null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function writeToIDB(data: SaveDataV2): Promise<void> {
  const db = await openDB();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(data, IDB_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

function readFromLocalStorage(): SaveDataV2 | null {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY) ?? localStorage.getItem(LEGACY_V1_KEY);
    if (!raw) return null;
    return migrateSave(JSON.parse(raw));
  } catch {
    return null;
  }
}

function writeToLocalStorage(data: SaveDataV2): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota errors
  }
}

export class SaveManager {
  private current: SaveDataV2 = createDefaultSave();
  private listeners = new Set<(save: SaveDataV2) => void>();

  async init(): Promise<SaveDataV2> {
    const [idbSave, lsSave] = await Promise.all([
      readFromIDB(),
      Promise.resolve(readFromLocalStorage()),
    ]);

    if (idbSave && lsSave) {
      this.current = idbSave.updatedAt >= lsSave.updatedAt ? idbSave : lsSave;
    } else if (idbSave) {
      this.current = idbSave;
    } else if (lsSave) {
      this.current = lsSave;
    } else {
      this.current = createDefaultSave();
    }

    await this.persist();
    return this.current;
  }

  getSave(): SaveDataV2 {
    return this.current;
  }

  subscribe(listener: (save: SaveDataV2) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    for (const fn of this.listeners) {
      fn(this.current);
    }
  }

  async update(mutator: (draft: SaveDataV2) => void): Promise<SaveDataV2> {
    const copy: SaveDataV2 = JSON.parse(JSON.stringify(this.current));
    mutator(copy);
    copy.updatedAt = Date.now();
    this.current = copy;
    await this.persist();
    this.emit();
    return this.current;
  }

  async recordRunResult(summary: RunSummary, seenEnemyIds: string[]): Promise<SaveDataV2> {
    return this.update((draft) => {
      const totalMetaGold = summary.metaGoldConverted + summary.clearBonusGold;
      draft.currencies.gold += totalMetaGold;

      if (summary.victory) {
        draft.currencies.gems += summary.clearBonusGems;
        draft.currencies.forgeStones += summary.rewardForgeStones ?? 5;
        if (summary.rewardSkillShards) {
          draft.currencies.skillShards += summary.rewardSkillShards;
        }
        if (summary.rewardElementalCore) {
          const el = summary.rewardElementalCore.element;
          if (el === 'fire' || el === 'ice' || el === 'lightning') {
            draft.currencies.elementalCores[el] += summary.rewardElementalCore.amount;
          }
        }
        if (!summary.isDungeon) {
          if (!draft.clearedStages.includes(summary.stageId)) {
            draft.clearedStages.push(summary.stageId);
          }
          // Unlock next chapter automatically
          const idx = STAGES.findIndex((s) => s.id === summary.stageId);
          if (idx >= 0 && idx + 1 < STAGES.length) {
            const nextId = STAGES[idx + 1].id;
            if (!draft.unlockedStages.includes(nextId)) {
              draft.unlockedStages.push(nextId);
            }
          }
        }
        if (summary.rewardEquipment) {
          draft.inventory.unshift(summary.rewardEquipment);
        }
        draft.stats.totalVictories += 1;
      }

      draft.stats.totalRuns += 1;
      draft.stats.totalKills += summary.kills;
      draft.stats.highestRound = Math.max(draft.stats.highestRound, summary.roundsCleared);
      draft.stats.highestLevel = Math.max(draft.stats.highestLevel, summary.levelReached);

      for (const enemyId of seenEnemyIds) {
        if (!draft.bestiarySeen.includes(enemyId)) {
          draft.bestiarySeen.push(enemyId);
        }
      }

      draft.recentRuns.unshift({
        timestamp: Date.now(),
        victory: summary.victory,
        stageId: summary.stageId,
        roundsCleared: summary.roundsCleared,
        kills: summary.kills,
        metaGoldEarned: totalMetaGold,
        levelReached: summary.levelReached,
      });
      draft.recentRuns = draft.recentRuns.slice(0, 12);
    });
  }

  exportJSON(): string {
    return JSON.stringify(this.current, null, 2);
  }

  async importJSON(jsonText: string): Promise<SaveDataV2> {
    const parsed = JSON.parse(jsonText);
    const migrated = migrateSave(parsed);
    migrated.updatedAt = Date.now();
    this.current = migrated;
    await this.persist();
    this.emit();
    return this.current;
  }

  async reset(): Promise<SaveDataV2> {
    this.current = createDefaultSave();
    await this.persist();
    this.emit();
    return this.current;
  }

  private async persist(): Promise<void> {
    writeToLocalStorage(this.current);
    await writeToIDB(this.current);
  }
}

export const saveManager = new SaveManager();
