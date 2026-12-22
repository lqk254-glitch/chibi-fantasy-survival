import * as THREE from 'three';
import {
  ENEMIES,
  getBuildingById,
  getEnemyById,
  getHeroById,
  getPetById,
  getStageById,
} from '../data';
import { soundManager } from '../core/soundManager';
import { preloadEnemyGlbs } from './enemyGlbLoader';
import { preloadBuildingGlbs } from './buildingGlbLoader';
import { getRoundConfig } from '../dungeon/stageManager';
import { getElementalMultiplier } from '../meta/elements';
import { computeHeroPassives, type ComputedHeroPassives } from '../meta/playerStats';
import { getSkillCodexCombatMods } from '../skills/codexEffects';
import type { SkillCodexProgress } from '../save/saveManager';
import type { ElementalDungeonConfig } from '../dungeon/dungeonTypes';
import { buildPastelArena, type ArenaHandle } from '../core/arenaBuilder';
import { createOutlinedMesh, createToonMaterial } from '../core/toonMaterials';
import { loadHeroModel } from '../heroes/modelLoader';
import { buildMiniChibiSoldier, type ChibiRig } from '../heroes/chibiBuilder';
import { buildChibiPetMesh, type PetRig } from '../heroes/petBuilder';
import { buildEnemyMesh, type EnemyMeshRig } from './enemyBuilder';
import {
  buildBuildingMesh,
  buildEmptyPadMesh,
  type BuildingVisual,
} from './buildingBuilder';
import { createEquipmentInstance } from '../equipment/equipmentManager';
import { VfxSystem } from './vfxSystem';
import {
  computePassiveBonuses,
  generateSkillDraftOptions,
  getSkillLevelData,
} from '../skills/skillDraft';
import type {
  ActiveSkillState,
  BaseHubCombatPerks,
  BuildingSlotSnapshot,
  BuildingTypeId,
  CombatHudSnapshot,
  ComputedPlayerBonuses,
  DevSettings,
  ElementId,
  EnemyConfig,
  HeroConfig,
  PetConfig,
  RoundIncomeBreakdown,
  RunSummary,
  SkillDraftOption,
  StageConfig,
} from '../core/types';

interface EnemyEntity {
  uid: number;
  config: EnemyConfig;
  rig: EnemyMeshRig;
  pos: THREE.Vector3;
  hp: number;
  maxHp: number;
  attack: number;
  moveSpeed: number;
  hitFlashTimer: number;
  hitAnimTimer: number;
  attackAnimTimer: number;
  chillTimer: number;
  chillFactor: number;
  stunTimer: number;
  knockupTimer: number;
  burnTimer: number;
  burnTickTimer: number;
  burnDamage: number;
  knockback: THREE.Vector3;
  orbitHitCooldown: number;
  bossState: 'chase' | 'telegraph' | 'recover';
  bossTimer: number;
  bossSplitDone: boolean;
  bossDashVel: THREE.Vector3;
}

interface DyingEnemyEntity {
  rig: EnemyMeshRig;
  pos: THREE.Vector3;
  color: string;
  isBoss: boolean;
  timer: number;
}

interface ProjectileEntity {
  mesh: THREE.Group;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  damage: number;
  aoeRadius: number;
  color: string;
  element: ElementId;
  chillSlow?: number;
  burnDmg?: number;
  isEnemyProjectile?: boolean;
  age: number;
}

interface QueuedSubWave {
  triggerTime: number;
  enemies: Array<{ id: string; count: number }>;
  hpScale: number;
  atkScale: number;
}

interface BuildingSlotEntity {
  slotIndex: number;
  pos: THREE.Vector3;
  buildingId: BuildingTypeId | null;
  level: number;
  hp: number;
  maxHp: number;
  visual: THREE.Object3D;
  animatedPart?: THREE.Object3D;
  attackCooldown: number;
}

interface BarracksSoldier {
  slotIndex: number;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  attack: number;
  attackCooldown: number;
  phase: number;
}

interface SupportCompanion {
  config: HeroConfig;
  rig: ChibiRig;
  pos: THREE.Vector3;
  offsetAngle: number;
  attackCooldown: number;
}

export interface CombatCallbacks {
  onHudUpdate: (snapshot: CombatHudSnapshot) => void;
  onSkillDraft: (options: SkillDraftOption[], isReroll?: boolean) => void;
  onRunEnd: (summary: RunSummary, seenEnemyIds: string[]) => void;
  onBuildingSlotTapped?: (slotIndex: number) => void;
  onHeroCutIn?: (payload: { heroName: string; skillName: string; spritePath?: string | null; icon: string }) => void;
}

interface AfterimageGhost {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  maxAge: number;
}

export class CombatEngine {
  private container: HTMLElement;
  private callbacks: CombatCallbacks;
  private heroConfig: HeroConfig;
  private heroStars: number;
  private heroPassives: ComputedHeroPassives;
  private supportHeroIds: string[];
  private stageConfig: StageConfig;
  private dungeonConfig: ElementalDungeonConfig | null;
  private skillCodex: Record<string, SkillCodexProgress>;
  private metaBonuses: ComputedPlayerBonuses;
  private devSettings: DevSettings;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private dirLight: THREE.DirectionalLight;
  private arena: ArenaHandle;
  private vfx: VfxSystem;
  private raycaster = new THREE.Raycaster();

  private heroRig: ChibiRig | null = null;
  private heroAuraGroup: THREE.Group | null = null;
  private heroAuraMats: THREE.MeshBasicMaterial[] = [];
  private heroAuraOpacity = 0.42;
  private heroPos = new THREE.Vector3(0, 0, 5.2);
  private heroFacing = Math.PI; // Facing North toward oncoming top horde!
  private heroHp = 130;
  private heroMaxHp = 130;
  private heroHitFlash = 0;
  private heroInvulnTimer = 0;
  private heroAttackCooldown = 0;
  private heroAttackAnimTimer = 0;
  private heroUltAnimTimer = 0;
  private heroAttackCounter = 0;
  private heroUltCooldown = 4.5;
  private heroDeathTimer = 0;

  // Out-of-Battle Passive Gates Runtime State (Bát Môn Độn Giáp!)
  private deathGateBurstTimer = 0;
  private deathGateCooldown = 3.2; // Triggers first burst quickly at 8★ so players see Tử Môn in action!
  private gateParticleTimer = 0;
  private afterimageCooldown = 0;
  private afterimages: AfterimageGhost[] = [];
  private afterimageTex: THREE.Texture | null = null;

  // Kaito Taijutsu Skills (Konoha Whirlwind / Dynamic Entry / Leaf Rising Wind) & 4-Stage Morning Peacock!
  private whirlwindCooldown = 1.1;
  private dynamicEntryCooldown = 2.0;
  private risingWindCooldown = 2.6;
  private activeSkillAnim: {
    frames: string[];
    duration: number;
    elapsed: number;
    scale: number;
    offsetY: number;
  } | null = null;
  private morningPeacockSeq: {
    elapsed: number;
    stageTriggered: number; // 0..4
    targetPos: THREE.Vector3;
  } | null = null;

  private companions: SupportCompanion[] = [];

  // Phase 4: Active 3D Chibi Pet & Base Hub Combat Perks
  private petConfig: PetConfig | null = null;
  private petRig: PetRig | null = null;
  private petPos = new THREE.Vector3(1.1, 0, 5.8);
  private petCooldown = 1.2;
  private petAttackRecoil = 0;
  private baseHubPerks: BaseHubCombatPerks;

  // Progression & Round State (NO survival countdown!)
  private level = 1;
  private exp = 0;
  private expToNext = 55;
  private currentRound = 1;
  private roundsCleared = 0;
  private roundClock = 0;
  private pendingSubWaves: QueuedSubWave[] = [];
  private kills = 0;
  private battleGold = 8; // Starting pocket Battle Gold: 8 đồng!
  private totalBattleGoldEarned = 8;
  private lastRoundIncome: RoundIncomeBreakdown | null = null;

  // Buildings & Barracks Soldiers
  private buildingSlots: BuildingSlotEntity[] = [];
  private barracksSoldiers: BarracksSoldier[] = [];

  // Skills
  private skills: ActiveSkillState[] = [];
  private orbitGroup = new THREE.Group();
  private orbitBlades: THREE.Group[] = [];
  private orbitAngle = 0;
  private fireballCooldown = 0;
  private lightningCooldown = 0;
  private frostTickTimer = 0;
  private frostPulseCounter = 0;
  private frostRingMesh: THREE.Group | null = null;

  // Enemies & Projectiles
  private enemies: EnemyEntity[] = [];
  private dyingEnemies: DyingEnemyEntity[] = [];
  private nextEnemyUid = 1;
  private bossEntity: EnemyEntity | null = null;
  private bossBannerTimer = 0;
  private seenEnemyIds = new Set<string>();
  private projectiles: ProjectileEntity[] = [];

  // Input
  private joystickVec = new THREE.Vector2(0, 0);
  private keysPressed = new Set<string>();
  private autoMoveEnabled = false;

  // Loop
  private status: CombatHudSnapshot['status'] = 'playing';
  private statusBeforeLevelUp: CombatHudSnapshot['status'] = 'playing';
  private rafId = 0;
  private lastTime = 0;
  private hudEmitTimer = 0;
  private fpsSamples = 60;
  private animClock = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    heroId: string,
    heroStars: number,
    supportHeroIds: string[],
    stageId: string,
    metaBonuses: ComputedPlayerBonuses,
    devSettings: DevSettings,
    callbacks: CombatCallbacks,
    skillCodex: Record<string, SkillCodexProgress> = {},
    stageOverride?: StageConfig,
    dungeonConfig?: ElementalDungeonConfig | null,
    activePetId?: string | null,
    baseHubPerks?: BaseHubCombatPerks,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.heroConfig = getHeroById(heroId);
    this.heroStars = Math.max(1, heroStars);
    this.heroPassives = computeHeroPassives(heroId, this.heroStars, true);
    this.supportHeroIds = supportHeroIds.slice(0, 2);
    this.stageConfig = stageOverride ?? getStageById(stageId);
    this.dungeonConfig = dungeonConfig ?? null;
    this.skillCodex = skillCodex;
    this.metaBonuses = metaBonuses;
    this.devSettings = { ...devSettings };
    this.baseHubPerks = baseHubPerks ?? {
      startingBattleGoldBonus: 0,
      mainHallHpBonus: 0,
      startingSlot1Building: null,
    };
    this.petConfig = activePetId ? getPetById(activePetId) : null;

    if (this.baseHubPerks.startingBattleGoldBonus > 0) {
      this.battleGold += this.baseHubPerks.startingBattleGoldBonus;
      this.totalBattleGoldEarned += this.baseHubPerks.startingBattleGoldBonus;
    }

    // Apply Skill Codex Tier 3+ bonus on Hào Quang Kinh Nghiệm (start with bonus Lv.1 EXP!)
    const expCodex = getSkillCodexCombatMods(this.skillCodex, 'exp_aura');
    if (expCodex.startExpPct > 0) {
      this.exp = Math.round(this.expToNext * expCodex.startExpPct);
    }

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth || 390, container.clientHeight || 844);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    const skyBg =
      this.stageConfig.theme === 'pastel_forest'
        ? '#EAE4FF'
        : this.stageConfig.theme === 'pastel_ruins'
          ? '#FFF1DC'
          : '#E3F6FF';
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(skyBg);
    this.scene.fog = new THREE.Fog(skyBg, 38, 80);

    // 48-50° angled top-down portrait camera: clear view of hero face/hair/weapons + full meadow & base!
    const aspect = (container.clientWidth || 390) / (container.clientHeight || 844);
    this.camera = new THREE.PerspectiveCamera(45, aspect, 0.5, 145);
    this.camera.position.set(0, 22.8, 25.5);
    this.camera.lookAt(0, 0.9, 5.3);

    const hemi = new THREE.HemisphereLight('#FFFDF9', '#B8E8B5', 1.12);
    this.scene.add(hemi);

    this.dirLight = new THREE.DirectionalLight('#FFF1C8', 1.24);
    this.dirLight.position.set(11, 22, 13);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.dirLight.shadow.camera.near = 2;
    this.dirLight.shadow.camera.far = 62;
    const d = 24;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.dirLight.shadow.bias = -0.0008;
    this.scene.add(this.dirLight);
    this.scene.add(this.dirLight.target);

    const rimLight = new THREE.DirectionalLight('#FFE0F0', 0.62);
    rimLight.position.set(-10, 12, -12);
    this.scene.add(rimLight);

    this.arena = buildPastelArena(this.stageConfig);
    this.scene.add(this.arena.group);
    this.scene.add(this.orbitGroup);
    this.vfx = new VfxSystem(this.scene);

    // Preload CC0 Quaternius .glb monster & building models
    preloadEnemyGlbs(
      ENEMIES.map((e) => e.modelPath).filter((p): p is string => typeof p === 'string'),
    );
    preloadBuildingGlbs();

    // Initialize Nhà Chính (slot 0) + 6 surrounding buildable pads (slots 1..6)
    this.initBuildingSlots();

    this.heroMaxHp = this.getEffectiveMaxHp();
    this.heroHp = this.heroMaxHp;

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.addEventListener('pointerup', this.handleCanvasTap);

    void this.initHeroesAndStart();
  }

  /**
   * Fixed South Base Layout (Opposite the Top Horde Spawn Gate!):
   * - Slot 0: Nhà Chính anchored at bottom end (0, 0, +11.2)
   * - Slots 1..6: 6 fixed tactical pads framing the frontline & base flanks
   */
  private initBuildingSlots(): void {
    const mainCfg = getBuildingById('main_hall');
    const mainPos = new THREE.Vector3(0, 0, 11.6);
    const mainVisual = buildBuildingMesh('main_hall', 1, 0, this.devSettings.useGlbModels, true);
    mainVisual.root.position.copy(mainPos);
    this.scene.add(mainVisual.root);
    const mainStartHp = mainCfg.levels[0].hp + this.baseHubPerks.mainHallHpBonus;
    this.buildingSlots.push({
      slotIndex: 0,
      pos: mainPos,
      buildingId: 'main_hall',
      level: 1,
      hp: mainStartHp,
      maxHp: mainStartHp,
      visual: mainVisual.root,
      animatedPart: mainVisual.animatedPart,
      attackCooldown: 0,
    });

    const fixedPadCoords: Array<[number, number]> = [
      [-5.4, 0.6],  // Slot 1: Frontline Left
      [5.4, 0.6],   // Slot 2: Frontline Right
      [-5.6, 6.2],  // Slot 3: Mid-Left Flank
      [5.6, 6.2],   // Slot 4: Mid-Right Flank
      [-5.4, 11.8], // Slot 5: Rear-Left Base
      [5.4, 11.8],  // Slot 6: Rear-Right Base
    ];

    fixedPadCoords.forEach(([px, pz], i) => {
      const slotIndex = i + 1;
      const pos = new THREE.Vector3(px, 0, pz);
      const pad = buildEmptyPadMesh(slotIndex);
      pad.position.copy(pos);
      this.scene.add(pad);

      this.buildingSlots.push({
        slotIndex,
        pos,
        buildingId: null,
        level: 0,
        hp: 0,
        maxHp: 0,
        visual: pad,
        attackCooldown: 0,
      });
    });

    // Phase 4: Pre-deploy configured Base Hub starting structure on Slot 1 for free!
    if (this.baseHubPerks.startingSlot1Building) {
      const startBld = this.baseHubPerks.startingSlot1Building;
      const cfg = getBuildingById(startBld);
      const slot1 = this.buildingSlots.find((s) => s.slotIndex === 1);
      if (slot1 && cfg.placeable) {
        this.replaceSlotVisual(slot1, startBld, 1);
        if (startBld === 'chibi_barracks') {
          this.syncBarracksSoldiers(slot1);
        }
      }
    }
  }

  private async initHeroesAndStart(): Promise<void> {
    const rig = await loadHeroModel(this.heroConfig, this.devSettings.useGlbModels);
    if (this.disposed) return;
    this.heroRig = rig;
    rig.root.position.copy(this.heroPos);
    this.scene.add(rig.root);

    // Delicate slow-rotating pastel magic ring under Hero tinted by active Passive Gate aura!
    const gateColor = this.heroPassives.highestGate?.auraColor ?? '#FFE699';
    const auraGroup = new THREE.Group();
    const outerAuraMat = new THREE.MeshBasicMaterial({
      color: gateColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const innerAuraMat = new THREE.MeshBasicMaterial({
      color: this.heroPassives.highestGate ? gateColor : '#A7F3D0',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const outerRing = new THREE.Mesh(new THREE.RingGeometry(1.18, 1.32, 36), outerAuraMat);
    outerRing.rotation.x = -Math.PI / 2;
    const innerRing = new THREE.Mesh(new THREE.RingGeometry(0.86, 0.94, 6), innerAuraMat);
    innerRing.rotation.x = -Math.PI / 2;
    auraGroup.add(outerRing, innerRing);
    auraGroup.position.set(this.heroPos.x, 0.035, this.heroPos.z);
    this.scene.add(auraGroup);
    this.heroAuraGroup = auraGroup;
    this.heroAuraMats = [outerAuraMat, innerAuraMat];

    // Spawn up to 2 Support Heroes as miniature chibi allies!
    for (let i = 0; i < this.supportHeroIds.length; i++) {
      const supCfg = getHeroById(this.supportHeroIds[i]);
      const supRig = await loadHeroModel(supCfg, this.devSettings.useGlbModels);
      if (this.disposed) return;
      supRig.root.scale.setScalar(0.72);
      const ang = i === 0 ? -Math.PI * 0.65 : Math.PI * 0.65;
      const startPos = new THREE.Vector3(
        this.heroPos.x + Math.cos(ang) * 1.8,
        0,
        this.heroPos.z + Math.sin(ang) * 1.8,
      );
      supRig.root.position.copy(startPos);
      this.scene.add(supRig.root);
      this.companions.push({
        config: supCfg,
        rig: supRig,
        pos: startPos,
        offsetAngle: ang,
        attackCooldown: 0.6 + i * 0.4,
      });
    }

    // Spawn Active 3D Chibi Pet floating beside Hero!
    if (this.petConfig) {
      this.petRig = buildChibiPetMesh(this.petConfig);
      this.petPos.set(this.heroPos.x + 1.15, 0, this.heroPos.z + 0.7);
      this.petRig.root.position.copy(this.petPos);
      this.scene.add(this.petRig.root);
    }

    // Kaito starts Round 1 immediately equipped with Konoha Whirlwind Lv.1!
    if (this.heroConfig.id === 'kaito_monk') {
      this.skills.push({ id: 'konoha_whirlwind', level: 1 });
    }

    // Start Round 1 immediately
    this.startRound(1);

    this.lastTime = performance.now();
    this.emitHud();
    this.loop(this.lastTime);
  }

  // ==================== PUBLIC CONTROLS & DEV HOOKS ====================

  setJoystick(x: number, y: number): void {
    this.joystickVec.set(x, y);
  }

  setAutoMove(enabled: boolean): void {
    this.autoMoveEnabled = enabled;
  }

  rerollSkillDraft(): SkillDraftOption[] {
    const options = generateSkillDraftOptions(this.skills, 3, this.heroConfig.id);
    this.callbacks.onSkillDraft(options, true);
    return options;
  }

  devMaxKaitoSkills(): void {
    const kaitoIds = ['konoha_whirlwind', 'dynamic_entry', 'leaf_rising_wind'];
    for (const id of kaitoIds) {
      const ex = this.skills.find((s) => s.id === id);
      if (ex) ex.level = 6;
      else this.skills.push({ id, level: 6 });
    }
    this.whirlwindCooldown = 0.25;
    this.dynamicEntryCooldown = 1.0;
    this.risingWindCooldown = 1.8;
    this.heroUltCooldown = 0.6;
    this.vfx.spawnRingBurst(this.heroPos, 4.5, '#4ADE80', 0.45);
    this.vfx.spawnFloatingText(this.heroPos, '🥋 MAX 3 SKILL KAITO LV.6!', '#FFE082', true);
    this.emitHud();
  }

  setPaused(paused: boolean): void {
    if (
      this.status === 'victory' ||
      this.status === 'defeat' ||
      this.status === 'levelup' ||
      this.status === 'prep'
    ) {
      return;
    }
    this.status = paused ? 'paused' : 'playing';
    this.emitHud();
  }

  updateDevSettings(next: DevSettings): void {
    const prevMaxHp = this.heroMaxHp;
    this.devSettings = { ...next };
    this.heroMaxHp = this.getEffectiveMaxHp();
    if (this.heroMaxHp > prevMaxHp) {
      this.heroHp += this.heroMaxHp - prevMaxHp;
    }
    this.heroHp = Math.min(this.heroHp, this.heroMaxHp);
    this.emitHud();
  }

  addDevBattleGold(amount: number): void {
    this.battleGold += amount;
    this.totalBattleGoldEarned += amount;
    this.emitHud();
  }

  triggerDevLevelUp(): void {
    if (this.status === 'victory' || this.status === 'defeat' || this.status === 'levelup') return;
    this.statusBeforeLevelUp = this.status === 'paused' ? 'playing' : this.status;
    this.exp = this.expToNext;
    this.checkLevelUp();
  }

  devClearCurrentRound(): void {
    if (this.status === 'victory' || this.status === 'defeat') return;
    if (this.status === 'prep') {
      this.startNextRound();
      return;
    }
    this.pendingSubWaves = [];
    for (const e of [...this.enemies]) {
      this.scene.remove(e.rig.root);
      this.kills += 1;
    }
    this.enemies = [];
    this.bossEntity = null;
    if (this.status === 'paused') this.status = 'playing';
    this.handleRoundCleared();
  }

  devJumpToBossRound(): void {
    if (this.status === 'victory' || this.status === 'defeat') return;
    // Clear existing enemies cleanly
    for (const e of this.enemies) {
      this.scene.remove(e.rig.root);
    }
    this.enemies = [];
    this.bossEntity = null;
    this.pendingSubWaves = [];
    this.roundsCleared = Math.max(this.roundsCleared, this.stageConfig.roundCount - 1);
    this.startRound(this.stageConfig.roundCount);
  }

  startNextRound(): void {
    if (this.status !== 'prep') return;
    this.lastRoundIncome = null;
    this.startRound(this.currentRound + 1);
  }

  private getBuildingDiscount(): number {
    return getSkillCodexCombatMods(this.skillCodex, 'lucky_pouch').buildingDiscount;
  }

  private getDiscountedCost(rawCost: number): number {
    return Math.max(1, Math.round(rawCost * (1 - this.getBuildingDiscount())));
  }

  buildOnSlot(slotIndex: number, buildingId: BuildingTypeId): boolean {
    const slot = this.buildingSlots.find((s) => s.slotIndex === slotIndex);
    if (!slot || slot.buildingId !== null) return false;
    const cfg = getBuildingById(buildingId);
    if (!cfg.placeable) return false;
    const cost = this.getDiscountedCost(cfg.levels[0].cost);
    if (this.battleGold < cost) return false;

    this.battleGold -= cost;
    soundManager.play('coin');
    this.replaceSlotVisual(slot, buildingId, 1);
    this.vfx.spawnRingBurst(slot.pos, 2.6, cfg.accentColor, 0.4);
    this.vfx.spawnParticles(slot.pos, cfg.accentColor, 10, 4.2, 0.9);
    if (buildingId === 'chibi_barracks') {
      this.syncBarracksSoldiers(slot);
    }
    this.emitHud();
    return true;
  }

  upgradeSlot(slotIndex: number): boolean {
    const slot = this.buildingSlots.find((s) => s.slotIndex === slotIndex);
    if (!slot || !slot.buildingId) return false;
    const cfg = getBuildingById(slot.buildingId);
    if (slot.level >= cfg.maxLevel) return false;
    const nextLvlCfg = cfg.levels[slot.level];
    if (!nextLvlCfg) return false;
    const cost = this.getDiscountedCost(nextLvlCfg.cost);
    if (this.battleGold < cost) return false;

    this.battleGold -= cost;
    soundManager.play('coin');
    const newLevel = slot.level + 1;
    this.replaceSlotVisual(slot, slot.buildingId, newLevel);

    if (slot.buildingId === 'main_hall') {
      const prevMax = this.heroMaxHp;
      this.heroMaxHp = this.getEffectiveMaxHp();
      if (this.heroMaxHp > prevMax) {
        this.heroHp += this.heroMaxHp - prevMax;
      }
    } else if (slot.buildingId === 'chibi_barracks') {
      this.syncBarracksSoldiers(slot);
    }

    this.vfx.spawnRingBurst(slot.pos, 3.0, '#FFE066', 0.45);
    this.vfx.spawnParticles(slot.pos, '#FFE066', 12, 4.6, 1.0);
    this.emitHud();
    return true;
  }

  private replaceSlotVisual(slot: BuildingSlotEntity, type: BuildingTypeId, level: number): void {
    this.scene.remove(slot.visual);
    const cfg = getBuildingById(type);
    const lvlCfg = cfg.levels[level - 1];
    const built: BuildingVisual = buildBuildingMesh(
      type,
      level,
      slot.slotIndex,
      this.devSettings.useGlbModels,
      true,
    );
    built.root.position.copy(slot.pos);
    this.scene.add(built.root);

    slot.buildingId = type;
    slot.level = level;
    const bonusHp = type === 'main_hall' ? this.baseHubPerks.mainHallHpBonus : 0;
    slot.maxHp = lvlCfg.hp + bonusHp;
    slot.hp = lvlCfg.hp + bonusHp;
    slot.visual = built.root;
    slot.animatedPart = built.animatedPart;
  }

  private syncBarracksSoldiers(slot: BuildingSlotEntity): void {
    // Remove old soldiers belonging to this slot
    for (let i = this.barracksSoldiers.length - 1; i >= 0; i--) {
      if (this.barracksSoldiers[i].slotIndex === slot.slotIndex) {
        this.scene.remove(this.barracksSoldiers[i].mesh);
        this.barracksSoldiers.splice(i, 1);
      }
    }
    if (slot.buildingId !== 'chibi_barracks' || slot.level <= 0) return;
    const cfg = getBuildingById('chibi_barracks').levels[slot.level - 1];
    const count = cfg.unitCount ?? 1;
    const atk = cfg.unitAttack ?? 14;

    for (let i = 0; i < count; i++) {
      const mesh = buildMiniChibiSoldier(i % 2 === 0 ? '#FFB3D9' : '#9CE3F8');
      const ang = (i / Math.max(1, count)) * Math.PI * 2;
      const pos = new THREE.Vector3(slot.pos.x + Math.cos(ang) * 1.4, 0, slot.pos.z + Math.sin(ang) * 1.4);
      mesh.position.copy(pos);
      this.scene.add(mesh);
      this.barracksSoldiers.push({
        slotIndex: slot.slotIndex,
        mesh,
        pos,
        attack: atk,
        attackCooldown: 0.4 * i,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  applySkillChoice(skillId: string): void {
    if (this.status !== 'levelup') return;
    const existing = this.skills.find((s) => s.id === skillId);
    let newLevel = 1;
    if (existing) {
      existing.level += 1;
      newLevel = existing.level;
    } else {
      this.skills.push({ id: skillId, level: 1 });
    }

    const prevMax = this.heroMaxHp;
    this.heroMaxHp = this.getEffectiveMaxHp();
    if (this.heroMaxHp > prevMax) {
      this.heroHp += this.heroMaxHp - prevMax;
    }

    const levelData = getSkillLevelData(skillId, newLevel);
    if (levelData?.instantHeal) {
      this.heroHp = Math.min(this.heroMaxHp, this.heroHp + levelData.instantHeal);
      this.vfx.spawnFloatingText(this.heroPos, `+${levelData.instantHeal} HP`, '#86EFAC', false);
    }

    if (skillId === 'orbit_blades') {
      this.rebuildOrbitBlades();
    } else if (skillId === 'frost_shield') {
      this.rebuildFrostShieldVisual();
    }

    this.vfx.spawnRingBurst(this.heroPos, 3.6, '#FFE699', 0.45);
    this.status = this.statusBeforeLevelUp === 'prep' ? 'prep' : 'playing';
    this.emitHud();
  }

  // ==================== ROUND LIFECYCLE ====================

  private startRound(roundNum: number): void {
    this.currentRound = roundNum;
    this.roundClock = 0;
    this.status = 'playing';

    const roundCfg = getRoundConfig(this.stageConfig, roundNum);
    this.pendingSubWaves = roundCfg.subWaves.map((sw) => ({
      triggerTime: sw.delay,
      enemies: sw.enemies,
      hpScale: roundCfg.hpScale,
      atkScale: roundCfg.atkScale,
    }));

    if (roundCfg.isBossRound) {
      this.bossBannerTimer = 3.2;
    }
    this.emitHud();
  }

  private computeProjectedRoundIncome(roundNumber: number): RoundIncomeBreakdown {
    const roundCfg = getRoundConfig(this.stageConfig, roundNumber);
    const mainSlot = this.buildingSlots[0];
    const mainCfg = getBuildingById('main_hall').levels[Math.max(0, mainSlot.level - 1)];
    const mainHallBonus = mainCfg?.incomePerRound ?? 0;

    let goldMineBonus = 0;
    const mineCfg = getBuildingById('gold_mine');
    const luckyMods = getSkillCodexCombatMods(this.skillCodex, 'lucky_pouch');
    for (const s of this.buildingSlots) {
      if (s.buildingId === 'gold_mine' && s.level > 0) {
        goldMineBonus += mineCfg.levels[s.level - 1]?.incomePerRound ?? 0;
      }
    }
    goldMineBonus = Math.round(goldMineBonus * (1 + luckyMods.mineIncomeBonus));

    const baseIncome = this.stageConfig.baseRoundIncome;
    const roundBonus = roundCfg.bonusIncome;
    const rawTotal = baseIncome + mainHallBonus + goldMineBonus + roundBonus;
    const passive = computePassiveBonuses(this.skills);
    const goldMult = 1 + this.metaBonuses.goldBonus * 0.5 + passive.battleGoldBonus;
    const totalIncome = Math.round(rawTotal * goldMult);

    return {
      roundCleared: roundNumber,
      baseIncome,
      mainHallBonus,
      goldMineBonus,
      roundBonus,
      totalIncome,
    };
  }

  private handleRoundCleared(): void {
    if (this.status === 'victory' || this.status === 'defeat') return;
    this.roundsCleared = Math.max(this.roundsCleared, this.currentRound);

    const income = this.computeProjectedRoundIncome(this.currentRound);
    const luckyMods = getSkillCodexCombatMods(this.skillCodex, 'lucky_pouch');
    if (luckyMods.doubleRoundGoldChance > 0 && Math.random() < luckyMods.doubleRoundGoldChance) {
      income.totalIncome *= 2;
      this.vfx.spawnFloatingText(this.heroPos, '🎉 X2 KHO BÁU!', '#FFE066', true);
    }
    this.battleGold += income.totalIncome;
    this.totalBattleGoldEarned += income.totalIncome;
    this.lastRoundIncome = income;
    soundManager.play('coin');

    // Victory if this was the final Boss Round!
    if (this.currentRound >= this.stageConfig.roundCount) {
      this.finishRun(true);
      return;
    }

    // Gentle between-round recovery for Hero & Nhà Chính
    const healHero = Math.round(this.heroMaxHp * 0.22);
    this.heroHp = Math.min(this.heroMaxHp, this.heroHp + healHero);
    const mainSlot = this.buildingSlots[0];
    mainSlot.hp = Math.min(mainSlot.maxHp, mainSlot.hp + Math.round(mainSlot.maxHp * 0.3));

    this.vfx.spawnRingBurst(this.heroPos, 4.5, '#A7F3D0', 0.55);
    this.status = 'prep';
    this.emitHud();
  }

  // ==================== EFFECTIVE STATS ====================

  private getMainHallBuffs(): { atkBonus: number; hpBonus: number } {
    const mainSlot = this.buildingSlots[0];
    if (!mainSlot || mainSlot.level <= 0) return { atkBonus: 0, hpBonus: 0 };
    const cfg = getBuildingById('main_hall').levels[mainSlot.level - 1];
    return {
      atkBonus: cfg?.heroAtkBonus ?? 0,
      hpBonus: cfg?.heroHpBonus ?? 0,
    };
  }

  private getEffectiveMaxHp(): number {
    const passive = computePassiveBonuses(this.skills);
    const hall = this.getMainHallBuffs();
    const raw =
      this.heroConfig.stats.maxHp +
      this.metaBonuses.maxHp +
      passive.maxHpBonus +
      this.devSettings.bonusMaxHp;
    return Math.round(raw * (1 + hall.hpBonus));
  }

  private getEffectiveAttack(): number {
    const passive = computePassiveBonuses(this.skills);
    const hall = this.getMainHallBuffs();
    const base =
      this.heroConfig.stats.attack + this.metaBonuses.attack + this.devSettings.bonusAttack;
    const deathBurstMult = this.deathGateBurstTimer > 0 ? 1.8 : 1.0;
    return base * (1 + passive.damageBonus + hall.atkBonus) * deathBurstMult;
  }

  private getEffectiveAttackSpeed(): number {
    const passive = computePassiveBonuses(this.skills);
    const deathSpeedMult = this.deathGateBurstTimer > 0 ? 1.35 : 1.0;
    return (
      this.heroConfig.stats.attackSpeed *
      (1 + passive.attackSpeedBonus + this.metaBonuses.attackSpeedBonus) *
      deathSpeedMult
    );
  }

  private getEffectiveAttackRange(): number {
    const passive = computePassiveBonuses(this.skills);
    return this.heroConfig.stats.attackRange * (1 + passive.rangeBonus);
  }

  private getEffectiveMoveSpeed(): number {
    const passive = computePassiveBonuses(this.skills);
    const deathSpeedMult = this.deathGateBurstTimer > 0 ? 1.35 : 1.0;
    return (
      (this.heroConfig.stats.moveSpeed + this.devSettings.bonusMoveSpeed) *
      (1 + passive.moveSpeedBonus + this.metaBonuses.moveSpeedBonus) *
      deathSpeedMult
    );
  }

  // ==================== INPUT & EVENTS ====================

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    this.keysPressed.add(e.key.toLowerCase());
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keysPressed.delete(e.key.toLowerCase());
  };

  private handleCanvasTap = (e: PointerEvent): void => {
    if (this.status !== 'playing' && this.status !== 'prep') return;
    if (!this.callbacks.onBuildingSlotTapped) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const roots = this.buildingSlots.map((s) => s.visual);
    const hits = this.raycaster.intersectObjects(roots, true);
    if (hits.length > 0) {
      const slotIdx = hits[0].object.userData.buildSlotIndex;
      if (typeof slotIdx === 'number') {
        this.callbacks.onBuildingSlotTapped(slotIdx);
      }
    }
  };

  // ==================== MAIN GAME LOOP ====================

  private loop = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.fpsSamples = this.fpsSamples * 0.92 + (1 / rawDt) * 0.08;
    this.animClock += rawDt;

    // Animate spinning building crystals gently even in prep phase
    for (const slot of this.buildingSlots) {
      if (slot.animatedPart) {
        slot.animatedPart.rotation.y += rawDt * 1.4;
      }
    }

    if (this.status === 'playing') {
      const dt = rawDt * this.devSettings.gameSpeed;
      this.stepSimulation(dt);
    } else if (this.status === 'prep') {
      this.arena.update(rawDt);
      this.vfx.update(rawDt);
      if (this.heroRig) {
        this.heroRig.updateAnimation(rawDt, {
          isMoving: false,
          speedRatio: 0,
          attackProgress: 0,
          gateLevel: this.heroPassives.highestGate?.level ?? 0,
          gateSpritePath: this.heroPassives.highestGate?.spritePath ?? null,
          gateAuraColor: this.heroPassives.highestGate?.auraColor ?? null,
          gateBodyShake: this.heroPassives.bodyShakeAura,
          gateDeathBurst: this.deathGateBurstTimer > 0,
          gateAfterimageRun: this.heroPassives.afterimageTrail,
          isDead: false,
          deathProgress: 0,
          camera: this.camera,
          facingX: Math.sin(this.heroFacing),
        });
      }
    } else if (this.status === 'defeat' && this.heroRig) {
      this.heroDeathTimer += rawDt;
      this.heroRig.updateAnimation(rawDt, {
        isMoving: false,
        speedRatio: 0,
        attackProgress: 0,
        isDead: true,
        deathProgress: Math.min(1, this.heroDeathTimer / 0.8),
        camera: this.camera,
        facingX: Math.sin(this.heroFacing),
      });
      this.vfx.update(rawDt);
    } else if (this.status === 'victory') {
      this.vfx.update(rawDt);
      this.arena.update(rawDt);
    }

    this.renderer.render(this.scene, this.camera);

    this.hudEmitTimer += rawDt;
    if (this.hudEmitTimer >= 0.08) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  };

  private stepSimulation(dt: number): void {
    this.roundClock += dt;
    if (this.bossBannerTimer > 0) {
      this.bossBannerTimer = Math.max(0, this.bossBannerTimer - dt);
    }

    const passive = computePassiveBonuses(this.skills);
    if (passive.hpRegen > 0 && this.heroHp < this.heroMaxHp) {
      this.heroHp = Math.min(this.heroMaxHp, this.heroHp + passive.hpRegen * dt);
    }

    // 1. Hero movement (Joystick, WASD, or optional Auto-Pilot kite!)
    let moveX = this.joystickVec.x;
    let moveZ = this.joystickVec.y;
    if (this.keysPressed.has('a') || this.keysPressed.has('arrowleft')) moveX -= 1;
    if (this.keysPressed.has('d') || this.keysPressed.has('arrowright')) moveX += 1;
    if (this.keysPressed.has('w') || this.keysPressed.has('arrowup')) moveZ -= 1;
    if (this.keysPressed.has('s') || this.keysPressed.has('arrowdown')) moveZ += 1;

    if (this.autoMoveEnabled && Math.hypot(moveX, moveZ) < 0.08 && this.enemies.length > 0) {
      const foe = this.findNearestEnemy(this.heroPos, 24);
      if (foe) {
        const dx = foe.pos.x - this.heroPos.x;
        const dz = foe.pos.z - this.heroPos.z;
        const d = Math.hypot(dx, dz) || 1;
        const idealDist = this.getEffectiveAttackRange() * 0.72;
        if (d > idealDist + 0.6) {
          moveX = dx / d;
          moveZ = dz / d;
        } else if (d < idealDist - 0.8) {
          moveX = -dx / d;
          moveZ = -dz / d;
        }
      }
    }

    const inputLen = Math.hypot(moveX, moveZ);
    const isMoving = inputLen > 0.06;
    if (isMoving) {
      const clamped = Math.min(1, inputLen);
      const nx = (moveX / inputLen) * clamped;
      const nz = (moveZ / inputLen) * clamped;
      const speed = this.getEffectiveMoveSpeed();

      this.heroPos.x += nx * speed * dt;
      this.heroPos.z += nz * speed * dt;

      // Keep Hero inside vertical lane bounds & softly outside Nhà Chính (0, 0, +11.2)
      this.heroPos.x = THREE.MathUtils.clamp(this.heroPos.x, -10.8, 10.8);
      this.heroPos.z = THREE.MathUtils.clamp(this.heroPos.z, -16.5, 13.8);

      const hallPos = this.buildingSlots[0].pos;
      const hdx = this.heroPos.x - hallPos.x;
      const hdz = this.heroPos.z - hallPos.z;
      const hallDist = Math.hypot(hdx, hdz);
      if (hallDist < 2.15 && hallDist > 0.001) {
        this.heroPos.x = hallPos.x + (hdx / hallDist) * 2.15;
        this.heroPos.z = hallPos.z + (hdz / hallDist) * 2.15;
      }

      if (this.heroAttackAnimTimer <= 0) {
        this.heroFacing = this.lerpAngle(this.heroFacing, Math.atan2(nx, nz), Math.min(1, dt * 14));
      }
    }

    if (this.heroRig) {
      this.heroRig.root.position.copy(this.heroPos);
      this.heroRig.root.rotation.y = this.heroRig.isBillboardSprite ? 0 : this.heroFacing;

      if (this.heroHitFlash > 0) {
        this.heroHitFlash -= dt;
        if (this.heroHitFlash <= 0) this.heroRig.setHitFlash(false);
      }
      if (this.heroInvulnTimer > 0) {
        this.heroInvulnTimer = Math.max(0, this.heroInvulnTimer - dt);
      }

      const attackDuration = this.heroConfig.attackStyle === 'melee_flurry' ? 0.38 : 0.28;
      let attackProgress = 0;
      if (this.heroAttackAnimTimer > 0) {
        this.heroAttackAnimTimer = Math.max(0, this.heroAttackAnimTimer - dt);
        attackProgress = 1 - this.heroAttackAnimTimer / attackDuration;
      }

      const ultDuration = 0.72;
      let ultimateProgress = 0;
      const isUltimate = this.heroUltAnimTimer > 0;
      if (this.heroUltAnimTimer > 0) {
        this.heroUltAnimTimer = Math.max(0, this.heroUltAnimTimer - dt);
        ultimateProgress = 1 - this.heroUltAnimTimer / ultDuration;
      }

      // Gate 8 (Tử Môn): Periodic blazing crimson power surge (+80% ATK, +35% Speed for 6s every 15s!)
      if (this.heroPassives.deathGateBurst) {
        if (this.deathGateBurstTimer > 0) {
          this.deathGateBurstTimer = Math.max(0, this.deathGateBurstTimer - dt);
        } else if (this.enemies.length > 0) {
          this.deathGateCooldown -= dt;
          if (this.deathGateCooldown <= 0) {
            this.deathGateBurstTimer = 6.0;
            this.deathGateCooldown = 15.0;
            this.vfx.spawnRingBurst(this.heroPos, 5.8, '#EF4444', 0.55, 0.22);
            this.vfx.spawnParticles(this.heroPos, '#F97316', 22, 6.4, 1.3);
            this.vfx.spawnFloatingText(this.heroPos, '🩸 TỬ MÔN BỘC PHÁT!', '#FF4D4F', true);
            this.callbacks.onHeroCutIn?.({
              heroName: this.heroConfig.name,
              skillName: 'Tử Môn — Huyết Khí Bộc Phát!',
              spritePath: '/assets/heroes/kaito_gates/gate_8_death.png',
              icon: '🩸',
            });
          }
        }
      }

      // Gate 2+ ambient chakra / flame aura particles around Hero
      if (this.heroPassives.highestGate) {
        this.gateParticleTimer -= dt;
        const interval = this.deathGateBurstTimer > 0 ? 0.14 : this.heroPassives.unlockedGates.length >= 4 ? 0.34 : 0.62;
        if (this.gateParticleTimer <= 0) {
          this.gateParticleTimer = interval;
          const auraCol = this.deathGateBurstTimer > 0 ? '#EF4444' : this.heroPassives.highestGate.auraColor;
          this.vfx.spawnParticles(
            new THREE.Vector3(this.heroPos.x, 0.9, this.heroPos.z),
            auraCol,
            this.deathGateBurstTimer > 0 ? 4 : 2,
            2.1,
            0.55,
          );
        }
      }

      // Gate 5+ (Đỗ Môn): Spawn translucent afterimage ghosts while moving!
      if (this.heroPassives.afterimageTrail && isMoving) {
        this.afterimageCooldown -= dt;
        if (this.afterimageCooldown <= 0) {
          this.afterimageCooldown = 0.14;
          this.spawnHeroAfterimage();
        }
      }
      this.updateAfterimages(dt);

      // Step active Taijutsu / Morning Peacock action sprite timer
      let overrideActionSprite: string | null = null;
      let overrideActionScale = 1;
      let overrideActionOffsetY = 0;
      if (this.activeSkillAnim) {
        this.activeSkillAnim.elapsed += dt;
        const p = this.activeSkillAnim.elapsed / Math.max(0.01, this.activeSkillAnim.duration);
        if (p >= 1) {
          this.activeSkillAnim = null;
        } else {
          const idx = Math.min(
            this.activeSkillAnim.frames.length - 1,
            Math.floor(p * this.activeSkillAnim.frames.length),
          );
          overrideActionSprite = this.activeSkillAnim.frames[idx];
          overrideActionScale = this.activeSkillAnim.scale;
          overrideActionOffsetY = this.activeSkillAnim.offsetY * Math.sin(p * Math.PI);
        }
      }

      const activeGateSprite =
        this.deathGateBurstTimer > 0
          ? '/assets/heroes/kaito_gates/gate_8_death.png'
          : (this.heroPassives.highestGate?.spritePath ?? null);

      this.heroRig.updateAnimation(dt, {
        isMoving,
        speedRatio: Math.min(1.6, this.getEffectiveMoveSpeed() / this.heroConfig.stats.moveSpeed),
        attackProgress,
        isUltimate,
        ultimateProgress,
        overrideActionSprite,
        overrideActionScale,
        overrideActionOffsetY,
        gateLevel: this.heroPassives.highestGate?.level ?? 0,
        gateSpritePath: activeGateSprite,
        gateAuraColor: this.deathGateBurstTimer > 0 ? '#EF4444' : (this.heroPassives.highestGate?.auraColor ?? null),
        gateBodyShake: this.heroPassives.bodyShakeAura || this.deathGateBurstTimer > 0,
        gateDeathBurst: this.deathGateBurstTimer > 0,
        gateAfterimageRun: this.heroPassives.afterimageTrail,
        isDead: false,
        deathProgress: 0,
        camera: this.camera,
        facingX: Math.sin(this.heroFacing),
      });

      if (this.heroAuraGroup) {
        this.heroAuraGroup.position.set(this.heroPos.x, 0.035, this.heroPos.z);
        this.heroAuraGroup.rotation.y += dt * 0.65;
        const targetOp = isMoving ? 0.14 : 0.42;
        this.heroAuraOpacity = THREE.MathUtils.lerp(this.heroAuraOpacity, targetOp, Math.min(1, dt * 6));
        if (this.heroAuraMats[0]) this.heroAuraMats[0].opacity = this.heroAuraOpacity;
        if (this.heroAuraMats[1]) this.heroAuraMats[1].opacity = this.heroAuraOpacity * 0.78;
      }
    }

    // 48-50° angled top-down camera showing Hero face/hair/weapons + spread buildings + oncoming waves!
    const desiredCamX = THREE.MathUtils.clamp(this.heroPos.x * 0.28, -3.2, 3.2);
    const desiredCamZ = THREE.MathUtils.clamp(this.heroPos.z + 20.5, 9.5, 31.5);
    this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, desiredCamX, Math.min(1, dt * 6.0));
    this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, desiredCamZ, Math.min(1, dt * 6.0));
    this.camera.position.y = 22.8;
    this.camera.lookAt(this.camera.position.x, 0.9, this.camera.position.z - 20.2);

    this.dirLight.position.set(this.heroPos.x + 9, 18, this.heroPos.z + 10);
    this.dirLight.target.position.copy(this.heroPos);

    // 2. Hero auto-attack + Support Companions + 3D Chibi Pet
    this.updateAutoAttack(dt);
    this.updateSupportCompanions(dt);
    this.updateActivePet(dt);

    // 3. Active Skills
    this.updateOrbitBlades(dt);
    this.updateFireballs(dt);
    this.updateChainLightning(dt);
    this.updateFrostShield(dt);
    this.updateKaitoTaijutsuSkills(dt);
    this.updateMorningPeacock(dt);

    // 4. Buildings (Magic Towers + Barracks Soldiers)
    this.updateTowersAndSoldiers(dt);

    // 5. Projectiles (Fireballs, Frost/Heal orbs, Tower bolts)
    this.updateProjectiles(dt);

    // 6. Round Sub-Wave Spawner
    this.updateRoundSpawner();

    // 7. Enemies AI, collisions & death animations
    this.updateEnemies(dt, passive.damageReduction);
    this.updateDyingEnemies(dt);

    // 8. Check Round Completion (alive === 0 & no queued sub-waves!)
    if (
      this.status === 'playing' &&
      this.enemies.length === 0 &&
      this.pendingSubWaves.length === 0
    ) {
      this.handleRoundCleared();
    }

    this.arena.update(dt);
    this.vfx.update(dt);
  }

  private updateAutoAttack(dt: number): void {
    // Kaito Tuyệt Kỹ: Eight Gates — Morning Peacock (Triều Khổng Tước — 4 Stages!)
    if (this.heroConfig.attackStyle === 'melee_flurry' && this.enemies.length > 0 && !this.morningPeacockSeq) {
      this.heroUltCooldown -= dt;
      if (this.heroUltCooldown <= 0) {
        const cdMult = 1 - this.heroPassives.skillCooldownReductionPct;
        this.heroUltCooldown = (this.heroConfig.tkSkill.cooldown ?? 8.5) * cdMult;
        this.startMorningPeacock();
      }
    }

    this.heroAttackCooldown = Math.max(0, this.heroAttackCooldown - dt);
    if (this.heroAttackCooldown > 0) return;

    const range = this.getEffectiveAttackRange();
    const nearest = this.findNearestEnemy(this.heroPos, range + 0.9);
    if (!nearest) return;

    const dx = nearest.pos.x - this.heroPos.x;
    const dz = nearest.pos.z - this.heroPos.z;
    const attackAngle = Math.atan2(dx, dz);
    this.heroFacing = attackAngle;
    this.heroAttackAnimTimer = this.heroConfig.attackStyle === 'melee_flurry' ? 0.38 : 0.28;
    soundManager.play('slash');
    const starCdMult = this.heroConfig.attackStyle === 'melee_flurry' && this.heroStars >= 4 ? 0.85 : 1.0;
    this.heroAttackCooldown = (1 / this.getEffectiveAttackSpeed()) * starCdMult;
    this.heroAttackCounter += 1;

    const starDmgBonus =
      (this.heroStars >= 1 ? 0.1 : 0) +
      (this.heroStars >= 2 ? 0.1 : 0) +
      (this.heroStars >= 4 ? 0.15 : 0);
    const baseDmg =
      this.getEffectiveAttack() *
      (1 + starDmgBonus + this.heroPassives.normalAttackDmgPct);
    const passive = computePassiveBonuses(this.skills);
    const critChance =
      this.heroConfig.stats.critRate + this.metaBonuses.critRateBonus + passive.critRateBonus;

    // Kaito: Liên Hoàn Quyền (rapid 3-5 punch flurry + stun on finisher + 3★ wind wave + 5★ Quyền Ảnh!)
    if (this.heroConfig.attackStyle === 'melee_flurry') {
      this.vfx.spawnPunchFlurry(this.heroPos, attackAngle, range);
      const flurryHits = 3 + (this.heroAttackCounter % 3); // 3..5 hits feel
      const dmgPerHit = baseDmg * (0.42 + flurryHits * 0.16);
      const halfArc = Math.PI * 0.48;

      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        const ex = e.pos.x - this.heroPos.x;
        const ez = e.pos.z - this.heroPos.z;
        const dist = Math.hypot(ex, ez);
        if (dist > range + e.config.radius) continue;

        const diff = Math.abs(this.normalizeAngle(Math.atan2(ex, ez) - attackAngle));
        if (diff <= halfArc || dist < 1.55) {
          const isCrit = Math.random() < critChance;
          const dmg = Math.round(dmgPerHit * (isCrit ? this.heroConfig.stats.critMultiplier : 1));
          const kbDir = new THREE.Vector3(ex, 0, ez)
            .normalize()
            .multiplyScalar(e.config.isBoss ? 1.2 : 4.2);
          // Finisher stun + Gate 5 (Đỗ Môn) knock-up into the air!
          if (!e.config.isBoss || Math.random() < 0.35) {
            e.stunTimer = Math.max(e.stunTimer, 0.65);
          }
          if (this.heroPassives.knockupChance > 0 && Math.random() < this.heroPassives.knockupChance) {
            e.knockupTimer = Math.max(e.knockupTimer, 0.46);
            e.stunTimer = Math.max(e.stunTimer, 0.55);
            this.vfx.spawnFloatingText(e.pos, '💨 HẤT TUNG!', '#34D399', false);
          }
          this.damageEnemy(e, dmg, isCrit ? '#FFE082' : '#FFB74D', isCrit, kbDir, this.heroConfig.element);
        }
      }

      // 3★ milestone: wind qi wave on normal punches
      if (this.heroStars >= 3) {
        this.spawnProjectile(this.heroPos, attackAngle, 14.5, Math.round(baseDmg * 0.45), 1.35, '#A7F3D0', 'wind');
      }

      // Gate 7 (Kinh Môn): Compressed-air blue shockwave every 2nd punch!
      if (this.heroPassives.compressedAirWave && this.heroAttackCounter % 2 === 0) {
        const airDmg = Math.round(baseDmg * (1.15 + this.heroPassives.aoeDmgPct));
        this.spawnProjectile(this.heroPos, attackAngle, 17.5, airDmg, 2.45, '#3B82F6', 'wind');
        this.vfx.spawnRingBurst(this.heroPos, 2.8, '#60A5FA', 0.28, 0.14);
      }

      // 5★ milestone: every 5 punches fire a blazing Quyền Ảnh dealing 100% ATK!
      if (this.heroStars >= 5 && this.heroAttackCounter % 5 === 0) {
        this.spawnProjectile(this.heroPos, attackAngle, 16.0, Math.round(baseDmg), 2.2, '#FF9800', this.heroConfig.element);
        this.vfx.spawnFloatingText(this.heroPos, '🔥 QUYỀN ẢNH!', '#FFE082', true);
      }
      return;
    }

    if (this.heroConfig.attackStyle === 'ranged_frost' || this.heroConfig.attackStyle === 'ranged_heal') {
      const isFrost = this.heroConfig.attackStyle === 'ranged_frost';
      const isCrit = Math.random() < critChance;
      const dmg = Math.round(baseDmg * (isCrit ? this.heroConfig.stats.critMultiplier : 1));
      this.spawnProjectile(
        this.heroPos,
        attackAngle,
        13.5,
        dmg,
        isFrost ? 1.5 : 1.1,
        isFrost ? '#7DD3FC' : '#FFF3A1',
        this.heroConfig.element,
        isFrost ? 0.35 : undefined,
      );
      if (!isFrost && this.heroAttackCounter % 4 === 0) {
        const healAmt = Math.max(8, Math.round(this.heroMaxHp * 0.06));
        this.heroHp = Math.min(this.heroMaxHp, this.heroHp + healAmt);
        this.vfx.spawnFloatingText(this.heroPos, `+${healAmt} HP`, '#86EFAC', false);
      }
      return;
    }

    // Melee arc slash (Aria Starlight or Kael Fire Greatsword)
    const isFire = this.heroConfig.attackStyle === 'melee_fire';
    this.vfx.spawnSwordSlash(
      this.heroPos,
      attackAngle,
      range,
      this.heroConfig.appearance.weaponBladeColor,
      this.heroConfig.appearance.capeColor,
    );

    const halfArc = isFire ? Math.PI * 0.54 : Math.PI * 0.44;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const ex = e.pos.x - this.heroPos.x;
      const ez = e.pos.z - this.heroPos.z;
      const dist = Math.hypot(ex, ez);
      if (dist > range + e.config.radius) continue;

      const diff = Math.abs(this.normalizeAngle(Math.atan2(ex, ez) - attackAngle));
      if (diff <= halfArc || dist < 1.35) {
        const isCrit = Math.random() < critChance;
        const dmg = Math.round(baseDmg * (isCrit ? this.heroConfig.stats.critMultiplier : 1));
        const kbDir = new THREE.Vector3(ex, 0, ez)
          .normalize()
          .multiplyScalar(e.config.isBoss ? 1.4 : 5.0);
        this.damageEnemy(
          e,
          dmg,
          isCrit ? '#FFE066' : isFire ? '#FFB370' : '#FFFFFF',
          isCrit,
          kbDir,
          this.heroConfig.element,
        );
      }
    }
  }

  private playSkillSpriteAnim(
    frames: string[],
    duration: number,
    scale = 1.15,
    offsetY = 0,
  ): void {
    this.activeSkillAnim = { frames, duration, elapsed: 0, scale, offsetY };
  }

  /**
   * 4-Stage Eight Gates Ultimate: Morning Peacock (Triều Khổng Tước)!
   * Stage 1 (0.00s): Khai Môn tụ lực + ground cracks
   * Stage 2 (0.40s): Tốc kích dash into densest enemy pack + 3 afterimages
   * Stage 3 (0.80s): Morning Peacock rapid punches fanning 10 fireballs like a peacock tail!
   * Stage 4 (1.25s): Final massive fire shockwave explosion!
   */
  private startMorningPeacock(): void {
    let bestTarget: EnemyEntity | null = null;
    let bestScore = -1;
    for (const candidate of this.enemies) {
      const d = Math.hypot(candidate.pos.x - this.heroPos.x, candidate.pos.z - this.heroPos.z);
      if (d > 14) continue;
      let neighbors = 0;
      for (const other of this.enemies) {
        if (Math.hypot(other.pos.x - candidate.pos.x, other.pos.z - candidate.pos.z) <= 5.0) {
          neighbors += 1;
        }
      }
      if (neighbors > bestScore) {
        bestScore = neighbors;
        bestTarget = candidate;
      }
    }
    if (!bestTarget) return;

    this.morningPeacockSeq = {
      elapsed: 0,
      stageTriggered: 0,
      targetPos: bestTarget.pos.clone(),
    };
  }

  private updateMorningPeacock(dt: number): void {
    const seq = this.morningPeacockSeq;
    if (!seq) return;
    seq.elapsed += dt;

    const skillMult = 1 + this.heroPassives.skillDmgPct + this.heroPassives.aoeDmgPct;

    // Stage 1 (0.00s): Khai Môn (Tụ lực)
    if (seq.stageTriggered < 1) {
      seq.stageTriggered = 1;
      this.playSkillSpriteAnim(['/assets/heroes/kaito_skills/ult_peacock_1_charge.png'], 0.42, 1.18, 0);
      this.vfx.spawnRingBurst(this.heroPos, 3.8, '#4ADE80', 0.4, 0.16);
      this.vfx.spawnParticles(this.heroPos, '#86EFAC', 14, 4.5, 0.95);
      this.vfx.spawnFloatingText(this.heroPos, '🔥 KHAI MÔN — TỤ LỰC!', '#86EFAC', true);
      this.callbacks.onHeroCutIn?.({
        heroName: this.heroConfig.name,
        skillName: 'Triều Khổng Tước (Morning Peacock)!',
        spritePath: '/assets/heroes/kaito_skills/ult_peacock_3_punches.png',
        icon: '🦚',
      });
    }

    // Stage 2 (0.40s): Tốc kích (Xuất hiện giữa địch + 3 dư ảnh)
    if (seq.stageTriggered < 2 && seq.elapsed >= 0.4) {
      seq.stageTriggered = 2;
      for (let k = 0; k < 3; k++) {
        this.spawnHeroAfterimage('/assets/heroes/kaito_skills/ult_peacock_2_dash.png');
      }
      this.heroFacing = Math.atan2(seq.targetPos.x - this.heroPos.x, seq.targetPos.z - this.heroPos.z);
      this.heroPos.lerp(seq.targetPos, 0.82);
      this.heroPos.x = THREE.MathUtils.clamp(this.heroPos.x, -10.5, 10.5);
      this.heroPos.z = THREE.MathUtils.clamp(this.heroPos.z, -16.2, 13.5);
      this.playSkillSpriteAnim(['/assets/heroes/kaito_skills/ult_peacock_2_dash.png'], 0.42, 1.24, 0.12);
      this.vfx.spawnRingBurst(this.heroPos, 4.2, '#6EE7B7', 0.36, 0.16);
      soundManager.play('slash');
    }

    // Stage 3 (0.80s): Morning Peacock (Đấm liên hoàn tạo 10 cầu lửa đuôi công!)
    if (seq.stageTriggered < 3 && seq.elapsed >= 0.8) {
      seq.stageTriggered = 3;
      this.playSkillSpriteAnim(['/assets/heroes/kaito_skills/ult_peacock_3_punches.png'], 0.46, 1.32, 0);
      const fireCount = this.heroPassives.enhancedSkills ? 12 : 10;
      const fireDmg = Math.round(this.getEffectiveAttack() * 1.05 * skillMult);
      for (let i = 0; i < fireCount; i++) {
        const ang = (i / fireCount) * Math.PI * 2;
        this.spawnProjectile(
          this.heroPos,
          ang,
          15.5,
          fireDmg,
          2.0,
          i % 2 === 0 ? '#FF8C00' : '#FFD54F',
          'fire',
          undefined,
          Math.max(8, Math.round(fireDmg * 0.22)),
        );
      }
      this.vfx.spawnParticles(this.heroPos, '#FF9800', 22, 6.8, 1.2);
      this.vfx.spawnFloatingText(this.heroPos, '🦚 TRIỀU KHỔNG TƯỚC!', '#FFD54F', true);
      soundManager.play('slash');
    }

    // Stage 4 (1.25s): Bùng nổ cuối (Circular fire explosion + knock-up!)
    if (seq.stageTriggered < 4 && seq.elapsed >= 1.25) {
      seq.stageTriggered = 4;
      this.playSkillSpriteAnim(['/assets/heroes/kaito_skills/ult_peacock_4_boom.png'], 0.48, 1.42, 0);
      const boomRadius = 6.2 * (this.heroPassives.enhancedSkills ? 1.2 : 1.0);
      const boomDmg = Math.round(this.getEffectiveAttack() * 2.4 * skillMult);
      this.vfx.spawnRingBurst(this.heroPos, boomRadius, '#FF6B00', 0.55, 0.22);
      this.vfx.spawnRingBurst(this.heroPos, boomRadius * 0.72, '#FFE066', 0.42, 0.26);
      this.vfx.spawnParticles(this.heroPos, '#FF5722', 26, 7.6, 1.45);
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        if (Math.hypot(e.pos.x - this.heroPos.x, e.pos.z - this.heroPos.z) <= boomRadius + e.config.radius) {
          e.stunTimer = Math.max(e.stunTimer, 1.0);
          e.knockupTimer = Math.max(e.knockupTimer, 0.62);
          e.burnTimer = 2.6;
          e.burnDamage = Math.max(e.burnDamage, Math.round(boomDmg * 0.16));
          this.damageEnemy(e, boomDmg, '#FFE066', true, undefined, 'fire');
        }
      }
      soundManager.play('hit');
    }

    if (seq.elapsed >= 1.72) {
      this.morningPeacockSeq = null;
    }
  }

  /**
   * Kaito's 3 Evolvable Taijutsu Skills (Lv1 -> Lv3 -> Lv5 -> Lv6 Evolution!)
   * 1. Konoha Whirlwind (Lá Xoáy Phong -> Lv6 Beast Mode Hổ Xanh)
   * 2. Dynamic Entry (Nhập Thân Tốc Kích -> Lv6 Flash Impact)
   * 3. Leaf Rising Wind (Mộc Diệp Thăng Phong -> Lv6 Sky Breaker)
   */
  private updateKaitoTaijutsuSkills(dt: number): void {
    if (this.heroConfig.id !== 'kaito_monk' || this.enemies.length === 0 || this.morningPeacockSeq) {
      return;
    }

    const cdMult = 1 - this.heroPassives.skillCooldownReductionPct;
    const skillMult =
      1 +
      computePassiveBonuses(this.skills).damageBonus * 0.5 +
      this.heroPassives.skillDmgPct +
      this.heroPassives.aoeDmgPct;
    const enhRadius = this.heroPassives.enhancedSkills ? 1.2 : 1.0;

    // 1. Konoha Whirlwind – Lá Xoáy Phong
    const ww = this.skills.find((s) => s.id === 'konoha_whirlwind');
    if (ww) {
      this.whirlwindCooldown -= dt;
      if (this.whirlwindCooldown <= 0) {
        const data = getSkillLevelData('konoha_whirlwind', ww.level);
        const radius = (data?.aoeRadius ?? 3.6) * enhRadius;
        const foe = this.findNearestEnemy(this.heroPos, radius + 1.4);
        if (foe) {
          this.whirlwindCooldown = (data?.cooldown ?? 2.4) * cdMult;
          this.heroFacing = Math.atan2(foe.pos.x - this.heroPos.x, foe.pos.z - this.heroPos.z);
          const dmg = Math.round(((data?.damage ?? 48) + this.getEffectiveAttack() * 0.85) * skillMult);

          if (ww.level >= 6) {
            this.playSkillSpriteAnim(
              [
                '/assets/heroes/kaito_skills/whirlwind_lv5.png',
                '/assets/heroes/kaito_skills/whirlwind_lv6_tiger.png',
              ],
              0.56,
              1.38,
              0.08,
            );
            this.vfx.spawnRingBurst(this.heroPos, radius, '#4ADE80', 0.48, 0.2);
            this.vfx.spawnRingBurst(this.heroPos, radius * 0.7, '#A7F3D0', 0.36, 0.16);
            this.vfx.spawnParticles(this.heroPos, '#4ADE80', 18, 6.2, 1.15);
            this.vfx.spawnFloatingText(this.heroPos, '🐯 HỔ XANH XOÁY PHONG!', '#4ADE80', true);
          } else if (ww.level >= 5) {
            this.playSkillSpriteAnim(
              [
                '/assets/heroes/kaito_skills/whirlwind_lv3.png',
                '/assets/heroes/kaito_skills/whirlwind_lv5.png',
              ],
              0.48,
              1.22,
              0,
            );
            this.vfx.spawnRingBurst(this.heroPos, radius, '#86EFAC', 0.38, 0.18);
          } else if (ww.level >= 3) {
            this.playSkillSpriteAnim(
              [
                '/assets/heroes/kaito_skills/whirlwind_lv1.png',
                '/assets/heroes/kaito_skills/whirlwind_lv3.png',
              ],
              0.42,
              1.15,
              0,
            );
            this.vfx.spawnRingBurst(this.heroPos, radius, '#A7F3D0', 0.32, 0.16);
          } else {
            this.playSkillSpriteAnim(['/assets/heroes/kaito_skills/whirlwind_lv1.png'], 0.36, 1.12, 0);
            this.vfx.spawnRingBurst(this.heroPos, radius, '#D1FAE5', 0.28, 0.14);
          }

          soundManager.play('slash');
          for (let i = this.enemies.length - 1; i >= 0; i--) {
            const e = this.enemies[i];
            const dist = Math.hypot(e.pos.x - this.heroPos.x, e.pos.z - this.heroPos.z);
            if (dist <= radius + e.config.radius) {
              const kb = new THREE.Vector3(e.pos.x - this.heroPos.x, 0, e.pos.z - this.heroPos.z)
                .normalize()
                .multiplyScalar(e.config.isBoss ? 1.5 : ww.level >= 6 ? 7.5 : 5.0);
              this.damageEnemy(e, dmg, ww.level >= 6 ? '#4ADE80' : '#A7F3D0', ww.level >= 5, kb, 'wind');
            }
          }
          return;
        }
      }
    }

    // 2. Dynamic Entry – Nhập Thân Tốc Kích
    const de = this.skills.find((s) => s.id === 'dynamic_entry');
    if (de) {
      this.dynamicEntryCooldown -= dt;
      if (this.dynamicEntryCooldown <= 0) {
        const data = getSkillLevelData('dynamic_entry', de.level);
        const foe = this.findNearestEnemy(this.heroPos, 11.5);
        if (foe) {
          this.dynamicEntryCooldown = (data?.cooldown ?? 2.8) * cdMult;
          const radius = (data?.aoeRadius ?? 3.2) * enhRadius;
          const dmg = Math.round(((data?.damage ?? 56) + this.getEffectiveAttack() * 0.95) * skillMult);
          this.heroFacing = Math.atan2(foe.pos.x - this.heroPos.x, foe.pos.z - this.heroPos.z);

          if (de.level >= 6) {
            this.spawnHeroAfterimage('/assets/heroes/kaito_skills/dynamic_lv6_flash.png');
            this.spawnHeroAfterimage('/assets/heroes/kaito_skills/dynamic_lv1.png');
          } else {
            this.spawnHeroAfterimage('/assets/heroes/kaito_skills/dynamic_lv1.png');
          }
          this.heroPos.lerp(foe.pos, 0.58);
          this.heroPos.x = THREE.MathUtils.clamp(this.heroPos.x, -10.5, 10.5);
          this.heroPos.z = THREE.MathUtils.clamp(this.heroPos.z, -16.2, 13.5);

          if (de.level >= 6) {
            this.playSkillSpriteAnim(
              [
                '/assets/heroes/kaito_skills/dynamic_lv3.png',
                '/assets/heroes/kaito_skills/dynamic_lv6_flash.png',
              ],
              0.56,
              1.36,
              0.12,
            );
            this.vfx.spawnRingBurst(this.heroPos, radius, '#34D399', 0.44, 0.2);
            this.vfx.spawnParticles(this.heroPos, '#6EE7B7', 16, 6.0, 1.1);
            this.vfx.spawnFloatingText(this.heroPos, '⚡ FLASH IMPACT!', '#6EE7B7', true);
          } else if (de.level >= 5) {
            this.playSkillSpriteAnim(
              [
                '/assets/heroes/kaito_skills/dynamic_lv1.png',
                '/assets/heroes/kaito_skills/dynamic_lv5.png',
              ],
              0.48,
              1.2,
              0.78,
            );
            this.vfx.spawnRingBurst(this.heroPos, radius, '#FDE68A', 0.36, 0.16);
          } else if (de.level >= 3) {
            this.playSkillSpriteAnim(
              [
                '/assets/heroes/kaito_skills/dynamic_lv1.png',
                '/assets/heroes/kaito_skills/dynamic_lv3.png',
              ],
              0.42,
              1.16,
              0.25,
            );
          } else {
            this.playSkillSpriteAnim(['/assets/heroes/kaito_skills/dynamic_lv1.png'], 0.36, 1.15, 0.12);
          }

          soundManager.play('slash');
          for (let i = this.enemies.length - 1; i >= 0; i--) {
            const e = this.enemies[i];
            if (Math.hypot(e.pos.x - this.heroPos.x, e.pos.z - this.heroPos.z) <= radius + e.config.radius) {
              e.stunTimer = Math.max(e.stunTimer, de.level >= 5 ? 0.95 : 0.65);
              this.damageEnemy(e, dmg, '#FFE082', de.level >= 5, undefined, 'physical');
            }
          }
          return;
        }
      }
    }

    // 3. Leaf Rising Wind – Mộc Diệp Thăng Phong
    const rw = this.skills.find((s) => s.id === 'leaf_rising_wind');
    if (rw) {
      this.risingWindCooldown -= dt;
      if (this.risingWindCooldown <= 0) {
        const data = getSkillLevelData('leaf_rising_wind', rw.level);
        const radius = (data?.aoeRadius ?? 3.4) * enhRadius;
        const foe = this.findNearestEnemy(this.heroPos, radius + 1.5);
        if (foe) {
          this.risingWindCooldown = (data?.cooldown ?? 2.6) * cdMult;
          this.heroFacing = Math.atan2(foe.pos.x - this.heroPos.x, foe.pos.z - this.heroPos.z);
          const dmg = Math.round(((data?.damage ?? 52) + this.getEffectiveAttack() * 0.9) * skillMult);

          if (rw.level >= 6) {
            this.playSkillSpriteAnim(
              [
                '/assets/heroes/kaito_skills/rising_lv5.png',
                '/assets/heroes/kaito_skills/rising_lv6_skybreaker.png',
              ],
              0.58,
              1.38,
              0.55,
            );
            this.vfx.spawnRingBurst(this.heroPos, radius, '#FBBF24', 0.5, 0.22);
            this.vfx.spawnRingBurst(this.heroPos, radius * 0.68, '#FEF3C7', 0.38, 0.18);
            this.vfx.spawnParticles(this.heroPos, '#F59E0B', 20, 6.4, 1.25);
            this.vfx.spawnFloatingText(this.heroPos, '💥 SKY BREAKER!', '#FFE066', true);
          } else if (rw.level >= 5) {
            this.playSkillSpriteAnim(
              [
                '/assets/heroes/kaito_skills/rising_lv1.png',
                '/assets/heroes/kaito_skills/rising_lv5.png',
              ],
              0.5,
              1.24,
              0.72,
            );
            this.vfx.spawnRingBurst(this.heroPos, radius, '#A7F3D0', 0.36, 0.16);
          } else if (rw.level >= 3) {
            this.playSkillSpriteAnim(
              [
                '/assets/heroes/kaito_skills/rising_lv3_a.png',
                '/assets/heroes/kaito_skills/rising_lv3_b.png',
                '/assets/heroes/kaito_skills/rising_lv3_c.png',
              ],
              0.52,
              1.18,
              0.24,
            );
          } else {
            this.playSkillSpriteAnim(['/assets/heroes/kaito_skills/rising_lv1.png'], 0.38, 1.14, 0.18);
          }

          soundManager.play('slash');
          for (let i = this.enemies.length - 1; i >= 0; i--) {
            const e = this.enemies[i];
            if (Math.hypot(e.pos.x - this.heroPos.x, e.pos.z - this.heroPos.z) <= radius + e.config.radius) {
              e.knockupTimer = Math.max(e.knockupTimer, rw.level >= 6 ? 0.72 : 0.55);
              e.stunTimer = Math.max(e.stunTimer, 0.65);
              this.damageEnemy(e, dmg, '#86EFAC', rw.level >= 5, undefined, 'wind');
            }
          }
        }
      }
    }
  }

  private updateSupportCompanions(dt: number): void {
    for (const comp of this.companions) {
      const targetPos = new THREE.Vector3(
        this.heroPos.x + Math.cos(this.heroFacing + comp.offsetAngle) * 1.9,
        0,
        this.heroPos.z + Math.sin(this.heroFacing + comp.offsetAngle) * 1.9,
      );
      const dx = targetPos.x - comp.pos.x;
      const dz = targetPos.z - comp.pos.z;
      const dist = Math.hypot(dx, dz);
      const moving = dist > 0.25;
      if (moving) {
        comp.pos.x += dx * Math.min(1, dt * 5.2);
        comp.pos.z += dz * Math.min(1, dt * 5.2);
        if (!comp.rig.isBillboardSprite) {
          comp.rig.root.rotation.y = Math.atan2(dx, dz);
        }
      }
      comp.rig.root.position.copy(comp.pos);
      comp.rig.updateAnimation(dt, {
        isMoving: moving,
        speedRatio: 1,
        attackProgress: 0,
        isDead: false,
        deathProgress: 0,
        camera: this.camera,
        facingX: dx,
      });

      comp.attackCooldown -= dt;
      if (comp.attackCooldown <= 0) {
        const foe = this.findNearestEnemy(comp.pos, 9.0);
        if (foe) {
          comp.attackCooldown = 1.45;
          const ang = Math.atan2(foe.pos.x - comp.pos.x, foe.pos.z - comp.pos.z);
          if (!comp.rig.isBillboardSprite) {
            comp.rig.root.rotation.y = ang;
          }
          const dmg = Math.round(this.getEffectiveAttack() * 0.48);
          this.spawnProjectile(
            comp.pos,
            ang,
            13.5,
            dmg,
            1.1,
            comp.config.appearance.weaponGlowColor,
            comp.config.element,
          );
        }
      }
    }
  }

  private updateActivePet(dt: number): void {
    if (!this.petConfig || !this.petRig) return;

    const desiredX = this.heroPos.x + Math.cos(this.animClock * 1.4) * 1.15 + 0.65;
    const desiredZ = this.heroPos.z + Math.sin(this.animClock * 1.4) * 0.85 + 0.55;
    this.petPos.x += (desiredX - this.petPos.x) * Math.min(1, dt * 6.0);
    this.petPos.z += (desiredZ - this.petPos.z) * Math.min(1, dt * 6.0);
    this.petRig.root.position.copy(this.petPos);

    if (this.petAttackRecoil > 0) {
      this.petAttackRecoil = Math.max(0, this.petAttackRecoil - dt * 3.5);
    }

    this.petCooldown -= dt;
    if (this.petCooldown <= 0 && this.enemies.length > 0) {
      const foe = this.findNearestEnemy(this.petPos, 11.5);
      if (foe) {
        this.petCooldown = this.petConfig.skillCooldown;
        this.petAttackRecoil = 1.0;
        const ang = Math.atan2(foe.pos.x - this.petPos.x, foe.pos.z - this.petPos.z);
        this.petRig.root.rotation.y = ang;
        const dmg = Math.max(8, Math.round(this.getEffectiveAttack() * this.petConfig.attackRatio));
        this.spawnProjectile(
          new THREE.Vector3(this.petPos.x, 1.2, this.petPos.z),
          ang,
          14.5,
          dmg,
          this.petConfig.archetype === 'ember_dragon' ? 2.0 : 1.2,
          this.petConfig.palette.glow,
          this.petConfig.element,
          this.petConfig.chillSlow,
        );
        if (this.petConfig.healHeroPct && this.heroHp < this.heroMaxHp) {
          const healAmt = Math.max(6, Math.round(this.heroMaxHp * this.petConfig.healHeroPct));
          this.heroHp = Math.min(this.heroMaxHp, this.heroHp + healAmt);
          this.vfx.spawnFloatingText(this.heroPos, `+${healAmt} HP`, '#86EFAC', false);
        }
      }
    }

    this.petRig.updateAnimation(dt, this.petAttackRecoil);
  }

  private updateTowersAndSoldiers(dt: number): void {
    // 1. Magic Towers auto-shoot
    const towerCfg = getBuildingById('magic_tower');
    for (const slot of this.buildingSlots) {
      if (slot.buildingId !== 'magic_tower' || slot.level <= 0) continue;
      slot.attackCooldown -= dt;
      if (slot.attackCooldown > 0) continue;
      const lvl = towerCfg.levels[slot.level - 1];
      const foe = this.findNearestEnemy(slot.pos, lvl.attackRange ?? 11);
      if (!foe) continue;

      slot.attackCooldown = lvl.attackCooldown ?? 1.0;
      const ang = Math.atan2(foe.pos.x - slot.pos.x, foe.pos.z - slot.pos.z);
      const origin = new THREE.Vector3(slot.pos.x, 2.5, slot.pos.z);
      this.spawnProjectile(origin, ang, 15.5, lvl.damage ?? 24, 1.0, '#7CE8FF', 'light');
    }

    // 2. Chibi Barracks Soldiers patrol & auto-attack nearby enemies
    for (const sol of this.barracksSoldiers) {
      sol.phase += dt * 8;
      sol.attackCooldown = Math.max(0, sol.attackCooldown - dt);
      const homeSlot = this.buildingSlots.find((s) => s.slotIndex === sol.slotIndex);
      const anchor = homeSlot ? homeSlot.pos : new THREE.Vector3(0, 0, 0);

      const foe = this.findNearestEnemy(sol.pos, 9.5);
      if (foe) {
        const dx = foe.pos.x - sol.pos.x;
        const dz = foe.pos.z - sol.pos.z;
        const dist = Math.hypot(dx, dz) || 0.001;
        if (dist > foe.config.radius + 0.85) {
          sol.pos.x += (dx / dist) * 4.4 * dt;
          sol.pos.z += (dz / dist) * 4.4 * dt;
          sol.mesh.position.set(sol.pos.x, Math.abs(Math.sin(sol.phase)) * 0.14, sol.pos.z);
        } else if (sol.attackCooldown <= 0) {
          sol.attackCooldown = 0.85;
          this.damageEnemy(foe, sol.attack, '#FFB3D9', false);
        }
        sol.mesh.rotation.y = Math.atan2(dx, dz);
      } else {
        const dx = anchor.x + Math.cos(sol.phase * 0.25) * 1.8 - sol.pos.x;
        const dz = anchor.z + Math.sin(sol.phase * 0.25) * 1.8 - sol.pos.z;
        sol.pos.x += dx * Math.min(1, dt * 3);
        sol.pos.z += dz * Math.min(1, dt * 3);
        sol.mesh.position.set(sol.pos.x, Math.abs(Math.sin(sol.phase * 0.5)) * 0.08, sol.pos.z);
        sol.mesh.rotation.y = Math.atan2(dx, dz);
      }
    }
  }

  private spawnProjectile(
    origin: THREE.Vector3,
    angle: number,
    speed: number,
    damage: number,
    aoeRadius: number,
    color: string,
    element: ElementId = 'physical',
    chillSlow?: number,
    burnDmg?: number,
    isEnemyProjectile = false,
  ): void {
    const mesh = new THREE.Group();
    const coreMat = createToonMaterial({
      color,
      emissive: color,
      emissiveIntensity: isEnemyProjectile ? 0.55 : 0.9,
    });
    const coreRadius = isEnemyProjectile ? 0.42 : 0.28;
    const core = createOutlinedMesh(
      new THREE.SphereGeometry(coreRadius, 10, 10),
      coreMat,
      '#4A3050',
      0.05,
      false,
    );
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(coreRadius * 1.45, 10, 10),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.4,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    mesh.add(core, halo);
    const startPos = new THREE.Vector3(origin.x, Math.max(1.0, origin.y), origin.z);
    mesh.position.copy(startPos);
    this.scene.add(mesh);

    this.projectiles.push({
      mesh,
      pos: startPos,
      vel: new THREE.Vector3(Math.sin(angle) * speed, 0, Math.cos(angle) * speed),
      damage,
      aoeRadius,
      color,
      element,
      chillSlow,
      burnDmg,
      isEnemyProjectile,
      age: 0,
    });
  }

  private updateProjectiles(dt: number): void {
    const mainHall = this.buildingSlots[0];
    const passive = computePassiveBonuses(this.skills);

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);
      p.mesh.rotation.y += dt * 10;

      if (p.isEnemyProjectile) {
        const hitHero = Math.hypot(this.heroPos.x - p.pos.x, this.heroPos.z - p.pos.z) <= 0.92;
        const hitHall =
          mainHall &&
          mainHall.hp > 0 &&
          Math.hypot(mainHall.pos.x - p.pos.x, mainHall.pos.z - p.pos.z) <= 1.9;
        if (hitHero || hitHall || p.age >= 2.6) {
          if (hitHero) {
            this.vfx.spawnParticles(p.pos, p.color, 8, 4.2, 0.9);
            this.damageHero(p.damage, passive.damageReduction);
          } else if (hitHall && !this.devSettings.godMode) {
            this.vfx.spawnParticles(p.pos, p.color, 8, 4.2, 0.9);
            mainHall.hp = Math.max(0, mainHall.hp - p.damage);
            if (mainHall.hp <= 0) {
              this.finishRun(false);
            }
          }
          this.scene.remove(p.mesh);
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      let hitEnemy: EnemyEntity | null = null;
      for (const e of this.enemies) {
        if (Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) <= e.config.radius + 0.45) {
          hitEnemy = e;
          break;
        }
      }

      if (hitEnemy || p.age >= 2.0) {
        if (hitEnemy) {
          if (p.aoeRadius > 1.2) {
            this.vfx.spawnRingBurst(p.pos, p.aoeRadius, p.color, 0.34, 0.2);
          }
          this.vfx.spawnParticles(p.pos, p.color, 8, 4.5, 0.95);
          for (let j = this.enemies.length - 1; j >= 0; j--) {
            const e = this.enemies[j];
            if (Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) <= p.aoeRadius + e.config.radius) {
              if (p.chillSlow) {
                e.chillTimer = Math.max(e.chillTimer, 1.6);
                e.chillFactor = Math.max(e.chillFactor, p.chillSlow);
              }
              if (p.burnDmg) {
                e.burnTimer = 2.2;
                e.burnDamage = Math.max(e.burnDamage, p.burnDmg);
                if (e.burnTickTimer <= 0) e.burnTickTimer = 0.55;
              }
              this.damageEnemy(e, p.damage, p.color, false, undefined, p.element);
            }
          }
        }
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private rebuildOrbitBlades(): void {
    for (const b of this.orbitBlades) {
      this.orbitGroup.remove(b);
    }
    this.orbitBlades = [];

    const state = this.skills.find((s) => s.id === 'orbit_blades');
    if (!state) return;
    const codexMods = getSkillCodexCombatMods(this.skillCodex, 'orbit_blades');
    const count = (getSkillLevelData('orbit_blades', state.level)?.count ?? 2) + codexMods.extraCount;
    const bladeMat = createToonMaterial({ color: '#B8F7D4', emissive: '#52C79A', emissiveIntensity: 0.72 });
    const hiltMat = createToonMaterial({ color: '#FFD670' });

    for (let i = 0; i < count; i++) {
      const bladeWrap = new THREE.Group();
      bladeWrap.add(
        createOutlinedMesh(new THREE.BoxGeometry(0.18, 0.06, 1.05), bladeMat, '#2A5442', 0.05, false),
      );
      const hilt = createOutlinedMesh(new THREE.BoxGeometry(0.42, 0.08, 0.14), hiltMat, '#2A5442', 0.05, false);
      hilt.position.z = -0.45;
      bladeWrap.add(hilt);
      this.orbitGroup.add(bladeWrap);
      this.orbitBlades.push(bladeWrap);
    }
  }

  private updateOrbitBlades(dt: number): void {
    const state = this.skills.find((s) => s.id === 'orbit_blades');
    if (!state) return;
    const data = getSkillLevelData('orbit_blades', state.level);
    if (!data) return;

    const codexMods = getSkillCodexCombatMods(this.skillCodex, 'orbit_blades');
    const count = this.orbitBlades.length;
    const radius = (data.radius ?? 2.5) * codexMods.radiusMult;
    const speed = data.speed ?? 3.0;
    const damage = Math.round(
      (data.damage ?? 18) *
        (1 + computePassiveBonuses(this.skills).damageBonus * 0.5 + this.metaBonuses.elementalDmgBonus) *
        codexMods.damageMult,
    );

    this.orbitAngle += dt * speed;
    this.orbitGroup.position.set(this.heroPos.x, 0.85, this.heroPos.z);

    for (let i = 0; i < count; i++) {
      const ang = this.orbitAngle + (i / count) * Math.PI * 2;
      const bx = Math.cos(ang) * radius;
      const bz = Math.sin(ang) * radius;
      this.orbitBlades[i].position.set(bx, 0, bz);
      this.orbitBlades[i].rotation.y = -ang;

      const wx = this.heroPos.x + bx;
      const wz = this.heroPos.z + bz;
      for (let j = this.enemies.length - 1; j >= 0; j--) {
        const e = this.enemies[j];
        if (e.orbitHitCooldown > 0) continue;
        if (Math.hypot(e.pos.x - wx, e.pos.z - wz) <= e.config.radius + 0.65) {
          e.orbitHitCooldown = 0.34;
          const kb = new THREE.Vector3(e.pos.x - this.heroPos.x, 0, e.pos.z - this.heroPos.z)
            .normalize()
            .multiplyScalar(e.config.isBoss ? 0.6 : 2.8);
          this.damageEnemy(e, damage, '#A7F3D0', false, kb, 'wind');
        }
      }
    }
  }

  private updateFireballs(dt: number): void {
    const state = this.skills.find((s) => s.id === 'fireball');
    if (!state) return;
    const data = getSkillLevelData('fireball', state.level);
    if (!data) return;

    this.fireballCooldown -= dt;
    if (this.fireballCooldown > 0 || this.enemies.length === 0) return;

    const target = this.findNearestEnemy(this.heroPos, 13.5);
    if (!target) return;

    const codexMods = getSkillCodexCombatMods(this.skillCodex, 'fireball');
    this.fireballCooldown = (data.cooldown ?? 2.0) * (1 - this.heroPassives.skillCooldownReductionPct);
    const count = (data.count ?? 1) + codexMods.extraCount + (this.heroPassives.enhancedSkills ? 1 : 0);
    const speed = data.speed ?? 11;
    const damage = Math.round(
      (data.damage ?? 34) *
        (1 +
          computePassiveBonuses(this.skills).damageBonus * 0.5 +
          this.metaBonuses.elementalDmgBonus +
          this.heroPassives.skillDmgPct +
          this.heroPassives.aoeDmgPct) *
        codexMods.damageMult,
    );
    const aoeRadius = (data.aoeRadius ?? 2.0) * (this.heroPassives.enhancedSkills ? 1.2 : 1.0);
    const burnDmg = codexMods.burnDot ? Math.max(5, Math.round(damage * 0.28)) : undefined;

    const baseAngle = Math.atan2(target.pos.x - this.heroPos.x, target.pos.z - this.heroPos.z);
    for (let i = 0; i < count; i++) {
      const spread = count === 1 ? 0 : (i - (count - 1) / 2) * 0.24;
      this.spawnProjectile(
        this.heroPos,
        baseAngle + spread,
        speed,
        damage,
        aoeRadius,
        '#FF9E8A',
        'fire',
        undefined,
        burnDmg,
      );
    }
  }

  private updateChainLightning(dt: number): void {
    const state = this.skills.find((s) => s.id === 'chain_lightning');
    if (!state) return;
    const data = getSkillLevelData('chain_lightning', state.level);
    if (!data) return;

    this.lightningCooldown -= dt;
    if (this.lightningCooldown > 0 || this.enemies.length === 0) return;

    const first = this.findNearestEnemy(this.heroPos, data.range ?? 8.0);
    if (!first) return;

    const codexMods = getSkillCodexCombatMods(this.skillCodex, 'chain_lightning');
    this.lightningCooldown = data.cooldown ?? 2.2;
    const maxChains = data.chains ?? 3;
    const damage = Math.round(
      (data.damage ?? 28) *
        (1 + computePassiveBonuses(this.skills).damageBonus * 0.5 + this.metaBonuses.elementalDmgBonus) *
        codexMods.damageMult,
    );

    const hitSet = new Set<number>([first.uid]);
    const chainTargets: EnemyEntity[] = [first];
    let curr = first;

    while (chainTargets.length < maxChains) {
      let bestNext: EnemyEntity | null = null;
      let bestDist = 6.2;
      for (const e of this.enemies) {
        if (hitSet.has(e.uid)) continue;
        const d = Math.hypot(e.pos.x - curr.pos.x, e.pos.z - curr.pos.z);
        if (d < bestDist) {
          bestDist = d;
          bestNext = e;
        }
      }
      if (!bestNext) break;
      chainTargets.push(bestNext);
      hitSet.add(bestNext.uid);
      curr = bestNext;
    }

    this.vfx.spawnLightningChain([
      new THREE.Vector3(this.heroPos.x, 1.2, this.heroPos.z),
      ...chainTargets.map((e) => new THREE.Vector3(e.pos.x, 0.9, e.pos.z)),
    ]);

    for (const target of chainTargets) {
      if (codexMods.paralyzeSlow) {
        target.chillTimer = Math.max(target.chillTimer, 1.5);
        target.chillFactor = Math.max(target.chillFactor, 0.25);
      }
      this.vfx.spawnParticles(target.pos, '#FFF07C', 5, 3.8, 0.85);
      this.damageEnemy(target, damage, '#FFF07C', false, undefined, 'lightning');
    }
  }

  private rebuildFrostShieldVisual(): void {
    if (this.frostRingMesh) {
      this.scene.remove(this.frostRingMesh);
      this.frostRingMesh = null;
    }
    const state = this.skills.find((s) => s.id === 'frost_shield');
    if (!state) return;
    const codexMods = getSkillCodexCombatMods(this.skillCodex, 'frost_shield');
    const radius = (getSkillLevelData('frost_shield', state.level)?.radius ?? 2.9) * codexMods.radiusMult;

    const group = new THREE.Group();
    const disc = new THREE.Mesh(
      new THREE.RingGeometry(radius - 0.14, radius, 40),
      new THREE.MeshBasicMaterial({ color: '#9CE3F8', side: THREE.DoubleSide, transparent: true, opacity: 0.72 }),
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.08;
    group.add(disc);

    const fill = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 36),
      new THREE.MeshBasicMaterial({ color: '#BCEEFF', transparent: true, opacity: 0.14, depthWrite: false }),
    );
    fill.rotation.x = -Math.PI / 2;
    fill.position.y = 0.06;
    group.add(fill);

    const crystalMat = createToonMaterial({ color: '#DDF6FF', emissive: '#7DD3FC', emissiveIntensity: 0.6 });
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const crystal = createOutlinedMesh(new THREE.OctahedronGeometry(0.2, 0), crystalMat, '#2B4A62', 0.04, false);
      crystal.position.set(Math.cos(ang) * radius, 0.45, Math.sin(ang) * radius);
      group.add(crystal);
    }

    this.frostRingMesh = group;
    this.scene.add(group);
  }

  private updateFrostShield(dt: number): void {
    const state = this.skills.find((s) => s.id === 'frost_shield');
    if (!state) return;
    const data = getSkillLevelData('frost_shield', state.level);
    if (!data) return;

    if (this.frostRingMesh) {
      this.frostRingMesh.position.set(this.heroPos.x, 0, this.heroPos.z);
      this.frostRingMesh.rotation.y += dt * 1.1;
    }

    this.frostTickTimer -= dt;
    if (this.frostTickTimer > 0) return;
    this.frostTickTimer = data.tickInterval ?? 0.6;
    this.frostPulseCounter += 1;

    const codexMods = getSkillCodexCombatMods(this.skillCodex, 'frost_shield');
    const radius = (data.radius ?? 2.9) * codexMods.radiusMult;
    const damage = Math.round(
      (data.damage ?? 12) *
        (1 + computePassiveBonuses(this.skills).damageBonus * 0.4 + this.metaBonuses.elementalDmgBonus) *
        codexMods.damageMult,
    );
    const slow = data.slow ?? 0.3;
    const triggerFreeze = codexMods.freezePulse && this.frostPulseCounter % 3 === 0;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (Math.hypot(e.pos.x - this.heroPos.x, e.pos.z - this.heroPos.z) <= radius + e.config.radius) {
        e.chillTimer = Math.max(e.chillTimer, 1.4);
        e.chillFactor = Math.max(e.chillFactor, slow);
        if (triggerFreeze && !e.config.isBoss) {
          e.stunTimer = Math.max(e.stunTimer, 0.8);
          this.vfx.spawnFloatingText(e.pos, '❄️ ĐÓNG BĂNG!', '#BAE6FD', false);
        }
        this.damageEnemy(e, damage, '#9CE3F8', false, undefined, 'ice');
      }
    }
  }

  // ==================== ROUND SUB-WAVE SPAWNER ====================

  /**
   * ALL enemies pour in from the TOP END Spawn Gate (z = -17.2 .. -19.4)
   * and advance south (+Z) toward the Hero & Nhà Chính at the opposite end!
   */
  private updateRoundSpawner(): void {
    for (let i = this.pendingSubWaves.length - 1; i >= 0; i--) {
      const sw = this.pendingSubWaves[i];
      if (this.roundClock < sw.triggerTime) continue;

      this.pendingSubWaves.splice(i, 1);
      // Spread wave enemies in clean arcs/rows so monsters never clump into a blob!
      const flatQueue: string[] = [];
      for (const group of sw.enemies) {
        for (let k = 0; k < group.count; k++) flatQueue.push(group.id);
      }
      const perRow = Math.min(5, Math.max(2, flatQueue.length));
      flatQueue.forEach((enemyId, idx) => {
        const row = Math.floor(idx / perRow);
        const col = idx % perRow;
        const rowCount = Math.min(perRow, flatQueue.length - row * perRow);
        const normX = rowCount <= 1 ? 0 : col / (rowCount - 1) - 0.5;
        const arcOffset = Math.cos(normX * Math.PI) * 1.35;
        const sx = normX * 12.6 + (Math.random() - 0.5) * 0.8;
        const sz = -16.8 - row * 2.1 - arcOffset + (Math.random() - 0.5) * 0.4;
        const pos = new THREE.Vector3(sx, 0, sz);
        const ent = this.spawnEnemy(enemyId, sw.hpScale, sw.atkScale, pos);
        if (ent.config.isBoss) {
          ent.pos.set(0, 0, -17.5);
          ent.rig.root.position.copy(ent.pos);
          this.bossEntity = ent;
          this.vfx.spawnRingBurst(ent.pos, 5.4, '#FF9EBB', 0.65, 0.16);
        }
      });
    }
  }

  private spawnEnemy(
    enemyId: string,
    hpScale: number,
    atkScale: number,
    pos: THREE.Vector3,
  ): EnemyEntity {
    const config = getEnemyById(enemyId);
    const rig = buildEnemyMesh(config, this.devSettings.useGlbModels);
    rig.root.position.copy(pos);
    this.scene.add(rig.root);
    this.seenEnemyIds.add(enemyId);

    const maxHp = Math.round(config.stats.maxHp * hpScale);
    const entity: EnemyEntity = {
      uid: this.nextEnemyUid++,
      config,
      rig,
      pos: pos.clone(),
      hp: maxHp,
      maxHp,
      attack: Math.round(config.stats.attack * atkScale),
      moveSpeed: config.stats.moveSpeed,
      hitFlashTimer: 0,
      hitAnimTimer: 0,
      attackAnimTimer: 0,
      chillTimer: 0,
      chillFactor: 0,
      stunTimer: 0,
      knockupTimer: 0,
      burnTimer: 0,
      burnTickTimer: 0,
      burnDamage: 0,
      knockback: new THREE.Vector3(),
      orbitHitCooldown: 0,
      bossState: 'chase',
      bossTimer: config.bossAbilities?.slamCooldown ?? 4.5,
      bossSplitDone: false,
      bossDashVel: new THREE.Vector3(),
    };
    this.enemies.push(entity);
    return entity;
  }

  private updateDyingEnemies(dt: number): void {
    for (let i = this.dyingEnemies.length - 1; i >= 0; i--) {
      const d = this.dyingEnemies[i];
      d.timer -= dt;
      d.rig.updateAnimation(dt, 1, false);
      if (d.timer <= 0) {
        this.scene.remove(d.rig.root);
        this.vfx.spawnParticles(
          d.pos,
          d.color,
          d.isBoss ? 28 : 10,
          d.isBoss ? 7.2 : 4.4,
          d.isBoss ? 1.55 : 0.95,
        );
        this.dyingEnemies.splice(i, 1);
      }
    }
  }

  private updateEnemies(dt: number, heroDamageReduction: number): void {
    const mainHall = this.buildingSlots[0];

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];

      if (e.orbitHitCooldown > 0) e.orbitHitCooldown = Math.max(0, e.orbitHitCooldown - dt);
      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer -= dt;
        if (e.hitFlashTimer <= 0) e.rig.setHitFlash(false);
      }
      if (e.hitAnimTimer > 0) e.hitAnimTimer = Math.max(0, e.hitAnimTimer - dt);
      if (e.attackAnimTimer > 0) e.attackAnimTimer = Math.max(0, e.attackAnimTimer - dt);
      if (e.chillTimer > 0) {
        e.chillTimer = Math.max(0, e.chillTimer - dt);
        if (e.chillTimer <= 0) e.chillFactor = 0;
      }
      if (e.stunTimer > 0) {
        e.stunTimer = Math.max(0, e.stunTimer - dt);
      }

      // Burn DoT from Fireball Skill Codex Tier 3+
      if (e.burnTimer > 0) {
        e.burnTimer = Math.max(0, e.burnTimer - dt);
        e.burnTickTimer -= dt;
        if (e.burnTickTimer <= 0 && e.burnDamage > 0) {
          e.burnTickTimer = 0.55;
          this.damageEnemy(e, e.burnDamage, '#FF8A65', false, undefined, 'fire');
          if (e.hp <= 0) {
            i = Math.max(-1, i - 1);
            continue;
          }
        }
      }

      // Slime King Boss unique mechanic: Split & summon 2 slimes at 50% HP!
      if (e.config.archetype === 'slime_boss' && !e.bossSplitDone && e.hp <= e.maxHp * 0.5) {
        e.bossSplitDone = true;
        this.vfx.spawnRingBurst(e.pos, 4.4, '#FFB3D9', 0.55, 0.2);
        this.vfx.spawnFloatingText(e.pos, '👑 PHÂN THÂN SLIME!', '#FF9EBB', true);
        const offsets = [-1.9, 1.9];
        for (const ox of offsets) {
          const spawnPos = new THREE.Vector3(
            THREE.MathUtils.clamp(e.pos.x + ox, -10.2, 10.2),
            0,
            THREE.MathUtils.clamp(e.pos.z + 0.8, -18.5, 12.5),
          );
          this.spawnEnemy('slime_meadow', 1.15, 1.0, spawnPos);
        }
      }

      // March south toward Nhà Chính at the bottom end, aggroing Hero when Hero intercepts within 7.5u!
      const distHero = Math.hypot(this.heroPos.x - e.pos.x, this.heroPos.z - e.pos.z);
      const distHall = Math.hypot(mainHall.pos.x - e.pos.x, mainHall.pos.z - e.pos.z);
      const targetHall = mainHall.hp > 0 && distHero > 7.5;
      const targetPos = targetHall ? mainHall.pos : this.heroPos;

      const toX = targetPos.x - e.pos.x;
      const toZ = targetPos.z - e.pos.z;
      const distToTarget = Math.hypot(toX, toZ) || 0.001;

      let speedMult = e.stunTimer > 0 ? 0.04 : 1 - e.chillFactor;

      // Distinct Boss Mechanics per Boss Archetype!
      if (e.config.isBoss && e.config.bossAbilities) {
        const ab = e.config.bossAbilities;
        e.bossTimer -= dt;

        if (e.bossState === 'chase') {
          const triggerDist = e.config.archetype === 'golem_boss' ? 11.5 : 9.0;
          if (e.bossTimer <= 0 && distHero < triggerDist) {
            e.bossState = 'telegraph';
            e.bossTimer = ab.slamTelegraphSeconds;
            if (e.rig.telegraphRing) e.rig.telegraphRing.visible = true;
          }
        } else if (e.bossState === 'telegraph') {
          speedMult = 0.12;
          const progress = 1 - Math.max(0, e.bossTimer / ab.slamTelegraphSeconds);
          if (e.rig.telegraphRing) {
            const mat = e.rig.telegraphRing.material as THREE.MeshBasicMaterial;
            mat.opacity = 0.22 + progress * 0.48;
            const pulse = 0.72 + progress * 0.28;
            e.rig.telegraphRing.scale.set(pulse, pulse, 1);
          }

          if (e.bossTimer <= 0) {
            if (e.rig.telegraphRing) e.rig.telegraphRing.visible = false;
            e.attackAnimTimer = 0.5;

            if (e.config.archetype === 'wolf_boss') {
              // Moon Wolf: Rapid Frost-Moon Dash + Ice Shockwave!
              const dashAng = Math.atan2(this.heroPos.x - e.pos.x, this.heroPos.z - e.pos.z);
              e.bossDashVel.set(Math.sin(dashAng) * 16.5, 0, Math.cos(dashAng) * 16.5);
              this.vfx.spawnRingBurst(e.pos, ab.slamRadius, '#7DD3FC', 0.48, 0.18);
              this.vfx.spawnParticles(e.pos, '#BAE6FD', 18, 6.2, 1.35);
              this.vfx.spawnFloatingText(e.pos, '🌙 NGUYỆT ẢNH ĐỘT KÍCH!', '#BAE6FD', true);
              if (distHero <= ab.slamRadius + 0.5) {
                this.damageHero(Math.round(e.attack * ab.slamDamageMultiplier), heroDamageReduction);
              }
            } else if (e.config.archetype === 'golem_boss') {
              // Ancient Guardian: Earthquake Slam + 3-Way Ruin Boulder Barrage!
              const aimAng = Math.atan2(this.heroPos.x - e.pos.x, this.heroPos.z - e.pos.z);
              this.vfx.spawnRingBurst(e.pos, ab.slamRadius, '#FDBA74', 0.52, 0.18);
              this.vfx.spawnParticles(e.pos, '#FDE68A', 20, 6.5, 1.45);
              this.vfx.spawnFloatingText(e.pos, '☄️ ĐỊA CHẤN CỔ ĐẠI!', '#FDE68A', true);
              for (const spread of [-0.36, 0, 0.36]) {
                this.spawnProjectile(
                  e.pos,
                  aimAng + spread,
                  10.5,
                  Math.round(e.attack * 1.15),
                  1.2,
                  '#FB923C',
                  e.config.element,
                  undefined,
                  undefined,
                  true,
                );
              }
              if (distHero <= ab.slamRadius) {
                this.damageHero(Math.round(e.attack * ab.slamDamageMultiplier), heroDamageReduction);
              }
            } else {
              // Slime King: Royal Bounce Slam!
              this.vfx.spawnRingBurst(e.pos, ab.slamRadius, '#FF6B9D', 0.45, 0.16);
              this.vfx.spawnParticles(e.pos, '#FFA6B8', 16, 6.0, 1.35);
              if (distHero <= ab.slamRadius) {
                this.damageHero(Math.round(e.attack * ab.slamDamageMultiplier), heroDamageReduction);
              }
            }

            e.bossState = 'recover';
            e.bossTimer = 0.75;
          }
        } else if (e.bossState === 'recover') {
          speedMult = 0.35;
          if (e.bossTimer <= 0) {
            e.bossState = 'chase';
            e.bossTimer = ab.slamCooldown;
          }
        }
      }

      const step = e.moveSpeed * speedMult * dt;
      e.pos.x += (toX / distToTarget) * step;
      e.pos.z += (toZ / distToTarget) * step;

      if (e.bossDashVel.lengthSq() > 0.04) {
        e.pos.addScaledVector(e.bossDashVel, dt);
        e.bossDashVel.multiplyScalar(Math.max(0, 1 - dt * 4.5));
      }

      if (e.knockback.lengthSq() > 0.01) {
        e.pos.addScaledVector(e.knockback, dt);
        e.knockback.multiplyScalar(Math.max(0, 1 - dt * 10));
      }

      for (let j = i + 1; j < this.enemies.length; j++) {
        const other = this.enemies[j];
        const sx = e.pos.x - other.pos.x;
        const sz = e.pos.z - other.pos.z;
        const minSep = (e.config.radius + other.config.radius) * 0.85;
        const dSq = sx * sx + sz * sz;
        if (dSq > 0.0001 && dSq < minSep * minSep) {
          const d = Math.sqrt(dSq);
          const push = (minSep - d) * 0.45;
          const px = (sx / d) * push;
          const pz = (sz / d) * push;
          if (!e.config.isBoss) {
            e.pos.x += px;
            e.pos.z += pz;
          }
          if (!other.config.isBoss) {
            other.pos.x -= px;
            other.pos.z -= pz;
          }
        }
      }

      // Clamp inside vertical corridor bounds
      e.pos.x = THREE.MathUtils.clamp(e.pos.x, -11.0, 11.0);
      e.pos.z = THREE.MathUtils.clamp(e.pos.z, -19.8, 13.8);

      // Sync rigged animation state (Attack > Hit > Idle when stunned/telegraphing > Walk)
      if (e.attackAnimTimer > 0) {
        e.rig.setAnimState?.('attack');
      } else if (e.hitAnimTimer > 0) {
        e.rig.setAnimState?.('hit');
      } else if (e.stunTimer > 0 || e.bossState === 'telegraph') {
        e.rig.setAnimState?.('idle');
      } else {
        e.rig.setAnimState?.('walk');
      }

      // Parabolic Knock-Up height offset (Gate 5 Đỗ Môn hất tung!)
      let knockupY = 0;
      if (e.knockupTimer > 0) {
        e.knockupTimer = Math.max(0, e.knockupTimer - dt);
        const p = e.knockupTimer / 0.5;
        knockupY = Math.sin(Math.min(1, p) * Math.PI) * 1.75;
      }

      e.rig.root.position.set(e.pos.x, e.pos.y + knockupY, e.pos.z);
      if (!e.rig.isBillboardSprite) {
        e.rig.root.rotation.y = Math.atan2(toX, toZ);
      }
      e.rig.updateAnimation(dt, speedMult, e.chillTimer > 0, this.camera, toX);
      e.rig.updateHpBar?.(e.hp / Math.max(1, e.maxHp), this.camera);

      // Contact damage on Hero or Nhà Chính (triggers Attack/Bite animation!)
      if (distHero <= e.config.radius + 0.56) {
        e.attackAnimTimer = 0.42;
        this.damageHero(e.attack, heroDamageReduction);
      } else if (distHall <= e.config.radius + 1.95 && mainHall.hp > 0) {
        e.attackAnimTimer = 0.42;
        if (!this.devSettings.godMode) {
          mainHall.hp = Math.max(0, mainHall.hp - e.attack * 0.5 * dt);
          if (mainHall.hp <= 0) {
            this.vfx.spawnParticles(mainHall.pos, '#FFB3D9', 22, 6.0, 1.3);
            this.finishRun(false);
          }
        }
      }
    }
  }

  private damageEnemy(
    enemy: EnemyEntity,
    amount: number,
    textColor: string,
    isCrit: boolean,
    knockback?: THREE.Vector3,
    attackElement: ElementId = 'physical',
  ): void {
    const elemMult = getElementalMultiplier(attackElement, enemy.config.element);
    let finalDmg = Math.max(1, Math.round(amount * elemMult));
    if (enemy.config.isBoss && this.devSettings.oneHitBoss) {
      finalDmg = enemy.hp;
      isCrit = true;
    }

    enemy.hp -= finalDmg;
    enemy.hitFlashTimer = 0.1;
    enemy.hitAnimTimer = 0.24;
    enemy.rig.setHitFlash(true);
    if (knockback) enemy.knockback.copy(knockback);

    const elemBadge = elemMult > 1.01 ? ' ▲' : elemMult < 0.99 ? ' ▼' : '';
    const displayColor = elemMult > 1.01 ? '#FFE066' : elemMult < 0.99 ? '#CBD5E1' : textColor;
    this.vfx.spawnFloatingText(enemy.pos, `${finalDmg}${elemBadge}`, displayColor, isCrit || elemMult > 1.01);
    this.vfx.spawnParticles(enemy.pos, enemy.config.appearance.bodyColor, isCrit ? 6 : 3, 3.2, 0.7);
    soundManager.play('hit');

    if (enemy.hp <= 0) {
      this.handleEnemyDeath(enemy);
    }
  }

  /**
   * CORE ECONOMY & DEATH RULE:
   * - ZERO gold dropped from killing enemies! Gold comes ONLY from end-of-round fixed income + Mỏ Vàng/Nhà Chính.
   * - Directly grants EXP to player + floats gentle "+XX EXP" text.
   * - Plays brief Death animation on GLB enemies before dissolving into pastel particles.
   */
  private handleEnemyDeath(enemy: EnemyEntity): void {
    if (this.status === 'victory' || this.status === 'defeat') return;
    const idx = this.enemies.indexOf(enemy);
    if (idx === -1) return;

    this.enemies.splice(idx, 1);
    this.kills += 1;

    if (enemy.rig.setAnimState) {
      enemy.rig.setAnimState('death');
      enemy.rig.updateHpBar?.(0, this.camera);
      this.dyingEnemies.push({
        rig: enemy.rig,
        pos: enemy.pos.clone(),
        color: enemy.config.appearance.bodyColor,
        isBoss: enemy.config.isBoss,
        timer: 0.42,
      });
    } else {
      this.scene.remove(enemy.rig.root);
      this.vfx.spawnParticles(
        enemy.pos,
        enemy.config.appearance.bodyColor,
        enemy.config.isBoss ? 28 : 10,
        enemy.config.isBoss ? 7.2 : 4.4,
        enemy.config.isBoss ? 1.55 : 0.95,
      );
    }

    const passive = computePassiveBonuses(this.skills);
    const expGained = Math.round(
      enemy.config.stats.expDrop * (1 + this.metaBonuses.expBonus + passive.expBonus),
    );

    this.vfx.spawnFloatingText(
      new THREE.Vector3(enemy.pos.x, enemy.pos.y + 0.45, enemy.pos.z),
      `+${expGained} EXP`,
      '#9CE3F8',
      false,
    );

    if (enemy.config.isBoss) {
      this.bossEntity = null;
      this.vfx.spawnRingBurst(enemy.pos, 6.5, '#FFE699', 0.8, 0.2);
    }

    this.addExp(expGained);
  }

  private addExp(amount: number): void {
    this.exp += amount;
    this.checkLevelUp();
  }

  private checkLevelUp(): void {
    if (this.exp < this.expToNext) return;
    if (this.status === 'victory' || this.status === 'defeat' || this.status === 'levelup') return;

    this.exp -= this.expToNext;
    this.level += 1;
    soundManager.play('levelup');
    this.expToNext = Math.round(55 + (this.level - 1) * 34 + Math.pow(this.level - 1, 1.35) * 14);

    // Skill Codex Tier 4+ on Hào Quang Kinh Nghiệm: push nearby enemies back on level-up!
    if (getSkillCodexCombatMods(this.skillCodex, 'exp_aura').levelUpKnockback) {
      this.vfx.spawnRingBurst(this.heroPos, 6.2, '#9CE3F8', 0.45, 0.18);
      for (const e of this.enemies) {
        const dx = e.pos.x - this.heroPos.x;
        const dz = e.pos.z - this.heroPos.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.01 && d <= 6.5) {
          e.knockback.set((dx / d) * 10.5, 0, (dz / d) * 10.5);
        }
      }
    }

    const options = generateSkillDraftOptions(this.skills, 3, this.heroConfig.id);
    if (options.length > 0) {
      this.statusBeforeLevelUp = this.status === 'prep' ? 'prep' : 'playing';
      this.status = 'levelup';
      this.emitHud();
      this.callbacks.onSkillDraft(options);
    } else {
      this.heroHp = Math.min(this.heroMaxHp, this.heroHp + 28);
      this.battleGold += 3;
      this.totalBattleGoldEarned += 3;
      this.vfx.spawnFloatingText(this.heroPos, '+28 HP & +3 Đồng', '#FFE066', false);
    }
  }

  private damageHero(rawAmount: number, damageReduction: number): void {
    if (this.heroInvulnTimer > 0 || this.status !== 'playing') return;
    if (this.devSettings.godMode) {
      this.heroInvulnTimer = 0.45;
      this.vfx.spawnFloatingText(this.heroPos, 'BẤT TỬ', '#FFF07C', false);
      return;
    }

    const totalArmor = this.heroConfig.stats.armor + this.metaBonuses.armor;
    const mitigated = Math.max(1, Math.round((rawAmount - totalArmor) * (1 - damageReduction)));
    this.heroHp = Math.max(0, this.heroHp - mitigated);
    this.heroInvulnTimer = 0.52;
    this.heroHitFlash = 0.14;
    this.heroRig?.setHitFlash(true);
    this.vfx.spawnFloatingText(this.heroPos, `-${mitigated}`, '#FF758F', false);

    if (this.heroHp <= 0) {
      this.vfx.spawnParticles(this.heroPos, this.heroConfig.appearance.hairColor, 18, 5.0, 1.1);
      this.finishRun(false);
    }
  }

  private finishRun(victory: boolean): void {
    if (this.status === 'victory' || this.status === 'defeat') return;
    this.status = victory ? 'victory' : 'defeat';
    this.emitHud();

    // Convert 25-35% of total earned battleGold into permanent Meta Gold
    const metaGoldConverted = Math.round(
      this.totalBattleGoldEarned * this.stageConfig.battleGoldToMetaRate,
    );
    const rewardEquipment = victory
      ? createEquipmentInstance(
          this.stageConfig.chapter >= 3 ? 'epic' : 'rare',
          undefined,
          this.stageConfig.chapter,
        )
      : null;

    const summary: RunSummary = {
      victory,
      isDungeon: Boolean(this.dungeonConfig),
      stageId: this.stageConfig.id,
      stageName: this.stageConfig.name,
      heroId: this.heroConfig.id,
      roundsCleared: victory ? this.stageConfig.roundCount : this.roundsCleared,
      totalRounds: this.stageConfig.roundCount,
      levelReached: this.level,
      kills: this.kills,
      totalBattleGold: this.totalBattleGoldEarned,
      metaGoldConverted,
      clearBonusGold: victory ? this.stageConfig.clearBonusGold : 0,
      clearBonusGems: victory ? this.stageConfig.clearBonusGems : 0,
      rewardForgeStones: victory ? (this.dungeonConfig?.rewards.forgeStones ?? 5) : 0,
      rewardSkillShards: victory ? (this.dungeonConfig?.rewards.skillShards ?? 0) : 0,
      rewardElementalCore: victory && this.dungeonConfig ? this.dungeonConfig.rewards.elementalCore : null,
      rewardEquipment,
      skillsPicked: [...this.skills],
    };
    this.callbacks.onRunEnd(summary, Array.from(this.seenEnemyIds));
  }

  private spawnHeroAfterimage(spritePath = '/assets/heroes/kaito_gates/gate_5_limit.png'): void {
    let tex = this.afterimageTex;
    if (spritePath !== '/assets/heroes/kaito_gates/gate_5_limit.png' || !tex) {
      const loaded = new THREE.TextureLoader().load(spritePath);
      loaded.colorSpace = THREE.SRGBColorSpace;
      loaded.minFilter = THREE.LinearFilter;
      loaded.magFilter = THREE.LinearFilter;
      if (spritePath === '/assets/heroes/kaito_gates/gate_5_limit.png') {
        this.afterimageTex = loaded;
      }
      tex = loaded;
    }
    const auraColor = this.deathGateBurstTimer > 0 ? '#EF4444' : (this.heroPassives.highestGate?.auraColor ?? '#34D399');
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      color: new THREE.Color(auraColor),
      transparent: true,
      opacity: 0.58,
      alphaTest: 0.1,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.15, 3.15), mat);
    mesh.position.set(this.heroPos.x, 1.48, this.heroPos.z);
    mesh.quaternion.copy(this.camera.quaternion);
    const facingSign = Math.sin(this.heroFacing) < 0 ? -1 : 1;
    mesh.scale.set(facingSign, 1, 1);
    this.scene.add(mesh);
    this.afterimages.push({ mesh, mat, age: 0, maxAge: 0.34 });
  }

  private updateAfterimages(dt: number): void {
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      const g = this.afterimages[i];
      g.age += dt;
      g.mesh.quaternion.copy(this.camera.quaternion);
      g.mat.opacity = Math.max(0, 0.58 * (1 - g.age / g.maxAge));
      if (g.age >= g.maxAge) {
        this.scene.remove(g.mesh);
        g.mesh.geometry.dispose();
        g.mat.dispose();
        this.afterimages.splice(i, 1);
      }
    }
  }

  private findNearestEnemy(origin: THREE.Vector3, maxRange: number): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestDistSq = maxRange * maxRange;
    for (const e of this.enemies) {
      const dx = e.pos.x - origin.x;
      const dz = e.pos.z - origin.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = e;
      }
    }
    return best;
  }

  private normalizeAngle(a: number): number {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  private lerpAngle(a: number, b: number, t: number): number {
    return a + this.normalizeAngle(b - a) * t;
  }

  private emitHud(): void {
    const queuedCount = this.pendingSubWaves.reduce(
      (sum, sw) => sum + sw.enemies.reduce((acc, g) => acc + g.count, 0),
      0,
    );
    const roundCfg = getRoundConfig(this.stageConfig, this.currentRound);
    const nextRoundNum = Math.min(this.stageConfig.roundCount, this.currentRound + (this.status === 'prep' ? 1 : 0));
    const projectedNextIncome = this.computeProjectedRoundIncome(nextRoundNum).totalIncome;

    const buildings: BuildingSlotSnapshot[] = this.buildingSlots.map((s) => ({
      slotIndex: s.slotIndex,
      buildingId: s.buildingId,
      level: s.level,
      hp: Math.ceil(s.hp),
      maxHp: s.maxHp,
    }));

    this.callbacks.onHudUpdate({
      hp: Math.ceil(this.heroHp),
      maxHp: this.heroMaxHp,
      level: this.level,
      exp: this.exp,
      expToNext: this.expToNext,
      round: this.currentRound,
      totalRounds: this.stageConfig.roundCount,
      roundName: roundCfg.name,
      isBossRound: roundCfg.isBossRound,
      enemiesRemaining: this.enemies.length + queuedCount,
      kills: this.kills,
      battleGold: this.battleGold,
      totalBattleGoldEarned: this.totalBattleGoldEarned,
      projectedNextIncome,
      skills: [...this.skills],
      buildings,
      buildingDiscount: this.getBuildingDiscount(),
      isDungeon: Boolean(this.dungeonConfig),
      dungeonElement: this.dungeonConfig?.element,
      lastRoundIncome: this.lastRoundIncome,
      boss: this.bossEntity
        ? {
            name: this.bossEntity.config.name,
            title: this.bossEntity.config.title,
            hp: Math.max(0, Math.ceil(this.bossEntity.hp)),
            maxHp: this.bossEntity.maxHp,
          }
        : null,
      bossBannerVisible: this.bossBannerTimer > 0,
      activeGateBadge: this.heroPassives.highestGate
        ? {
            name: this.heroPassives.highestGate.name,
            icon: this.heroPassives.highestGate.icon,
            level: this.heroPassives.highestGate.level,
            auraColor:
              this.deathGateBurstTimer > 0 ? '#EF4444' : this.heroPassives.highestGate.auraColor,
            burstActive: this.deathGateBurstTimer > 0,
          }
        : null,
      status: this.status,
      fps: Math.round(this.fpsSamples),
    });
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.removeEventListener('pointerup', this.handleCanvasTap);
    this.vfx.clear();
    this.renderer.dispose();
  }
}
