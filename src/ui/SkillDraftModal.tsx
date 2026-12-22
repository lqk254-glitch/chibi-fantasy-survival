import React from 'react';
import { ELEMENTS, getHeroById, getSkillById } from '../data';
import { SkillArtIcon } from './GameIcon';
import type { ActiveSkillState, SkillDraftOption } from '../core/types';

interface SkillDraftModalProps {
  level: number;
  equippedSkills: ActiveSkillState[];
  options: SkillDraftOption[];
  rerollsLeft: number;
  onSelect: (skillId: string) => void;
  onReroll: () => void;
}

const SYNERGY_MAP: Record<string, { heroId: string; text: string }> = {
  konoha_whirlwind: {
    heroId: 'kaito_monk',
    text: 'Thể Thuật Độc Quyền: Tiến hóa Lv6 triệu hồi Hổ Xanh càn quét!',
  },
  dynamic_entry: {
    heroId: 'kaito_monk',
    text: 'Thể Thuật Độc Quyền: Tiến hóa Lv6 phân thân Flash Impact!',
  },
  leaf_rising_wind: {
    heroId: 'kaito_monk',
    text: 'Thể Thuật Độc Quyền: Tiến hóa Lv6 giậm Sky Breaker vỡ đất!',
  },
  orbit_blades: {
    heroId: 'kaito_monk',
    text: 'Liên kết Quyền Sư: Tăng tốc độ xoay & cộng hưởng cận chiến.',
  },
  fireball: {
    heroId: 'kael_flameblade',
    text: 'Liên kết Hỏa Kiếm: Tăng vùng nổ và sát thương thiêu đốt.',
  },
  frost_shield: {
    heroId: 'lina_frostmage',
    text: 'Liên kết Tuyết Hoa: Vòng băng làm chậm sâu hơn.',
  },
  chain_lightning: {
    heroId: 'aria_starblade',
    text: 'Liên kết Ánh Sao: Tăng tầm lan tia sét giữa các mục tiêu.',
  },
};

export const SkillDraftModal: React.FC<SkillDraftModalProps> = ({
  level,
  equippedSkills,
  options,
  rerollsLeft,
  onSelect,
  onReroll,
}) => {
  const activeEquipped = equippedSkills.filter((s) => getSkillById(s.id).category === 'active');
  const passiveEquipped = equippedSkills.filter((s) => getSkillById(s.id).category === 'passive');

  return (
    <div className="draft-overlay">
      {/* Header Title */}
      <div style={{ textAlign: 'center' }}>
        <div className="outlined-text" style={{ fontSize: 22 }}>
          Chọn kỹ năng
        </div>
        <div style={{ fontSize: 11, fontWeight: 900, color: '#ffe082', marginTop: 1 }}>
          THĂNG CẤP LV.{level}
        </div>
      </div>

      {/* Equipped Active / Passive Build Tracker Bar (Screenshot 6, 8, 12) */}
      <div className="draft-slot-tracker">
        <span style={{ fontSize: 13 }}>⚔️</span>
        {[0, 1, 2, 3].map((i) => {
          const sk = activeEquipped[i];
          const cfg = sk ? getSkillById(sk.id) : null;
          return (
            <div key={`a-${i}`} className="draft-slot-dot">
              {cfg ? <SkillArtIcon skillId={cfg.id} size={18} fallback={cfg.icon} /> : ''}
              {sk && (
                <span
                  style={{
                    position: 'absolute',
                    bottom: -4,
                    right: -3,
                    fontSize: 8.5,
                    fontWeight: 900,
                    color: '#fff',
                    background: '#f57c00',
                    borderRadius: 999,
                    padding: '0 3px',
                  }}
                >
                  {sk.level}
                </span>
              )}
            </div>
          );
        })}
        <span style={{ color: '#8e9eb8', fontWeight: 900, margin: '0 2px' }}>/</span>
        {[0, 1, 2].map((i) => {
          const sk = passiveEquipped[i];
          const cfg = sk ? getSkillById(sk.id) : null;
          return (
            <div key={`p-${i}`} className="draft-slot-dot">
              {cfg ? <SkillArtIcon skillId={cfg.id} size={18} fallback={cfg.icon} /> : ''}
              {sk && (
                <span
                  style={{
                    position: 'absolute',
                    bottom: -4,
                    right: -3,
                    fontSize: 8.5,
                    fontWeight: 900,
                    color: '#fff',
                    background: '#2e9e6d',
                    borderRadius: 999,
                    padding: '0 3px',
                  }}
                >
                  {sk.level}
                </span>
              )}
            </div>
          );
        })}
        <span style={{ fontSize: 13 }}>🛡️</span>
      </div>

      {/* 3 Side-by-Side Vertical Golden Banner Scroll Cards */}
      <div className="draft-cards-row">
        {options.map((opt) => {
          const elem = ELEMENTS[opt.skill.element];
          const isMaxEvolution = opt.nextLevel >= opt.skill.maxLevel;
          const syn = SYNERGY_MAP[opt.skill.id];
          const synHero = syn ? getHeroById(syn.heroId) : null;

          return (
            <div key={opt.skill.id} className="draft-banner-col">
              <button className="draft-banner-card" onClick={() => onSelect(opt.skill.id)}>
                <div className={`draft-banner-inner ${isMaxEvolution ? 'evolved' : ''}`}>
                  {/* Skill Title */}
                  <div
                    className="outlined-sm"
                    style={{
                      fontSize: 12,
                      lineHeight: 1.15,
                      textAlign: 'center',
                      minHeight: 28,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {opt.skill.name}
                  </div>

                  {/* Glossy Skill Icon Frame */}
                  <div
                    className="draft-icon-frame"
                    style={{
                      background: `linear-gradient(155deg, ${elem.palette.secondary}, ${elem.palette.primary})`,
                    }}
                  >
                    <SkillArtIcon skillId={opt.skill.id} size={46} fallback={opt.skill.icon} />
                  </div>

                  {/* 5-Star Level Indicator (Glowing Red Star on Evolution!) */}
                  <div style={{ display: 'flex', gap: 1, marginBottom: 7 }}>
                    {isMaxEvolution ? (
                      <span style={{ fontSize: 15, color: '#ff3b30', textShadow: '0 1px 2px #3b1008' }}>
                        ★ TIẾN HÓA
                      </span>
                    ) : (
                      Array.from({ length: opt.skill.maxLevel }, (_, idx) => idx + 1).map((s) => (
                        <span
                          key={s}
                          style={{
                            fontSize: opt.skill.maxLevel > 5 ? 10 : 12,
                            color: s <= opt.nextLevel ? '#ff9f00' : '#9c8a6e',
                            textShadow: s <= opt.nextLevel ? '0 1px 1px #4d2600' : 'none',
                          }}
                        >
                          ★
                        </span>
                      ))
                    )}
                  </div>

                  {/* Parchment Description */}
                  <div
                    style={{
                      fontSize: 10.5,
                      lineHeight: 1.32,
                      color: '#3b2412',
                      fontWeight: 800,
                      textAlign: 'center',
                      padding: '0 3px',
                    }}
                  >
                    {opt.nextDescription}
                  </div>
                </div>
              </button>

              {/* Chained Hero Synergy Badge Below Card (Screenshot 6 & 12) */}
              {syn && synHero && (
                <div className="draft-synergy-box">
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 4,
                      marginBottom: 3,
                    }}
                  >
                    {synHero.spritePath ? (
                      <img
                        src={synHero.spritePath}
                        alt={synHero.name}
                        style={{
                          width: 20,
                          height: 20,
                          borderRadius: '50%',
                          border: '1.5px solid #ffd54f',
                          background: '#f57c00',
                          objectFit: 'contain',
                        }}
                      />
                    ) : (
                      <span>{ELEMENTS[synHero.element].icon}</span>
                    )}
                    <span className="outlined-sm" style={{ fontSize: 9.5, color: '#ffe082' }}>
                      Liên kết {synHero.name}
                    </span>
                  </div>
                  <div style={{ lineHeight: 1.25 }}>◆ {syn.text}</div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Golden Reroll Button ("Làm mới") */}
      <button
        className="btn-pastel btn-primary"
        style={{ padding: '10px 26px', fontSize: 14 }}
        disabled={rerollsLeft <= 0}
        onClick={onReroll}
      >
        🔄 Làm mới {rerollsLeft > 0 ? `(${rerollsLeft})` : '(Hết)'}
      </button>
    </div>
  );
};
