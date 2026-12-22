import elementsJson from './elements.json';
import heroesJson from './heroes.json';
import enemiesJson from './enemies.json';
import skillsJson from './skills.json';
import stagesJson from './stages.json';
import buildingsJson from './buildings.json';
import equipmentJson from './equipment.json';
import metaUpgradesJson from './metaUpgrades.json';
import dungeonsJson from './dungeons.json';
import petsJson from './pets.json';
import baseHubJson from './baseHub.json';
import type {
  BaseHubBuildingConfig,
  BuildingConfig,
  BuildingTypeId,
  ElementConfig,
  ElementId,
  EnemyConfig,
  EquipmentTemplate,
  HeroConfig,
  MetaUpgradeConfig,
  PetConfig,
  SkillConfig,
  StageConfig,
} from '../core/types';
import type { ElementalDungeonConfig } from '../dungeon/dungeonTypes';

export const ELEMENTS = elementsJson.elements as Record<ElementId, ElementConfig>;
export const ELEMENT_MULTIPLIERS = elementsJson.multipliers as {
  strong: number;
  neutral: number;
  weak: number;
};
export const ELEMENT_RESONANCES = elementsJson.resonances;
export const HEROES = heroesJson as HeroConfig[];
export const ENEMIES = enemiesJson as EnemyConfig[];
export const SKILLS = skillsJson as SkillConfig[];
export const STAGES = stagesJson as StageConfig[];
export const BUILDINGS = buildingsJson as BuildingConfig[];
export const EQUIPMENT_TEMPLATES = equipmentJson as EquipmentTemplate[];
export const META_UPGRADES = metaUpgradesJson as MetaUpgradeConfig[];
export const DUNGEONS = dungeonsJson as ElementalDungeonConfig[];
export const PETS = petsJson as PetConfig[];
export const BASE_HUB_BUILDINGS = baseHubJson as BaseHubBuildingConfig[];

export function getHeroById(id: string): HeroConfig {
  return HEROES.find((h) => h.id === id) ?? HEROES[0];
}

export function getEnemyById(id: string): EnemyConfig {
  const found = ENEMIES.find((e) => e.id === id);
  if (!found) {
    throw new Error(`Enemy not found: ${id}`);
  }
  return found;
}

export function getSkillById(id: string): SkillConfig {
  const found = SKILLS.find((s) => s.id === id);
  if (!found) {
    throw new Error(`Skill not found: ${id}`);
  }
  return found;
}

export function getStageById(id: string): StageConfig {
  return STAGES.find((s) => s.id === id) ?? STAGES[0];
}

export function getBuildingById(id: BuildingTypeId): BuildingConfig {
  const found = BUILDINGS.find((b) => b.id === id);
  if (!found) {
    throw new Error(`Building not found: ${id}`);
  }
  return found;
}

export function getPetById(id: string): PetConfig | null {
  return PETS.find((p) => p.id === id) ?? null;
}

export function getBaseHubBuildingById(id: BaseHubBuildingConfig['id']): BaseHubBuildingConfig {
  const found = BASE_HUB_BUILDINGS.find((b) => b.id === id);
  if (!found) {
    throw new Error(`Base hub building not found: ${id}`);
  }
  return found;
}
