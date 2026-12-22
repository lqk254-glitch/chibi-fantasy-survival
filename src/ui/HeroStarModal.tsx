import React, { useMemo, useRef, useState } from 'react';
import { ELEMENTS, HEROES } from '../data';
import {
  HERO_SHARD_PACK_GEM_COST,
  HERO_SHARD_PACK_GOLD_COST,
  HERO_SHARD_PACK_SIZE,
  computeHeroPassives,
  getHeroMaxStars,
  getHeroStarUpShardCost,
} from '../meta/playerStats';
import { saveManager, type SaveDataV2 } from '../save/saveManager';
import { ShowcaseStage } from './ShowcaseStage';
import { GameIcon } from './GameIcon';
import { getHeroShowcaseTheme } from './showcaseTheme';

interface HeroStarModalProps {
  save: SaveDataV2;
  initialHeroId: string;
  onClose: () => void;
  onGoGacha?: () => void;
}

export const HeroStarModal: React.FC<HeroStarModalProps> = ({
  save,
  initialHeroId,
  onClose,
  onGoGacha,
}) => {
  const [heroIndex, setHeroIndex] = useState(() => {
    const idx = HEROES.findIndex((h) => h.id === initialHeroId);
    return idx >= 0 ? idx : 0;
  });
  const [slideDir, setSlideDir] = useState<'left' | 'right' | 'none'>('none');
  const [panelTab, setPanelTab] = useState<'passives' | 'stars'>('passives');
  const [previewGateLevel, setPreviewGateLevel] = useState<number | null>(null);
  const [activeSkillTip, setActiveSkillTip] = useState<{
    title: string;
    tag: string;
    desc: string;
  } | null>(null);
  const [showInfoTip, setShowInfoTip] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const touchStartX = useRef<number | null>(null);

  const hero = HEROES[heroIndex] ?? HEROES[0];
  const prog = save.heroes[hero.id] ?? { unlocked: false, level: 1, stars: 1, shards: 0 };
  const elem = ELEMENTS[hero.element];
  const theme = useMemo(
    () => getHeroShowcaseTheme(hero.rarity, hero.element),
    [hero.rarity, hero.element],
  );

  const maxStars = getHeroMaxStars(hero.id);
  const passives = hero.passives ?? [];
  const passiveSummary = useMemo(
    () => computeHeroPassives(hero.id, prog.stars, prog.unlocked),
    [hero.id, prog.stars, prog.unlocked],
  );

  const previewGate =
    previewGateLevel !== null
      ? (passives.find((g) => g.level === previewGateLevel) ?? null)
      : passiveSummary.highestGate;

  const isUnlocked = prog.unlocked;
  const isMaxStar = isUnlocked && prog.stars >= maxStars;
  const requiredShards = isUnlocked
    ? getHeroStarUpShardCost(prog.stars)
    : (hero.unlockShardCost ?? 12);
  const availableShards = prog.shards + save.currencies.heroShards;
  const canAffordAction = !isMaxStar && availableShards >= requiredShards;

  const isMain = save.squad.mainHeroId === hero.id;
  const isSupport = save.squad.supportHeroIds.includes(hero.id);

  const flashToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2400);
  };

  const switchHero = (delta: number) => {
    setActiveSkillTip(null);
    setPreviewGateLevel(null);
    setSlideDir(delta > 0 ? 'left' : 'right');
    setHeroIndex((prev) => (prev + delta + HEROES.length) % HEROES.length);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    touchStartX.current = e.clientX;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (touchStartX.current === null) return;
    const dx = e.clientX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(dx) > 42) {
      switchHero(dx < 0 ? 1 : -1);
    }
  };

  const handleBuyShards = async (currency: 'gold' | 'gems') => {
    const cost = currency === 'gold' ? HERO_SHARD_PACK_GOLD_COST : HERO_SHARD_PACK_GEM_COST;
    if (save.currencies[currency] < cost) {
      flashToast(currency === 'gold' ? 'Chưa đủ Vàng Meta để mua mảnh!' : 'Chưa đủ Kim Cương!');
      return;
    }
    await saveManager.update((draft) => {
      draft.currencies[currency] -= cost;
      if (!draft.heroes[hero.id]) {
        draft.heroes[hero.id] = { unlocked: false, level: 1, stars: 1, shards: 0 };
      }
      draft.heroes[hero.id].shards += HERO_SHARD_PACK_SIZE;
    });
    flashToast(`🧩 Đã mua +${HERO_SHARD_PACK_SIZE} Mảnh ${hero.name}!`);
  };

  const handleUnlockOrStarUp = async () => {
    if (!canAffordAction) return;
    const nextStar = isUnlocked ? Math.min(maxStars, prog.stars + 1) : 1;
    await saveManager.update((draft) => {
      if (!draft.heroes[hero.id]) {
        draft.heroes[hero.id] = { unlocked: false, level: 1, stars: 1, shards: 0 };
      }
      let need = requiredShards;
      const takeHero = Math.min(draft.heroes[hero.id].shards, need);
      draft.heroes[hero.id].shards -= takeHero;
      need -= takeHero;
      if (need > 0) {
        draft.currencies.heroShards = Math.max(0, draft.currencies.heroShards - need);
      }

      if (!draft.heroes[hero.id].unlocked) {
        draft.heroes[hero.id].unlocked = true;
        draft.heroes[hero.id].stars = 1;
      } else {
        draft.heroes[hero.id].stars = nextStar;
      }
    });

    const unlockedGate = passives.find((g) => g.unlockStar === nextStar);
    setPreviewGateLevel(unlockedGate ? unlockedGate.level : null);

    flashToast(
      !isUnlocked
        ? `🎉 Đã mở khóa ${hero.name} + Passive ${unlockedGate?.name ?? 'Lv.1'}!`
        : unlockedGate
          ? `🔥 Lên ${nextStar}★ — Khai mở ${unlockedGate.name}!`
          : `⭐ ${hero.name} đã tăng lên ${nextStar}★!`,
    );
  };

  const handleSetMain = async () => {
    if (!isUnlocked) return;
    await saveManager.update((draft) => {
      draft.squad.mainHeroId = hero.id;
      draft.squad.supportHeroIds = draft.squad.supportHeroIds.filter((id) => id !== hero.id);
    });
    flashToast(`👑 Đã chọn ${hero.name} làm Anh Hùng Chính!`);
  };

  const handleToggleSupport = async () => {
    if (!isUnlocked || isMain) return;
    await saveManager.update((draft) => {
      if (draft.squad.supportHeroIds.includes(hero.id)) {
        draft.squad.supportHeroIds = draft.squad.supportHeroIds.filter((id) => id !== hero.id);
      } else {
        if (draft.squad.supportHeroIds.length >= 2) draft.squad.supportHeroIds.shift();
        draft.squad.supportHeroIds.push(hero.id);
      }
    });
    flashToast(isSupport ? `Đã gỡ ${hero.name} khỏi Hỗ Trợ.` : `🤝 Đã thêm ${hero.name} vào Hỗ Trợ!`);
  };

  return (
    <div className="star-screen-overlay safe-top safe-bottom">
      {/* Top Header Bar */}
      <div className="star-header">
        <button className="star-icon-btn" onClick={onClose} aria-label="Quay lại">
          ←
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <h2 className="star-header-title">
            {hero.id === 'kaito_monk' ? 'Bát Môn & Tăng Sao' : 'Passive & Tăng Sao'}
          </h2>
          <button
            className="star-info-btn"
            onClick={() => setShowInfoTip((v) => !v)}
            title="Thông tin Passive & Tăng Sao"
          >
            !
          </button>
        </div>

        <div className="star-shard-pill">
          <GameIcon name="hero_shard" size={15} />
          <span>{availableShards}/{requiredShards}</span>
          <button
            className="star-shard-plus"
            onClick={() => {
              if (onGoGacha) {
                onClose();
                onGoGacha();
              } else {
                flashToast('Mua mảnh ngay bên dưới hoặc quay Gacha để lên sao!');
              }
            }}
            title="Quay Gacha kiếm thêm Mảnh"
          >
            +
          </button>
        </div>
      </div>

      {showInfoTip && (
        <div className="star-info-popover">
          Mở khóa tướng nhận ngay Passive Lv.1 mặc định. Mua mảnh và Tăng Sao để khai mở từng tầng Passive mới (chạm vào từng Môn để xem trước hoạt ảnh & hào quang)!
        </div>
      )}

      {toast && <div className="star-toast">{toast}</div>}

      {/* Main Spotlight Showcase Stage (Swipeable Left/Right + Live Gate Preview!) */}
      <div
        className="star-stage-container"
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
      >
        <ShowcaseStage
          hero={hero}
          slideDirection={slideDir}
          overrideSpritePath={previewGate?.spritePath ?? null}
          overrideAuraColor={previewGate?.auraColor ?? null}
        >
          {/* Top-Center: Level Pill + Dynamic Star Row (1..5★ or 1..8★ for Kaito!) */}
          <div className="star-top-center">
            <span className="star-level-badge">
              {isUnlocked
                ? `Lv.${prog.level}${passiveSummary.highestGate ? ` • ${passiveSummary.highestGate.name}` : ''}`
                : 'Chưa mở khóa'}
            </span>
            <div
              className="star-row"
              style={{ gap: maxStars > 5 ? 2 : 3 }}
              aria-label={`Cấp sao ${isUnlocked ? prog.stars : 0}/${maxStars}`}
            >
              {Array.from({ length: maxStars }, (_, idx) => idx + 1).map((s) => {
                const lit = isUnlocked && s <= prog.stars;
                return (
                  <span
                    key={s}
                    className={`star-pip ${lit ? 'lit' : 'dim'}`}
                    style={{ fontSize: maxStars > 5 ? 15 : 18 }}
                  >
                    ★
                  </span>
                );
              })}
            </div>
          </div>

          {/* Left Floating Column: Element Badge + Rarity Pill + Linked Skill Icon */}
          <div className="star-left-column">
            <div
              className="star-element-circle"
              style={{ background: theme.elementBg }}
              title={`Hệ ${elem.name}`}
            >
              {hero.elementIconOverride ?? elem.icon}
            </div>
            <div
              className="star-rarity-tag"
              style={{
                background: theme.rarityBg,
                borderColor: theme.rarityBorder,
                color: theme.rarityText,
              }}
            >
              {theme.rarityLabel}
            </div>
            <button
              className="star-skill-badge"
              onClick={(e) => {
                e.stopPropagation();
                setActiveSkillTip({
                  title: hero.linkedSkill.name,
                  tag: 'Kỹ năng liên kết',
                  desc: hero.linkedSkill.description,
                });
              }}
              title={hero.linkedSkill.name}
            >
              <span>{hero.linkedSkill.icon}</span>
              <span className="star-skill-tag">LK</span>
            </button>
          </div>

          {/* Right Floating Column: CB & TK Skill Icons */}
          <div className="star-right-column">
            <button
              className="star-skill-badge"
              onClick={(e) => {
                e.stopPropagation();
                setActiveSkillTip({
                  title: hero.cbSkill.name,
                  tag: 'Kỹ năng liên kết (CB)',
                  desc: hero.cbSkill.description,
                });
              }}
              title={hero.cbSkill.name}
            >
              <span>{hero.cbSkill.icon}</span>
              <span className="star-skill-tag">CB</span>
              {!isUnlocked && <span className="star-skill-lock">🔒</span>}
            </button>

            <button
              className="star-skill-badge"
              onClick={(e) => {
                e.stopPropagation();
                setActiveSkillTip({
                  title: hero.tkSkill.name,
                  tag: 'Tuyệt kỹ (TK)',
                  desc: hero.tkSkill.description,
                });
              }}
              title={hero.tkSkill.name}
            >
              <span>{hero.tkSkill.icon}</span>
              <span className="star-skill-tag">TK</span>
              {!isUnlocked && <span className="star-skill-lock">🔒</span>}
            </button>
          </div>

          {/* Left / Right Smooth Hero Switch Arrows */}
          <button
            className="star-arrow star-arrow-left"
            onClick={(e) => {
              e.stopPropagation();
              switchHero(-1);
            }}
            aria-label="Hero trước"
          >
            ‹
          </button>
          <button
            className="star-arrow star-arrow-right"
            onClick={(e) => {
              e.stopPropagation();
              switchHero(1);
            }}
            aria-label="Hero tiếp"
          >
            ›
          </button>

          {/* Bold Outlined Hero Name + Active Preview Gate Label Below Feet */}
          <div className="star-hero-nameplate">
            <span className="star-hero-name-text">
              {hero.name} – {hero.title}
            </span>
            {previewGate && (
              <div
                style={{
                  marginTop: 2,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  background: 'rgba(28, 16, 10, 0.72)',
                  border: `1.5px solid ${previewGate.auraColor}`,
                  color: '#fff',
                  borderRadius: 999,
                  padding: '2px 9px',
                  fontSize: 10.5,
                  fontWeight: 800,
                }}
              >
                <span>{previewGate.icon}</span>
                <span>
                  {previewGate.name} ({previewGate.unlockStar}★) • {previewGate.visualLabel}
                </span>
              </div>
            )}
          </div>
        </ShowcaseStage>

        {/* Tapped Skill Description Bubble */}
        {activeSkillTip && (
          <div className="star-skill-tooltip" onClick={() => setActiveSkillTip(null)}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>
                {activeSkillTip.title}{' '}
                <span style={{ fontSize: 10, color: '#f57c00' }}>({activeSkillTip.tag})</span>
              </strong>
              <span style={{ fontSize: 11, opacity: 0.65 }}>✕</span>
            </div>
            <div style={{ fontSize: 11.5, marginTop: 2 }}>{activeSkillTip.desc}</div>
          </div>
        )}
      </div>

      {/* Bottom Panel: Passive Gates (Bát Môn) + Star Milestones + Buy Shards + Star-Up CTA */}
      <div className="star-milestones-panel">
        {/* Panel Mode Tabs + Quick Shard Shop */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 6,
            marginBottom: 7,
          }}
        >
          <div style={{ display: 'flex', gap: 5 }}>
            <button
              className={`btn-pastel ${panelTab === 'passives' ? 'btn-gold' : 'btn-soft'}`}
              style={{ padding: '5px 10px', fontSize: 11 }}
              onClick={() => setPanelTab('passives')}
            >
              🔥 {hero.id === 'kaito_monk' ? `Bát Môn (${passiveSummary.unlockedGates.length}/8)` : `Passive (${passiveSummary.unlockedGates.length}/${passives.length})`}
            </button>
            <button
              className={`btn-pastel ${panelTab === 'stars' ? 'btn-gold' : 'btn-soft'}`}
              style={{ padding: '5px 10px', fontSize: 11 }}
              onClick={() => setPanelTab('stars')}
            >
              ⭐ Mốc Sao
            </button>
          </div>

          <div style={{ display: 'flex', gap: 4 }}>
            <button
              className="btn-pastel btn-mint"
              style={{ padding: '4px 7px', fontSize: 10 }}
              onClick={() => void handleBuyShards('gold')}
              title={`Mua +${HERO_SHARD_PACK_SIZE} Mảnh ${hero.name} bằng Vàng Meta`}
            >
              +{HERO_SHARD_PACK_SIZE} Mảnh (🪙{HERO_SHARD_PACK_GOLD_COST})
            </button>
            <button
              className="btn-pastel btn-soft"
              style={{ padding: '4px 7px', fontSize: 10 }}
              onClick={() => void handleBuyShards('gems')}
              title={`Mua +${HERO_SHARD_PACK_SIZE} Mảnh ${hero.name} bằng Kim Cương`}
            >
              +{HERO_SHARD_PACK_SIZE} (💎{HERO_SHARD_PACK_GEM_COST})
            </button>
          </div>
        </div>

        <div className="star-milestones-list">
          {panelTab === 'passives' && passives.length > 0
            ? passives.map((g) => {
                const reached = isUnlocked && prog.stars >= g.unlockStar;
                const isSelected = previewGate?.level === g.level;
                return (
                  <button
                    key={g.level}
                    type="button"
                    onClick={() => setPreviewGateLevel(g.level)}
                    className={`star-milestone-row ${reached ? 'reached' : 'locked'}`}
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      cursor: 'pointer',
                      fontFamily: 'inherit',
                      borderColor: isSelected ? g.auraColor : undefined,
                      boxShadow: isSelected ? `0 0 0 2px ${g.auraColor}66` : undefined,
                      padding: '6px 8px',
                    }}
                  >
                    {g.spritePath ? (
                      <div
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: 10,
                          background: `radial-gradient(circle, ${g.auraColor}55 0%, #fffaf2 78%)`,
                          border: `1.5px solid ${reached ? g.auraColor : '#d6c5b3'}`,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                          overflow: 'hidden',
                        }}
                      >
                        <img
                          src={g.spritePath}
                          alt={g.name}
                          style={{ width: 34, height: 34, objectFit: 'contain' }}
                        />
                      </div>
                    ) : (
                      <div className="star-milestone-icon">{g.icon}</div>
                    )}

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: 12, color: '#3e2748' }}>{g.name}</strong>
                        <span className={`star-milestone-badge ${reached ? 'reached' : ''}`}>
                          {g.unlockStar}★
                        </span>
                        <span
                          style={{
                            fontSize: 9.5,
                            fontWeight: 800,
                            padding: '1px 6px',
                            borderRadius: 999,
                            background: `${g.auraColor}2e`,
                            color: '#4a2e1f',
                          }}
                        >
                          {g.visualLabel}
                        </span>
                      </div>
                      <div className="star-milestone-desc" style={{ marginTop: 1 }}>
                        {g.description}
                      </div>
                    </div>

                    <span style={{ fontSize: 11, fontWeight: 900, color: reached ? '#1f8a58' : '#9c879f' }}>
                      {reached ? '✓' : '🔒'}
                    </span>
                  </button>
                );
              })
            : hero.starMilestones.map((m) => {
                const reached = isUnlocked && prog.stars >= m.star;
                return (
                  <div
                    key={m.star}
                    className={`star-milestone-row ${reached ? 'reached' : 'locked'}`}
                  >
                    <div className="star-milestone-icon">{m.icon}</div>
                    <span className={`star-milestone-badge ${reached ? 'reached' : ''}`}>
                      {m.star}★
                    </span>
                    <div className="star-milestone-desc">{m.description}</div>
                  </div>
                );
              })}
        </div>

        {/* Bottom CTA Buttons */}
        <div className="star-footer-actions">
          {isUnlocked && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 7 }}>
              <button
                className={`btn-pastel ${isMain ? 'btn-soft' : 'btn-gold'}`}
                style={{ padding: '7px 6px', fontSize: 11.5 }}
                disabled={isMain}
                onClick={() => void handleSetMain()}
              >
                {isMain ? '✓ Đang là Chính' : '👑 Chọn làm Chính'}
              </button>
              <button
                className={`btn-pastel ${isSupport ? 'btn-danger' : 'btn-mint'}`}
                style={{ padding: '7px 6px', fontSize: 11.5 }}
                disabled={isMain}
                onClick={() => void handleToggleSupport()}
              >
                {isMain ? '—' : isSupport ? '❌ Gỡ Hỗ Trợ' : '🤝 Chọn Hỗ Trợ'}
              </button>
            </div>
          )}

          <button
            className={`btn-pastel ${canAffordAction ? 'btn-primary' : 'btn-soft'}`}
            style={{
              width: '100%',
              padding: '12px 14px',
              fontSize: 14.5,
              background: canAffordAction ? theme.rarityBg : undefined,
              boxShadow: canAffordAction ? '0 4px 0 rgba(120, 48, 8, 0.45)' : undefined,
            }}
            disabled={!canAffordAction}
            onClick={() => void handleUnlockOrStarUp()}
          >
            {isMaxStar
              ? `✨ ĐÃ ĐẠT TỐI ĐA ${maxStars}★ (${passiveSummary.highestGate?.name ?? 'MAX'}) ✨`
              : !isUnlocked
                ? `🔓 Mở khóa + Passive Lv.1 (${availableShards}/${requiredShards} Mảnh)`
                : `⭐ Tăng lên ${prog.stars + 1}★ → Mở ${passives.find((g) => g.unlockStar === prog.stars + 1)?.name ?? 'Passive mới'} (${availableShards}/${requiredShards})`}
          </button>
        </div>
      </div>
    </div>
  );
};
