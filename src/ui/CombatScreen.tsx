import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ELEMENTS, getSkillById } from '../data';
import { CombatEngine } from '../combat/combatEngine';
import { buildStageFromDungeon, getDungeonById } from '../dungeon/dungeonStageBuilder';
import { computeBaseHubCombatPerks } from '../meta/baseHubLogic';
import { computeTotalPlayerBonuses } from '../meta/playerStats';
import { VirtualJoystick } from './VirtualJoystick';
import { GameIcon, SkillArtIcon } from './GameIcon';
import { soundManager } from '../core/soundManager';
import { saveManager, type SaveDataV2 } from '../save/saveManager';
import { SkillDraftModal } from './SkillDraftModal';
import { BuildingPanelModal } from './BuildingPanelModal';
import { ResultModal } from './ResultModal';
import { DevMenuModal } from '../dev/DevMenuModal';
import type {
  BuildingTypeId,
  CombatHudSnapshot,
  DevSettings,
  RunSummary,
  SkillDraftOption,
} from '../core/types';

interface CombatScreenProps {
  save: SaveDataV2;
  activeDungeonId: string | null;
  devSettings: DevSettings;
  onChangeDevSettings: (next: DevSettings) => void;
  onRunCompleted: (summary: RunSummary, seenEnemyIds: string[]) => void;
  onExitToHome: () => void;
}

export const CombatScreen: React.FC<CombatScreenProps> = ({
  save,
  activeDungeonId,
  devSettings,
  onChangeDevSettings,
  onRunCompleted,
  onExitToHome,
}) => {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<CombatEngine | null>(null);
  const [runSeed, setRunSeed] = useState(0);

  const [hud, setHud] = useState<CombatHudSnapshot>({
    hp: 130,
    maxHp: 130,
    level: 1,
    exp: 0,
    expToNext: 55,
    round: 1,
    totalRounds: 6,
    roundName: 'Khởi Động',
    isBossRound: false,
    enemiesRemaining: 0,
    kills: 0,
    battleGold: 8,
    totalBattleGoldEarned: 8,
    projectedNextIncome: 4,
    skills: [],
    buildings: [],
    buildingDiscount: 0,
    isDungeon: false,
    lastRoundIncome: null,
    boss: null,
    bossBannerVisible: false,
    status: 'playing',
    fps: 60,
  });

  const [draftOptions, setDraftOptions] = useState<SkillDraftOption[] | null>(null);
  const [rerollsLeft, setRerollsLeft] = useState(1);
  const [runSummary, setRunSummary] = useState<RunSummary | null>(null);
  const [devOpen, setDevOpen] = useState(false);
  const [manualBuildOpen, setManualBuildOpen] = useState(false);
  const [tappedSlotIndex, setTappedSlotIndex] = useState<number | null>(null);
  const [autoMove, setAutoMove] = useState(false);
  const [cutIn, setCutIn] = useState<{
    heroName: string;
    skillName: string;
    spritePath?: string | null;
    icon: string;
  } | null>(null);

  const metaBonuses = useMemo(() => computeTotalPlayerBonuses(save), [save]);
  const metaBonusesRef = useRef(metaBonuses);
  metaBonusesRef.current = metaBonuses;

  const skillCodexRef = useRef(save.skillCodex);
  skillCodexRef.current = save.skillCodex;

  const baseHubPerks = useMemo(() => computeBaseHubCombatPerks(save), [save]);
  const baseHubPerksRef = useRef(baseHubPerks);
  baseHubPerksRef.current = baseHubPerks;

  const activeDungeon = useMemo(
    () => (activeDungeonId ? getDungeonById(activeDungeonId) : null),
    [activeDungeonId],
  );

  const onRunCompletedRef = useRef(onRunCompleted);
  onRunCompletedRef.current = onRunCompleted;
  const devRef = useRef(devSettings);
  devRef.current = devSettings;

  const supportKey = save.squad.supportHeroIds.join(',');

  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    setDraftOptions(null);
    setRunSummary(null);
    setManualBuildOpen(false);
    setTappedSlotIndex(null);
    setAutoMove(false);

    const mainHeroStars = save.heroes[save.squad.mainHeroId]?.stars ?? 1;
    const stageOverride = activeDungeon ? buildStageFromDungeon(activeDungeon) : undefined;
    const engine = new CombatEngine(
      host,
      save.squad.mainHeroId,
      mainHeroStars,
      save.squad.supportHeroIds,
      save.selectedStageId,
      metaBonusesRef.current,
      devRef.current,
      {
        onHudUpdate: (snap) => setHud(snap),
        onSkillDraft: (opts, isReroll) => {
          if (!isReroll) setRerollsLeft(1);
          setDraftOptions(opts);
        },
        onRunEnd: (summary, seenIds) => {
          setRunSummary(summary);
          onRunCompletedRef.current(summary, seenIds);
        },
        onBuildingSlotTapped: (slotIndex) => {
          setTappedSlotIndex(slotIndex);
          setManualBuildOpen(true);
        },
        onHeroCutIn: (payload) => {
          setCutIn(payload);
          window.setTimeout(() => setCutIn(null), 1500);
        },
      },
      skillCodexRef.current,
      stageOverride,
      activeDungeon,
      save.pets?.activePetId ?? null,
      baseHubPerksRef.current,
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [
    runSeed,
    save.squad.mainHeroId,
    supportKey,
    save.selectedStageId,
    activeDungeon,
    save.pets?.activePetId,
    save.baseHub?.startingSlot1Building,
  ]);

  useEffect(() => {
    engineRef.current?.updateDevSettings(devSettings);
  }, [devSettings]);

  const handleJoystickChange = useCallback((x: number, y: number) => {
    engineRef.current?.setJoystick(x, y);
  }, []);

  const handleSelectSkill = (skillId: string) => {
    setDraftOptions(null);
    engineRef.current?.applySkillChoice(skillId);
  };

  const handleRerollSkill = () => {
    if (rerollsLeft <= 0) return;
    setRerollsLeft((r) => r - 1);
    engineRef.current?.rerollSkillDraft();
  };

  const handleToggleMute = () => {
    soundManager.unlock();
    const nextMuted = !save.settings.sfxMuted;
    soundManager.setMuted(nextMuted);
    void saveManager.update((draft) => {
      draft.settings.sfxMuted = nextMuted;
    });
  };

  const handleToggleAuto = () => {
    setAutoMove((prev) => {
      const next = !prev;
      engineRef.current?.setAutoMove(next);
      return next;
    });
  };

  const handleCycleSpeed = () => {
    const nextSpeed: 1 | 2 | 4 =
      devSettings.gameSpeed === 1 ? 2 : devSettings.gameSpeed === 2 ? 4 : 1;
    onChangeDevSettings({ ...devSettings, gameSpeed: nextSpeed });
  };

  const handleTogglePause = () => {
    if (hud.status === 'paused') engineRef.current?.setPaused(false);
    else if (hud.status === 'playing') engineRef.current?.setPaused(true);
  };

  const handleOpenDev = () => {
    if (hud.status === 'playing') engineRef.current?.setPaused(true);
    setDevOpen(true);
  };

  const handleCloseDev = () => {
    setDevOpen(false);
    if (hud.status === 'paused') engineRef.current?.setPaused(false);
  };

  const handleOpenBuildPanel = () => {
    if (hud.status === 'playing') engineRef.current?.setPaused(true);
    setTappedSlotIndex(null);
    setManualBuildOpen(true);
  };

  const handleCloseBuildPanel = () => {
    setManualBuildOpen(false);
    if (hud.status === 'paused') engineRef.current?.setPaused(false);
  };

  const handleBuild = (slotIndex: number, buildingId: BuildingTypeId) => {
    engineRef.current?.buildOnSlot(slotIndex, buildingId);
  };

  const handleUpgrade = (slotIndex: number) => {
    engineRef.current?.upgradeSlot(slotIndex);
  };

  const handleStartNextRound = () => {
    setManualBuildOpen(false);
    engineRef.current?.startNextRound();
  };

  const expPct = Math.min(100, (hud.exp / Math.max(1, hud.expToNext)) * 100);
  const hpPct = Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100);
  const mainHall = hud.buildings[0];
  const showBuildingModal =
    !draftOptions && !runSummary && !devOpen && (hud.status === 'prep' || manualBuildOpen);

  return (
    <div className="combat-screen">
      {/* 3D WebGL Canvas + Soft Warm Pastel Vignette */}
      <div ref={canvasHostRef} className="combat-canvas-host" />
      <div className="combat-vignette" />

      {/* Unified Milky-Pastel Top Combat HUD */}
      <div className="combat-hud-top safe-top">
        {/* Row 1: Unified Pause | LV + EXP | Vàng Trận | Mảnh KN | Sound & Dev */}
        <div className="combat-unified-bar">
          <button className="combat-pause-btn" onClick={handleTogglePause} title="Tạm dừng">
            {hud.status === 'paused' ? '▶' : '⏸'}
          </button>

          <div className="combat-exp-wrap">
            <div className="combat-exp-fill" style={{ width: `${expPct}%` }} />
            <div className="combat-exp-label">
              Lv.{hud.level} • {hud.exp}/{hud.expToNext}
            </div>
          </div>

          <div className="combat-gold-pill" onClick={handleOpenBuildPanel} style={{ cursor: 'pointer' }} title="Vàng Trận">
            <GameIcon name="coin" size={14} /> {hud.battleGold}
          </div>

          <div className="combat-gold-pill" style={{ background: '#f2f0ff', borderColor: '#d4c4f5', color: '#563c7a' }} title="Mảnh Kỹ Năng">
            <GameIcon name="hero_shard" size={13} /> {save.currencies.skillShards}
          </div>

          <button
            className="combat-mini-icon-btn"
            onClick={handleToggleMute}
            title={save.settings.sfxMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
          >
            {save.settings.sfxMuted ? '🔇' : '🔊'}
          </button>

          <button
            className="combat-mini-icon-btn"
            onClick={handleOpenDev}
            title="Menu Dev"
          >
            🛠️
          </button>
        </div>

        {/* Row 2: Pastel Round Stepper */}
        <div className="round-stepper-bar">
          {Array.from({ length: hud.totalRounds }).map((_, idx) => {
            const rNum = idx + 1;
            const isBoss = rNum === hud.totalRounds;
            const isActive = rNum === hud.round;
            const isDone = rNum < hud.round;
            return (
              <React.Fragment key={rNum}>
                <div
                  className={`round-node ${isActive ? 'active' : isDone ? 'done' : ''} ${isBoss ? 'boss' : ''}`}
                  title={`Round ${rNum}/${hud.totalRounds}`}
                >
                  {isBoss ? '👑' : isDone ? '✓' : rNum}
                </div>
                {rNum < hud.totalRounds && <span className="round-arrow-sep">▸</span>}
              </React.Fragment>
            );
          })}
        </div>

        {/* Row 3: Pastel Hero HP + Nhà Chính HP + Remaining Enemies */}
        <div className="hp-bar-container">
          <div className="hp-bar-track">
            <div className="hp-bar-fill" style={{ width: `${hpPct}%` }} />
            <div className="hp-bar-text">
              ❤️ {hud.hp}/{hud.maxHp}
              {devSettings.godMode ? ' (BẤT TỬ)' : ''}
            </div>
          </div>
          {mainHall && (
            <div className="hud-pill">🏰 {mainHall.hp}/{mainHall.maxHp}</div>
          )}
          <div className="hud-pill">👾 {hud.enemiesRemaining}</div>
        </div>

        {/* Active Passive Gate / Dungeon / Squad Resonance Pastel Strip */}
        {(hud.activeGateBadge || activeDungeon || metaBonuses.resonanceLabel) && (
          <div style={{ display: 'flex', justifyContent: 'center', gap: 5, marginTop: 3, flexWrap: 'nowrap', overflow: 'hidden' }}>
            {hud.activeGateBadge && (
              <div
                className="hud-pill"
                style={{
                  background: hud.activeGateBadge.burstActive
                    ? 'linear-gradient(135deg, #fee2e2, #fecaca)'
                    : 'rgba(255, 250, 240, 0.94)',
                  borderColor: hud.activeGateBadge.auraColor,
                  color: hud.activeGateBadge.burstActive ? '#991b1b' : '#4a2e1f',
                  fontSize: 9.5,
                  padding: '2px 8px',
                  whiteSpace: 'nowrap',
                  boxShadow: hud.activeGateBadge.burstActive
                    ? `0 0 10px ${hud.activeGateBadge.auraColor}`
                    : undefined,
                }}
              >
                {hud.activeGateBadge.icon} {hud.activeGateBadge.name}
                {hud.activeGateBadge.burstActive ? ' • BỘC PHÁT!' : ` (${hud.activeGateBadge.level}★)`}
              </div>
            )}
            {activeDungeon && (
              <div
                className="hud-pill"
                style={{
                  background: 'rgba(255, 241, 224, 0.94)',
                  borderColor: '#f0b878',
                  color: '#7a3b12',
                  fontSize: 9.5,
                  padding: '2px 7px',
                  whiteSpace: 'nowrap',
                }}
              >
                {activeDungeon.icon} {activeDungeon.name} • {ELEMENTS[activeDungeon.recommendedCounter].icon}
              </div>
            )}
            {metaBonuses.resonanceLabel && (
              <div
                className="hud-pill"
                style={{
                  background: 'rgba(244, 238, 255, 0.92)',
                  borderColor: '#cfb9f2',
                  color: '#573b7c',
                  fontSize: 9.5,
                  padding: '2px 7px',
                  whiteSpace: 'nowrap',
                }}
              >
                ✨ {metaBonuses.resonanceLabel}
              </div>
            )}
          </div>
        )}

        {/* Boss HP Bar */}
        {hud.boss && (
          <div className="boss-bar-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, fontWeight: 900 }}>
              <span>👑 {hud.boss.name}</span>
              <span>
                {hud.boss.hp} / {hud.boss.maxHp}
              </span>
            </div>
            <div className="boss-hp-track">
              <div
                className="boss-hp-fill"
                style={{ width: `${Math.min(100, (hud.boss.hp / Math.max(1, hud.boss.maxHp)) * 100)}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Right Pastel Skill Rail — hidden automatically when no skills acquired yet! */}
      {hud.skills.length > 0 && (
        <div className="combat-right-rail">
          {hud.skills.map((sk) => {
            const cfg = getSkillById(sk.id);
            return (
              <div key={sk.id} className="rail-skill-orb" title={cfg.name}>
                <SkillArtIcon skillId={sk.id} size={24} fallback={cfg.icon} />
                <span className="rail-skill-lvl">{sk.level}</span>
              </div>
            );
          })}
        </div>
      )}

      {/* Hero Cut-In Portrait Banner on Ultimate (Screenshot 10 Tiger Warrior style!) */}
      {cutIn && (
        <div className="hero-cutin-banner">
          {cutIn.spritePath ? (
            <img
              src={cutIn.spritePath}
              alt={cutIn.heroName}
              style={{ width: 54, height: 54, objectFit: 'contain' }}
            />
          ) : (
            <span style={{ fontSize: 34 }}>{cutIn.icon}</span>
          )}
          <div>
            <div className="outlined-sm" style={{ fontSize: 11, color: '#fff4cc' }}>
              {cutIn.heroName.toUpperCase()}
            </div>
            <div className="outlined-text" style={{ fontSize: 15 }}>
              {cutIn.skillName}!
            </div>
          </div>
        </div>
      )}

      {/* Boss Warning Banner */}
      {hud.bossBannerVisible && (
        <div className="boss-warning-banner">
          <div style={{ fontSize: 12, fontWeight: 900, letterSpacing: 1 }}>
            ⚠️ ROUND CUỐI • BOSS XUẤT HIỆN ⚠️
          </div>
          <div className="outlined-text" style={{ fontSize: 19, marginTop: 2 }}>
            👑 {hud.roundName}
          </div>
          <div style={{ fontSize: 11, fontWeight: 700, opacity: 0.95, marginTop: 2 }}>
            Hạ Boss & toàn bộ quái để giành chiến thắng!
          </div>
        </div>
      )}

      {/* Bottom-Left Pastel Build House Button (moved cleanly out of the arena!) */}
      {hud.status === 'playing' && (
        <button className="combat-bl-build" onClick={handleOpenBuildPanel}>
          <GameIcon name="tools" size={22} />
          <span>Xây Nhà</span>
        </button>
      )}

      {/* Bottom-Center Soft Pastel Virtual Joystick */}
      {hud.status === 'playing' && <VirtualJoystick onChange={handleJoystickChange} />}

      {/* Bottom-Right Compact Pastel Auto & Speed Pills */}
      {hud.status === 'playing' && (
        <div className="combat-br-controls">
          <button
            className={`combat-mini-teal ${autoMove ? 'active' : ''}`}
            onClick={handleToggleAuto}
          >
            {autoMove ? '🤖 Tự động: BẬT' : '🤖 Tự động'}
          </button>
          <button className="combat-mini-teal" onClick={handleCycleSpeed}>
            ⏩ Tốc x{devSettings.gameSpeed}
          </button>
        </div>
      )}

      {/* 3-Column Banner Skill Draft Modal */}
      {draftOptions && (
        <SkillDraftModal
          level={hud.level}
          equippedSkills={hud.skills}
          options={draftOptions}
          rerollsLeft={rerollsLeft}
          onSelect={handleSelectSkill}
          onReroll={handleRerollSkill}
        />
      )}

      {/* Prep Phase / In-Battle Building Modal */}
      {showBuildingModal && (
        <BuildingPanelModal
          isPrepPhase={hud.status === 'prep'}
          currentRound={hud.round}
          totalRounds={hud.totalRounds}
          battleGold={hud.battleGold}
          buildingDiscount={hud.buildingDiscount}
          projectedNextIncome={hud.projectedNextIncome}
          buildings={hud.buildings}
          lastRoundIncome={hud.lastRoundIncome}
          initialSelectedSlot={tappedSlotIndex}
          onBuild={handleBuild}
          onUpgrade={handleUpgrade}
          onStartNextRound={handleStartNextRound}
          onClose={handleCloseBuildPanel}
        />
      )}

      {/* Pause Modal */}
      {hud.status === 'paused' && !devOpen && !manualBuildOpen && (
        <div className="modal-backdrop">
          <div className="modal-panel" style={{ textAlign: 'center' }}>
            <h2 style={{ margin: '0 0 8px', fontSize: 22, fontWeight: 900 }}>⏸️ Tạm Dừng</h2>
            <p style={{ margin: '0 0 16px', fontSize: 13, fontWeight: 700, color: '#76563b' }}>
              Round {hud.round}/{hud.totalRounds} • Còn {hud.enemiesRemaining} quái • 🪙{hud.battleGold}
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                className="btn-pastel btn-primary"
                style={{ padding: '13px', fontSize: 16 }}
                onClick={handleTogglePause}
              >
                ▶️ Tiếp Tục Chiến Đấu
              </button>
              <button
                className="btn-pastel btn-gold"
                style={{ padding: '11px', fontSize: 14 }}
                onClick={() => setRunSeed((s) => s + 1)}
              >
                🔄 Chơi Lại Từ Round 1
              </button>
              <button
                className="btn-pastel btn-soft"
                style={{ padding: '11px', fontSize: 14 }}
                onClick={onExitToHome}
              >
                🏠 Thoát Về Sảnh
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory / Defeat Modal */}
      {runSummary && (
        <ResultModal
          summary={runSummary}
          onReplay={() => setRunSeed((s) => s + 1)}
          onHome={onExitToHome}
        />
      )}

      {/* Dev Menu Modal */}
      {devOpen && (
        <DevMenuModal
          save={save}
          devSettings={devSettings}
          inCombat={true}
          onChangeDevSettings={onChangeDevSettings}
          onDevLevelUp={() => engineRef.current?.triggerDevLevelUp()}
          onDevAddBattleGold={() => engineRef.current?.addDevBattleGold(20)}
          onDevClearRound={() => engineRef.current?.devClearCurrentRound()}
          onDevJumpBossRound={() => engineRef.current?.devJumpToBossRound()}
          onDevMaxKaitoSkills={
            save.squad.mainHeroId === 'kaito_monk'
              ? () => engineRef.current?.devMaxKaitoSkills()
              : undefined
          }
          onClose={handleCloseDev}
        />
      )}
    </div>
  );
};
