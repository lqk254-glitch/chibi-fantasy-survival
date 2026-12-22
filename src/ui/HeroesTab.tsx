import React, { useState } from 'react';
import { ELEMENTS, HEROES, getHeroById } from '../data';
import { computeHeroPassives, getHeroLevelUpCost, getHeroMaxStars, getHeroScaledStats } from '../meta/playerStats';
import { computeSquadResonance } from '../meta/elements';
import { saveManager, type SaveDataV2 } from '../save/saveManager';
import { ShowcaseStage } from './ShowcaseStage';
import { getHeroShowcaseTheme } from './showcaseTheme';
import { HeroStarModal } from './HeroStarModal';

interface HeroesTabProps {
  save: SaveDataV2;
  onGoGacha?: () => void;
}

export const HeroesTab: React.FC<HeroesTabProps> = ({ save, onGoGacha }) => {
  const [selectedId, setSelectedId] = useState(save.squad.mainHeroId);
  const [slideDir, setSlideDir] = useState<'left' | 'right' | 'none'>('none');
  const [starModalOpen, setStarModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const hero = getHeroById(selectedId);
  const prog = save.heroes[hero.id] ?? { unlocked: false, level: 1, stars: 1, shards: 0 };
  const elem = ELEMENTS[hero.element];
  const theme = getHeroShowcaseTheme(hero.rarity, hero.element);
  const scaled = getHeroScaledStats(hero.id, prog.level, prog.stars);
  const heroPassives = computeHeroPassives(hero.id, prog.stars, prog.unlocked);
  const heroMaxStars = getHeroMaxStars(hero.id);

  const isMain = save.squad.mainHeroId === hero.id;
  const isSupport = save.squad.supportHeroIds.includes(hero.id);
  const lvlCost = getHeroLevelUpCost(prog.level);
  const resonance = computeSquadResonance(save);

  const flashToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2000);
  };

  const selectHero = (nextId: string) => {
    const prevIdx = HEROES.findIndex((h) => h.id === selectedId);
    const nextIdx = HEROES.findIndex((h) => h.id === nextId);
    setSlideDir(nextIdx >= prevIdx ? 'left' : 'right');
    setSelectedId(nextId);
  };

  const handleSetMain = async () => {
    if (!prog.unlocked) return;
    await saveManager.update((draft) => {
      draft.squad.mainHeroId = hero.id;
      draft.squad.supportHeroIds = draft.squad.supportHeroIds.filter((id) => id !== hero.id);
    });
    flashToast(`Đã chọn ${hero.name} làm Anh Hùng Chính!`);
  };

  const handleToggleSupport = async () => {
    if (!prog.unlocked || isMain) return;
    await saveManager.update((draft) => {
      if (draft.squad.supportHeroIds.includes(hero.id)) {
        draft.squad.supportHeroIds = draft.squad.supportHeroIds.filter((id) => id !== hero.id);
      } else {
        if (draft.squad.supportHeroIds.length >= 2) {
          draft.squad.supportHeroIds.shift();
        }
        draft.squad.supportHeroIds.push(hero.id);
      }
    });
    flashToast(isSupport ? `Đã gỡ ${hero.name} khỏi Hỗ Trợ.` : `Đã thêm ${hero.name} vào Đội Hỗ Trợ!`);
  };

  const handleLevelUp = async () => {
    if (!prog.unlocked || save.currencies.gold < lvlCost) return;
    await saveManager.update((draft) => {
      draft.currencies.gold -= lvlCost;
      draft.heroes[hero.id].level += 1;
    });
    flashToast(`${hero.name} tăng lên Lv.${prog.level + 1}!`);
  };

  return (
    <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8, paddingBottom: 4 }}>
      {toast && (
        <div
          style={{
            background: '#e0f7ea',
            border: '1.5px solid #63d6a1',
            color: '#1b573b',
            padding: '6px 10px',
            borderRadius: 12,
            fontSize: 11.5,
            fontWeight: 800,
            textAlign: 'center',
          }}
        >
          {toast}
        </div>
      )}

      {/* Squad Strip */}
      <div className="stage-card" style={{ padding: '7px 10px' }}>
        <div style={{ fontSize: 10, fontWeight: 900, color: '#7e6889', marginBottom: 4 }}>
          ĐỘI HÌNH XUẤT TRẬN (1 CHÍNH + 2 HỖ TRỢ ĐỒNG HÀNH)
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
          <div className="stat-chip" style={{ background: '#ffeaf4', borderColor: '#f5a9cd' }}>
            Chính
            <strong style={{ fontSize: 12 }}>{getHeroById(save.squad.mainHeroId).name}</strong>
          </div>
          {[0, 1].map((idx) => {
            const supId = save.squad.supportHeroIds[idx];
            return (
              <div key={idx} className="stat-chip">
                Hỗ trợ {idx + 1}
                <strong style={{ fontSize: 12 }}>{supId ? getHeroById(supId).name : 'Trống'}</strong>
              </div>
            );
          })}
        </div>
        {resonance.label ? (
          <div
            style={{
              marginTop: 6,
              background: '#fff4d4',
              border: '1.5px solid #f0be55',
              borderRadius: 10,
              padding: '4px 8px',
              fontSize: 11,
              fontWeight: 900,
              color: '#8a5209',
              textAlign: 'center',
            }}
          >
            ✨ {resonance.label}: {resonance.description}
          </div>
        ) : (
          <div
            style={{
              marginTop: 5,
              fontSize: 10,
              fontWeight: 700,
              color: '#8c7596',
              textAlign: 'center',
            }}
          >
            💡 Xếp 2-3 Hero cùng hệ hoặc 3 hệ khác nhau để kích hoạt Cộng Hưởng Nguyên Tố!
          </div>
        )}
      </div>

      {/* Hero Cards Row (Synchronized Spotlight Theme per Hero!) */}
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${HEROES.length}, 1fr)`, gap: 5 }}>
        {HEROES.map((h) => {
          const hp = save.heroes[h.id];
          const el = ELEMENTS[h.element];
          const hTheme = getHeroShowcaseTheme(h.rarity, h.element);
          const active = h.id === selectedId;
          return (
            <button
              key={h.id}
              onClick={() => selectHero(h.id)}
              style={{
                position: 'relative',
                border: active ? '2.5px solid #fff' : '2px solid rgba(255,255,255,0.65)',
                boxShadow: active ? '0 0 0 2.5px #f57c00, 0 4px 10px rgba(80,35,10,0.25)' : '0 2px 6px rgba(60,30,20,0.12)',
                background: hTheme.gradient,
                borderRadius: 14,
                padding: '5px 3px',
                opacity: hp?.unlocked ? 1 : 0.72,
                cursor: 'pointer',
                fontFamily: 'inherit',
                textAlign: 'center',
                overflow: 'hidden',
              }}
            >
              {h.spritePath ? (
                <img
                  src={h.spritePath}
                  alt={h.name}
                  style={{
                    width: 34,
                    height: 34,
                    objectFit: 'contain',
                    display: 'block',
                    margin: '0 auto 1px',
                  }}
                />
              ) : (
                <div style={{ fontSize: 20, lineHeight: '34px' }}>
                  {h.elementIconOverride ?? el.icon}
                </div>
              )}
              <div
                style={{
                  fontSize: 10.5,
                  fontWeight: 900,
                  color: '#fff',
                  textShadow: '0 1px 3px rgba(45,18,6,0.85)',
                }}
              >
                {h.name}
              </div>
              <div
                style={{
                  fontSize: 9,
                  fontWeight: 900,
                  color: '#fff8d6',
                  textShadow: '0 1px 2px rgba(45,18,6,0.8)',
                }}
              >
                {hp?.unlocked ? `${hp.stars}★ L${hp.level}` : '🔒'}
              </div>
            </button>
          );
        })}
      </div>

      {/* Synchronized Showcase Stage Preview */}
      <div className="hero-showcase-card" style={{ flex: 'none', minHeight: 260, borderColor: theme.rarityBorder }}>
        <div
          className="hero-preview-stage"
          style={{ minHeight: 170, cursor: 'pointer' }}
          onClick={() => setStarModalOpen(true)}
          title="Chạm để mở màn Tăng Sao Anh Hùng"
        >
          <ShowcaseStage
            hero={hero}
            compact={true}
            slideDirection={slideDir}
            overrideSpritePath={heroPassives.highestGate?.spritePath ?? null}
            overrideAuraColor={heroPassives.highestGate?.auraColor ?? null}
          >
            <div className="hero-showcase-overlay-top" style={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 4 }}>
              <span
                className="element-badge"
                style={{
                  background: theme.elementBg,
                  color: '#fff',
                  borderColor: '#fff7e0',
                }}
              >
                {hero.elementIconOverride ?? elem.icon} {elem.name}
              </span>
              <span
                className="element-badge"
                style={{
                  background: theme.rarityBg,
                  color: theme.rarityText,
                  borderColor: theme.rarityBorder,
                }}
              >
                {theme.rarityLabel} • {prog.unlocked ? `${prog.stars}/${heroMaxStars}★` : 'Chưa mở'}
              </span>
            </div>
          </ShowcaseStage>
        </div>

        <div className="hero-showcase-overlay-bottom" style={{ margin: '6px 8px 8px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
            <strong style={{ fontSize: 14, color: '#3e2748', whiteSpace: 'nowrap' }}>
              {hero.name} – {hero.title}
            </strong>
            <span style={{ fontSize: 11, fontWeight: 900, color: '#e65100', whiteSpace: 'nowrap' }}>
              {prog.unlocked ? `Lv.${prog.level}` : '🔒 Khóa'}
            </span>
          </div>
          <div style={{ fontSize: 10.5, color: '#5c4666', fontWeight: 700, marginTop: 2 }}>
            <b>CB:</b> {hero.cbSkill.name} • <b>TK:</b> {hero.tkSkill.name}
          </div>
          {heroPassives.highestGate && (
            <div style={{ fontSize: 10.5, color: '#b45309', fontWeight: 900, marginTop: 1 }}>
              {heroPassives.highestGate.icon} Passive ({heroPassives.unlockedGates.length}/{hero.passives?.length ?? 5}):{' '}
              <b>{heroPassives.highestGate.name}</b> — {heroPassives.highestGate.visualLabel}
            </div>
          )}
          <div style={{ fontSize: 10.5, color: '#217a4d', fontWeight: 800, marginTop: 1 }}>
            🤝 Hỗ trợ: {hero.supportAuraText}
          </div>
          <div className="stat-chips" style={{ marginTop: 6 }}>
            <div className="stat-chip">
              HP <strong>{scaled.maxHp}</strong>
            </div>
            <div className="stat-chip">
              Công <strong>{scaled.attack}</strong>
            </div>
            <div className="stat-chip">
              Chí mạng <strong>{(scaled.critRate * 100).toFixed(0)}%</strong>
            </div>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
        <button
          className="btn-pastel btn-primary"
          style={{
            padding: '10px 6px',
            fontSize: 12.5,
            background: theme.rarityBg,
            boxShadow: '0 4px 0 rgba(120, 48, 8, 0.4)',
          }}
          onClick={() => setStarModalOpen(true)}
        >
          {prog.unlocked ? '🔥 Passive & Tăng Sao' : '🔓 Mở khóa / Passive'}
        </button>

        <button
          className={`btn-pastel ${prog.unlocked && save.currencies.gold >= lvlCost ? 'btn-gold' : 'btn-soft'}`}
          style={{ padding: '10px 6px', fontSize: 12 }}
          disabled={!prog.unlocked || save.currencies.gold < lvlCost}
          onClick={() => void handleLevelUp()}
        >
          ⬆️ Nâng Lv (🪙{lvlCost})
        </button>

        {prog.unlocked && (
          <>
            <button
              className={`btn-pastel ${isMain ? 'btn-soft' : 'btn-mint'}`}
              style={{ padding: '9px 6px', fontSize: 12 }}
              disabled={isMain}
              onClick={() => void handleSetMain()}
            >
              {isMain ? '✓ Đang là Chính' : '👑 Đặt làm Chính'}
            </button>
            <button
              className={`btn-pastel ${isSupport ? 'btn-danger' : 'btn-soft'}`}
              style={{ padding: '9px 6px', fontSize: 12 }}
              disabled={isMain}
              onClick={() => void handleToggleSupport()}
            >
              {isMain ? '—' : isSupport ? '❌ Gỡ Hỗ Trợ' : '🤝 Thêm Hỗ Trợ'}
            </button>
          </>
        )}
      </div>

      {/* Full Hero Star Upgrade Screen Modal */}
      {starModalOpen && (
        <HeroStarModal
          save={save}
          initialHeroId={hero.id}
          onClose={() => setStarModalOpen(false)}
          onGoGacha={onGoGacha}
        />
      )}
    </div>
  );
};
