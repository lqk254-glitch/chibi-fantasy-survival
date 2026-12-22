import React, { useMemo, useRef, useState } from 'react';
import { ELEMENTS, ENEMIES, STAGES, getHeroById, getPetById, getStageById } from '../data';
import { computePatrolPendingRewards } from '../meta/baseHubLogic';
import { computeTotalPlayerBonuses } from '../meta/playerStats';
import { saveManager, type SaveDataV2 } from '../save/saveManager';
import { ChapterDiorama } from './ChapterDiorama';
import { GameIcon } from './GameIcon';
import { soundManager } from '../core/soundManager';
import { HeroStarModal } from './HeroStarModal';
import { EquipmentTab } from './EquipmentTab';
import { SkillsCodexTab } from './SkillsCodexTab';
import { BaseHubTab } from './BaseHubTab';
import { GachaTab } from './GachaTab';
import { DungeonModal } from './DungeonModal';
import { BestiaryModal } from './BestiaryModal';

type LobbyTab = 'shop' | 'equipment' | 'adventure' | 'skills' | 'meta';

interface HomeScreenProps {
  save: SaveDataV2;
  onStartCombat: () => void;
  onStartDungeon: (dungeonId: string) => void;
  onOpenDev: () => void;
}

function formatCompact(n: number): string {
  if (n >= 10000) return `${(n / 1000).toFixed(1)}K`;
  return n.toLocaleString();
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  save,
  onStartCombat,
  onStartDungeon,
  onOpenDev,
}) => {
  const [activeTab, setActiveTab] = useState<LobbyTab>('adventure');
  const [starModalHeroId, setStarModalHeroId] = useState<string | null>(null);
  const [enemyPreviewOpen, setEnemyPreviewOpen] = useState(false);
  const [dungeonModalOpen, setDungeonModalOpen] = useState(false);
  const [bestiaryOpen, setBestiaryOpen] = useState(false);
  const [homeToast, setHomeToast] = useState<string | null>(null);
  const muted = save.settings.sfxMuted;

  const handleToggleMute = () => {
    soundManager.unlock();
    const nextMuted = !muted;
    soundManager.setMuted(nextMuted);
    void saveManager.update((draft) => {
      draft.settings.sfxMuted = nextMuted;
    });
  };
  const holdTimerRef = useRef<number | null>(null);

  const hero = getHeroById(save.squad.mainHeroId);
  const stage = getStageById(save.selectedStageId);
  const stageIndex = Math.max(0, STAGES.findIndex((s) => s.id === stage.id));
  const bonuses = useMemo(() => computeTotalPlayerBonuses(save), [save]);
  const mainProg = save.heroes[hero.id] ?? { unlocked: true, level: 1, stars: 1, shards: 0 };
  const activePet = save.pets?.activePetId ? getPetById(save.pets.activePetId) : null;
  const patrol = useMemo(() => computePatrolPendingRewards(save), [save]);
  const unclaimedBestiaryCount = useMemo(
    () => save.bestiarySeen.filter((id) => !save.bestiaryClaimed.includes(id)).length,
    [save.bestiarySeen, save.bestiaryClaimed],
  );

  const handleQuickClaimPatrol = async () => {
    const now = Date.now();
    const reward = computePatrolPendingRewards(save, now);
    if (reward.gold <= 0 && reward.forgeStones <= 0) {
      setHomeToast('🚚 Kho Tuần Tra đang tích trữ...');
      setTimeout(() => setHomeToast(null), 1800);
      return;
    }
    await saveManager.update((draft) => {
      draft.currencies.gold += reward.gold;
      draft.currencies.forgeStones += reward.forgeStones;
      draft.baseHub.lastClaimAt = now;
    });
    setHomeToast(`🚚 Tuần Tra: +${reward.gold} Vàng & +${reward.forgeStones} Đá Rèn!`);
    setTimeout(() => setHomeToast(null), 2200);
  };

  // Unique enemies appearing in this chapter for "Quái chương này" preview
  const stageEnemies = useMemo(() => {
    const ids = new Set<string>();
    for (const r of stage.rounds) {
      for (const sw of r.subWaves) {
        for (const e of sw.enemies) ids.add(e.id);
      }
    }
    return Array.from(ids)
      .map((id) => ENEMIES.find((e) => e.id === id))
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [stage]);

  const startLogoHold = () => {
    holdTimerRef.current = window.setTimeout(() => onOpenDev(), 2000);
  };

  const endLogoHold = () => {
    if (holdTimerRef.current !== null) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const stepStage = async (delta: number) => {
    const nextIdx = stageIndex + delta;
    if (nextIdx < 0 || nextIdx >= STAGES.length) return;
    const nextStage = STAGES[nextIdx];
    if (!save.unlockedStages.includes(nextStage.id)) return;
    await saveManager.update((draft) => {
      draft.selectedStageId = nextStage.id;
    });
  };

  const stageCleared = save.clearedStages.includes(stage.id);

  return (
    <div className="home-screen">
      {/* Top RPG Player Profile & Currencies Strip (Duck Survival Style!) */}
      <div className="rpg-topbar safe-top" style={{ padding: '5px 7px', gap: 4 }}>
        <div
          className="player-avatar-box"
          style={{ gap: 5, minWidth: 0 }}
          onClick={() => setStarModalHeroId(hero.id)}
          onPointerDown={startLogoHold}
          onPointerUp={endLogoHold}
          onPointerLeave={endLogoHold}
          title="Chạm mở Tăng Sao • Giữ 2s mở Dev"
        >
          <div className="player-avatar-frame" style={{ width: 38, height: 38 }}>
            {hero.spritePath ? (
              <img
                src={hero.spritePath}
                alt={hero.name}
                style={{ width: '92%', height: '92%', objectFit: 'contain' }}
              />
            ) : (
              <span>{hero.elementIconOverride ?? ELEMENTS[hero.element].icon}</span>
            )}
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="outlined-sm" style={{ fontSize: 11, lineHeight: 1.1, whiteSpace: 'nowrap' }}>
              {hero.name} <span style={{ color: '#ffe082', fontSize: 9.5 }}>L{mainProg.level}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', marginTop: 2 }}>
              <span className="outlined-sm" style={{ fontSize: 10.5, color: '#ffd54f', whiteSpace: 'nowrap' }}>
                ✊{formatCompact(bonuses.powerScore)}
              </span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 3, flexShrink: 0 }}>
          <div className="rpg-currency-pill" style={{ padding: '2px 3px 2px 6px', fontSize: 11 }}>
            <GameIcon name="coin" size={14} />
            <span>{formatCompact(save.currencies.gold)}</span>
            <button className="rpg-plus-dot" onClick={() => setActiveTab('shop')}>
              +
            </button>
          </div>
          <div className="rpg-currency-pill" style={{ padding: '2px 3px 2px 6px', fontSize: 11 }}>
            <GameIcon name="gem" size={14} />
            <span>{formatCompact(save.currencies.gems)}</span>
            <button className="rpg-plus-dot" onClick={() => setActiveTab('shop')}>
              +
            </button>
          </div>
          <button
            className="btn-pastel btn-soft"
            style={{ padding: '4px 5px', fontSize: 10.5, borderRadius: 9 }}
            onClick={handleToggleMute}
            title={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
          >
            {muted ? '🔇' : '🔊'}
          </button>
          <button
            className="btn-pastel btn-soft"
            style={{ padding: '4px 5px', fontSize: 10.5, borderRadius: 9 }}
            onClick={onOpenDev}
            title="Menu Dev"
          >
            🛠️
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="home-body">
        {activeTab === 'adventure' && (
          <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 6 }}>
            {/* Bold Outlined Chapter Title (Screenshot 1) */}
            <div style={{ textAlign: 'center', paddingTop: 2 }}>
              <div className="outlined-text" style={{ fontSize: 21, lineHeight: 1.15 }}>
                {stage.chapter}-{stage.name}
              </div>
              <div style={{ fontSize: 11, fontWeight: 900, color: '#fff3d6', textShadow: '0 1px 2px #42240d', marginTop: 2 }}>
                {stage.subtitle} • Lực chiến đề xuất {stage.recommendedPower}
              </div>
            </div>

            {/* Center 3D Isometric Chapter Diorama Island */}
            <div className="diorama-pedestal-wrap">
              <ChapterDiorama stage={stage} />

              {/* Element badges + "Quái chương này" dark pill directly under pedestal */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: -12, zIndex: 4 }}>
                <span
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: '50%',
                    border: '2.5px solid #2e1a0d',
                    background: 'linear-gradient(180deg, #ff7b6b 0%, #d9384a 100%)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 17,
                    boxShadow: '0 3px 6px rgba(0,0,0,0.35)',
                  }}
                >
                  {ELEMENTS[hero.element].icon}
                </span>
                <button
                  className="dark-wood-card"
                  style={{
                    padding: '5px 10px',
                    borderRadius: 12,
                    fontSize: 11,
                    fontWeight: 900,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    fontFamily: 'inherit',
                  }}
                  onClick={() => setEnemyPreviewOpen(true)}
                >
                  ⚠️ Quái
                </button>
                <button
                  className="dark-wood-card"
                  style={{
                    position: 'relative',
                    padding: '5px 10px',
                    borderRadius: 12,
                    fontSize: 11,
                    fontWeight: 900,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    fontFamily: 'inherit',
                  }}
                  onClick={() => setBestiaryOpen(true)}
                  title="Bộ Sưu Tập Quái"
                >
                  <GameIcon name="scroll" size={14} /> BST Quái
                  {unclaimedBestiaryCount > 0 && (
                    <span
                      style={{
                        position: 'absolute',
                        top: -5,
                        right: -5,
                        minWidth: 16,
                        height: 16,
                        borderRadius: 999,
                        background: '#ef4444',
                        border: '1.5px solid #fff',
                        color: '#fff',
                        fontSize: 9.5,
                        fontWeight: 900,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '0 3px',
                      }}
                    >
                      {unclaimedBestiaryCount}
                    </span>
                  )}
                </button>
                <button
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: '50%',
                    border: '2.5px solid #2e1a0d',
                    background: 'linear-gradient(180deg, #ffd54f 0%, #f57c00 100%)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 16,
                    cursor: 'pointer',
                    boxShadow: '0 3px 6px rgba(0,0,0,0.35)',
                  }}
                  onClick={() => setStarModalHeroId(hero.id)}
                  title="Tăng Sao Anh Hùng"
                >
                  ⭐
                </button>
              </div>
            </div>

            {/* Offline Patrol Quick Collect Pill (Screenshot 1 "Tuần Tra" style!) */}
            {homeToast ? (
              <div
                style={{
                  alignSelf: 'center',
                  background: '#e0f7ea',
                  border: '2px solid #48bb78',
                  color: '#1b573b',
                  borderRadius: 999,
                  padding: '4px 12px',
                  fontSize: 11,
                  fontWeight: 900,
                }}
              >
                {homeToast}
              </div>
            ) : (
              <div style={{ display: 'flex', justifyContent: 'center' }}>
                <button
                  className="dark-wood-card"
                  style={{
                    padding: '4px 12px',
                    borderRadius: 999,
                    fontSize: 11,
                    fontWeight: 900,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontFamily: 'inherit',
                    borderColor: patrol.gold > 0 ? '#ffd54f' : undefined,
                  }}
                  onClick={() => void handleQuickClaimPatrol()}
                >
                  <span>🚚 Tuần Tra</span>
                  <span style={{ color: '#ffe082' }}>
                    {patrol.gold > 0 ? `🪙 +${patrol.gold} (Nhận!)` : 'Đang tích lũy'}
                  </span>
                </button>
              </div>
            )}

            {/* Active Hero Squad Compact Banner */}
            <div
              className="dark-wood-card"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '7px 11px',
                cursor: 'pointer',
              }}
              onClick={() => setStarModalHeroId(hero.id)}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 18 }}>
                  {hero.elementIconOverride ?? ELEMENTS[hero.element].icon}
                </span>
                <div>
                  <div className="outlined-sm" style={{ fontSize: 12.5 }}>
                    {hero.name} – {hero.title}{' '}
                    <span style={{ color: '#ffd54f' }}>{'★'.repeat(mainProg.stars)}</span>
                  </div>
                  <div style={{ fontSize: 10.5, color: '#e6caa4', fontWeight: 700 }}>
                    Hỗ trợ:{' '}
                    {save.squad.supportHeroIds.length > 0
                      ? save.squad.supportHeroIds.map((id) => getHeroById(id).name).join(' + ')
                      : 'Chưa chọn'}
                    {activePet ? ` • ${activePet.icon} ${activePet.name}` : ''}
                  </div>
                  {bonuses.resonanceLabel && (
                    <div
                      style={{
                        display: 'inline-block',
                        marginTop: 2,
                        fontSize: 10,
                        fontWeight: 900,
                        color: '#fff4cc',
                        background: 'rgba(245, 158, 11, 0.35)',
                        border: '1px solid #fbbf24',
                        borderRadius: 999,
                        padding: '1px 7px',
                      }}
                    >
                      ✨ {bonuses.resonanceLabel}
                    </div>
                  )}
                </div>
              </div>
              <span style={{ fontSize: 11, fontWeight: 900, color: '#ffe082', whiteSpace: 'nowrap', flexShrink: 0 }}>
                Thắng {save.stats.totalVictories}/{save.stats.totalRuns} ›
              </span>
            </div>

            {/* Milestone Chest Track (Round 2 • Round 4 • Boss 6) */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
              {[
                { label: 'R2', icon: save.stats.highestRound >= 2 ? '✅' : '🎁' },
                { label: 'R4', icon: save.stats.highestRound >= 4 ? '✅' : '🎁' },
                { label: 'Boss', icon: stageCleared ? '👑' : '🎁' },
              ].map((m, idx) => (
                <React.Fragment key={m.label}>
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      background: 'rgba(42, 24, 12, 0.45)',
                      border: '1.5px solid #e6c086',
                      borderRadius: 11,
                      padding: '3px 10px',
                    }}
                  >
                    <span style={{ fontSize: 16 }}>{m.icon}</span>
                    <span className="outlined-sm" style={{ fontSize: 9.5 }}>
                      {m.label}
                    </span>
                  </div>
                  {idx < 2 && <span style={{ color: '#fff0c2', fontWeight: 900 }}>•••</span>}
                </React.Fragment>
              ))}
            </div>

            {/* Chapter Switch Arrows + Glossy Golden "Bắt Đầu" CTA + "Khiêu Chiến" Dungeon Button! */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, paddingBottom: 4 }}>
              <button
                className="chapter-arrow-btn"
                disabled={stageIndex <= 0}
                onClick={() => void stepStage(-1)}
                aria-label="Chương trước"
              >
                ‹
              </button>

              <button
                className="btn-pastel btn-primary"
                style={{ flex: 1, maxWidth: 190, padding: '12px 12px', fontSize: 18 }}
                onClick={onStartCombat}
              >
                Bắt Đầu
              </button>

              <button
                className="chapter-arrow-btn"
                disabled={
                  stageIndex >= STAGES.length - 1 ||
                  !save.unlockedStages.includes(STAGES[stageIndex + 1]?.id)
                }
                onClick={() => void stepStage(1)}
                aria-label="Chương sau"
              >
                ›
              </button>

              <button
                className="btn-pastel btn-gold"
                style={{
                  padding: '7px 9px',
                  fontSize: 11,
                  lineHeight: 1.1,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  borderRadius: 15,
                  flexShrink: 0,
                }}
                onClick={() => setDungeonModalOpen(true)}
                title="Dungeon Nguyên Tố"
              >
                <GameIcon name="upg_sword" size={20} />
                <span style={{ marginTop: 2, whiteSpace: 'nowrap' }}>Khiêu Chiến</span>
              </button>
            </div>
          </div>
        )}

        {activeTab === 'shop' && <GachaTab save={save} />}
        {activeTab === 'equipment' && (
          <EquipmentTab
            save={save}
            onOpenStarModal={(heroId) => setStarModalHeroId(heroId)}
            onGoGacha={() => setActiveTab('shop')}
          />
        )}
        {activeTab === 'skills' && <SkillsCodexTab save={save} />}
        {activeTab === 'meta' && <BaseHubTab save={save} />}
      </div>

      {/* Stitched Raised Bottom Tab Bar (5 Big Illustrated RPG Icons!) */}
      <div className="stitched-bottom-nav">
        <button
          className={`stitched-nav-item ${activeTab === 'shop' ? 'active' : ''}`}
          onClick={() => setActiveTab('shop')}
        >
          <GameIcon name="backpack" size={26} />
          Shop
        </button>
        <button
          className={`stitched-nav-item ${activeTab === 'equipment' ? 'active' : ''}`}
          onClick={() => setActiveTab('equipment')}
        >
          <GameIcon name="shield" size={26} />
          Trang Bị
        </button>
        <button
          className={`stitched-nav-item ${activeTab === 'adventure' ? 'active' : ''}`}
          onClick={() => setActiveTab('adventure')}
        >
          <GameIcon name="map" size={26} />
          Phiêu Lưu
        </button>
        <button
          className={`stitched-nav-item ${activeTab === 'skills' ? 'active' : ''}`}
          onClick={() => setActiveTab('skills')}
        >
          <GameIcon name="tome" size={26} />
          Kỹ Năng
        </button>
        <button
          className={`stitched-nav-item ${activeTab === 'meta' ? 'active' : ''}`}
          onClick={() => setActiveTab('meta')}
        >
          <GameIcon name="tools" size={26} />
          Căn Cứ
        </button>
      </div>

      {/* "Quái chương này" Modal */}
      {enemyPreviewOpen && (
        <div className="modal-backdrop" onClick={() => setEnemyPreviewOpen(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 900 }}>
                ⚠️ Quái Chương {stage.chapter}: {stage.name}
              </h3>
              <button
                className="btn-pastel btn-soft"
                style={{ padding: '4px 10px', fontSize: 12 }}
                onClick={() => setEnemyPreviewOpen(false)}
              >
                Đóng
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {stageEnemies.map((en) => (
                <div
                  key={en.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    background: en.isBoss ? '#ffe9d6' : '#fff8ec',
                    border: `2px solid ${en.isBoss ? '#e67e22' : '#d6be98'}`,
                    borderRadius: 13,
                    padding: '8px 10px',
                  }}
                >
                  <div>
                    <strong style={{ fontSize: 13.5, color: '#3b2314' }}>
                      {en.isBoss ? '👑 ' : '👾 '}
                      {en.name}
                    </strong>
                    <div style={{ fontSize: 11, fontWeight: 700, color: '#76563b' }}>
                      Hệ {ELEMENTS[en.element].icon} {ELEMENTS[en.element].name} • HP {en.stats.maxHp} • Công {en.stats.attack}
                    </div>
                  </div>
                  <span style={{ fontSize: 11, fontWeight: 900, color: '#2b7a99' }}>
                    +{en.stats.expDrop} EXP
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Monster Bestiary Modal (BST Quái) */}
      {bestiaryOpen && <BestiaryModal save={save} onClose={() => setBestiaryOpen(false)} />}

      {/* Elemental Dungeon Challenge Modal */}
      {dungeonModalOpen && (
        <DungeonModal
          save={save}
          onLaunchDungeon={(dungeonId) => {
            setDungeonModalOpen(false);
            onStartDungeon(dungeonId);
          }}
          onClose={() => setDungeonModalOpen(false)}
        />
      )}

      {/* Hero Star Upgrade Screen */}
      {starModalHeroId && (
        <HeroStarModal
          save={save}
          initialHeroId={starModalHeroId}
          onClose={() => setStarModalHeroId(null)}
          onGoGacha={() => setActiveTab('shop')}
        />
      )}
    </div>
  );
};
