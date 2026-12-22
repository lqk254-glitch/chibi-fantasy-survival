import React, { useState } from 'react';
import { ELEMENTS, SKILLS } from '../data';
import { SKILL_CODEX_DATA, getSkillCodexEntry } from '../skills/codexData';
import { saveManager, type SaveDataV2 } from '../save/saveManager';
import { SkillArtIcon } from './GameIcon';
import type { SkillConfig } from '../core/types';

interface SkillsCodexTabProps {
  save: SaveDataV2;
}

const QUALITY_TIERS = SKILL_CODEX_DATA.qualityTiers;

export const SkillsCodexTab: React.FC<SkillsCodexTabProps> = ({ save }) => {
  const [selectedSkill, setSelectedSkill] = useState<SkillConfig | null>(null);
  const [modalTab, setModalTab] = useState<'breakthrough' | 'star'>('breakthrough');
  const [toast, setToast] = useState<string | null>(null);

  const flashToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2000);
  };

  const getCodex = (id: string) =>
    save.skillCodex[id] ?? { tier: 1, stars: 1, shards: 20 };

  const handleBreakthrough = async (skill: SkillConfig) => {
    const prog = getCodex(skill.id);
    if (prog.tier >= 5) return;
    const costShards = prog.tier * 25;
    const total = prog.shards + save.currencies.skillShards;
    if (total < costShards) return;

    await saveManager.update((draft) => {
      if (!draft.skillCodex[skill.id]) {
        draft.skillCodex[skill.id] = { tier: 1, stars: 1, shards: 0 };
      }
      let rem = costShards;
      const takeOwn = Math.min(draft.skillCodex[skill.id].shards, rem);
      draft.skillCodex[skill.id].shards -= takeOwn;
      rem -= takeOwn;
      if (rem > 0) {
        draft.currencies.skillShards = Math.max(0, draft.currencies.skillShards - rem);
      }
      draft.skillCodex[skill.id].tier = Math.min(5, draft.skillCodex[skill.id].tier + 1);
    });
    flashToast(`✨ ${skill.name} đột phá lên ${QUALITY_TIERS[prog.tier].label}!`);
  };

  const handleStarUp = async (skill: SkillConfig) => {
    const prog = getCodex(skill.id);
    if (prog.stars >= 5) return;
    const costShards = (prog.stars + 1) * 20;
    const total = prog.shards + save.currencies.skillShards;
    if (total < costShards) return;

    await saveManager.update((draft) => {
      if (!draft.skillCodex[skill.id]) {
        draft.skillCodex[skill.id] = { tier: 1, stars: 1, shards: 0 };
      }
      let rem = costShards;
      const takeOwn = Math.min(draft.skillCodex[skill.id].shards, rem);
      draft.skillCodex[skill.id].shards -= takeOwn;
      rem -= takeOwn;
      if (rem > 0) {
        draft.currencies.skillShards = Math.max(0, draft.currencies.skillShards - rem);
      }
      draft.skillCodex[skill.id].stars = Math.min(5, draft.skillCodex[skill.id].stars + 1);
    });
    flashToast(`⭐ ${skill.name} tăng lên ${prog.stars + 1}★!`);
  };

  const selProg = selectedSkill ? getCodex(selectedSkill.id) : null;
  const selTotalShards = selProg ? selProg.shards + save.currencies.skillShards : 0;

  return (
    <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8, paddingBottom: 4 }}>
      {/* Tactical Corkboard Header (Screenshot 2) */}
      <div className="codex-corkboard">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <div className="outlined-text" style={{ fontSize: 18 }}>
            Kỹ Năng
          </div>
          <div className="rpg-currency-pill" style={{ padding: '3px 9px' }}>
            🧩 Mảnh KN: {save.currencies.skillShards}
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-around', alignItems: 'center', padding: '4px 0' }}>
          {SKILLS.slice(0, 4).map((sk, idx) => (
            <div
              key={sk.id}
              style={{
                width: 50,
                height: 50,
                background: '#fffaf0',
                border: '2px solid #3b2314',
                borderRadius: 8,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 24,
                transform: `rotate(${idx % 2 === 0 ? -5 : 5}deg)`,
                boxShadow: '0 4px 10px rgba(0,0,0,0.45)',
                position: 'relative',
              }}
            >
              <span
                style={{
                  position: 'absolute',
                  top: -5,
                  width: 9,
                  height: 9,
                  borderRadius: '50%',
                  background: '#e53935',
                  border: '1.5px solid #fff',
                }}
              />
              <SkillArtIcon skillId={sk.id} size={32} fallback={sk.icon} />
            </div>
          ))}
        </div>
      </div>

      {/* 3-Column Parchment Skill Codex Grid (Screenshot 2) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 7 }}>
        {SKILLS.map((sk) => {
          const prog = getCodex(sk.id);
          const elem = ELEMENTS[sk.element];
          const tierInfo = QUALITY_TIERS[Math.min(4, prog.tier - 1)];
          const shardNeed = (prog.stars + 1) * 20;
          const total = prog.shards + save.currencies.skillShards;

          return (
            <button
              key={sk.id}
              className="codex-card"
              onClick={() => {
                setSelectedSkill(sk);
                setModalTab('breakthrough');
              }}
            >
              <div
                className="outlined-sm"
                style={{
                  fontSize: 10.5,
                  lineHeight: 1.15,
                  textAlign: 'center',
                  minHeight: 24,
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                {sk.name}
              </div>

              <div
                style={{
                  position: 'relative',
                  width: 56,
                  height: 56,
                  borderRadius: 12,
                  border: `2.5px solid ${tierInfo.color}`,
                  background: `linear-gradient(155deg, ${elem.palette.secondary}, ${elem.palette.primary})`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 28,
                  boxShadow: '0 3px 6px rgba(0,0,0,0.28)',
                }}
              >
                <span
                  style={{
                    position: 'absolute',
                    top: -6,
                    left: -6,
                    width: 20,
                    height: 20,
                    borderRadius: '50%',
                    background: '#2b1b12',
                    border: '1.5px solid #fff',
                    fontSize: 11,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {elem.icon}
                </span>
                <SkillArtIcon skillId={sk.id} size={38} fallback={sk.icon} />
              </div>

              <div style={{ display: 'flex', gap: 1 }}>
                {[1, 2, 3, 4, 5].map((s) => (
                  <span
                    key={s}
                    style={{
                      fontSize: 11,
                      color: s <= prog.stars ? '#ffbe0b' : '#856c50',
                      textShadow: s <= prog.stars ? '0 1px 1px #422205' : 'none',
                    }}
                  >
                    ★
                  </span>
                ))}
              </div>

              <div
                style={{
                  width: '100%',
                  height: 14,
                  background: '#4a3525',
                  borderRadius: 999,
                  overflow: 'hidden',
                  position: 'relative',
                }}
              >
                <div
                  style={{
                    width: `${Math.min(100, (total / shardNeed) * 100)}%`,
                    height: '100%',
                    background: 'linear-gradient(90deg, #43d9bd, #3ab5ff)',
                  }}
                />
                <span
                  style={{
                    position: 'absolute',
                    inset: 0,
                    fontSize: 9,
                    fontWeight: 900,
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {total}/{shardNeed}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* 2-Tab Parchment Skill Detail Modal (Screenshots 3 & 4!) */}
      {selectedSkill && selProg && (
        <div className="modal-backdrop" onClick={() => setSelectedSkill(null)}>
          <div style={{ width: '100%', maxWidth: 380 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-panel" style={{ padding: '14px 13px', borderRadius: '20px 20px 20px 6px' }}>
              {toast && (
                <div
                  style={{
                    background: '#d6f5e3',
                    border: '1.5px solid #2e9e6d',
                    color: '#145236',
                    borderRadius: 10,
                    padding: '5px 8px',
                    fontSize: 11.5,
                    fontWeight: 800,
                    textAlign: 'center',
                    marginBottom: 8,
                  }}
                >
                  {toast}
                </div>
              )}

              {/* Skill Header */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                <div
                  className="skill-card-icon"
                  style={{
                    width: 54,
                    height: 54,
                    fontSize: 28,
                    background: ELEMENTS[selectedSkill.element].palette.secondary,
                  }}
                >
                  <SkillArtIcon skillId={selectedSkill.id} size={38} fallback={selectedSkill.icon} />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 17, fontWeight: 900, color: '#9c3b08' }}>
                    {selectedSkill.name}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
                    <span style={{ color: '#f59f00', fontSize: 13 }}>
                      {'★'.repeat(selProg.stars)}
                      {'☆'.repeat(5 - selProg.stars)}
                    </span>
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 900,
                        background: '#4a3525',
                        color: '#fff',
                        padding: '1px 7px',
                        borderRadius: 6,
                      }}
                    >
                      {ELEMENTS[selectedSkill.element].name}
                    </span>
                  </div>
                </div>
                <button
                  className="btn-pastel btn-soft"
                  style={{ padding: '4px 9px', fontSize: 12 }}
                  onClick={() => setSelectedSkill(null)}
                >
                  ✕
                </button>
              </div>

              <p style={{ margin: '0 0 10px', fontSize: 11.5, fontWeight: 700, color: '#5c4028' }}>
                {selectedSkill.description} (Tiến hóa: <b>{selectedSkill.evolutionName}</b>)
              </p>

              {/* Tab 1: Đột phá phẩm (Screenshot 3) */}
              {modalTab === 'breakthrough' ? (
                <>
                  <div style={{ fontSize: 14, fontWeight: 900, color: '#4d2e19', marginBottom: 6 }}>
                    Hiệu quả phẩm
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
                    {QUALITY_TIERS.map((t, idx) => {
                      const unlocked = selProg.tier >= t.tier;
                      const codexEntry = getSkillCodexEntry(selectedSkill.id);
                      const desc =
                        codexEntry?.tierEffects[idx] ??
                        `Mở khóa hiệu quả phẩm ${t.label}.`;
                      return (
                        <div
                          key={t.tier}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: '7px 8px',
                            borderRadius: 11,
                            background: unlocked ? '#fff7e6' : '#ddd0bc',
                            opacity: unlocked ? 1 : 0.65,
                            border: `1.5px solid ${unlocked ? t.color : '#b5a288'}`,
                          }}
                        >
                          <span
                            className="outlined-sm"
                            style={{
                              fontSize: 10.5,
                              background: t.color,
                              border: `1.5px solid ${t.border}`,
                              padding: '3px 7px',
                              borderRadius: 8,
                              minWidth: 74,
                              textAlign: 'center',
                              flexShrink: 0,
                            }}
                          >
                            {t.label}
                          </span>
                          <span style={{ fontSize: 11, fontWeight: 800, color: '#3e2514', flex: 1 }}>
                            {desc}
                          </span>
                          {!unlocked && <span style={{ fontSize: 13 }}>🔒</span>}
                        </div>
                      );
                    })}
                  </div>

                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: 11.5, fontWeight: 900, color: '#5c4028', marginBottom: 5 }}>
                      🧩 {selTotalShards} / {selProg.tier * 25} Mảnh Kỹ Năng
                    </div>
                    <button
                      className="btn-pastel btn-primary"
                      style={{ width: '72%', padding: '10px', fontSize: 15 }}
                      disabled={selProg.tier >= 5 || selTotalShards < selProg.tier * 25}
                      onClick={() => void handleBreakthrough(selectedSkill)}
                    >
                      {selProg.tier >= 5 ? '✨ ĐÃ TỐI ĐA ✨' : 'Đột phá'}
                    </button>
                  </div>
                </>
              ) : (
                /* Tab 2: Tăng Sao (Screenshot 4) */
                <>
                  <div style={{ fontSize: 14, fontWeight: 900, color: '#4d2e19', marginBottom: 6 }}>
                    Hiệu quả tăng sao
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
                    {[1, 2, 3, 4, 5].map((star) => {
                      const reached = selProg.stars >= star;
                      const codexEntry = getSkillCodexEntry(selectedSkill.id);
                      const label =
                        codexEntry?.starBonuses[star - 1] ??
                        `ST ${selectedSkill.name} tăng +${star * 6}%`;
                      return (
                        <div
                          key={star}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '7px 10px',
                            borderRadius: 11,
                            background: reached ? '#fff7e6' : '#ddd0bc',
                            opacity: reached ? 1 : 0.65,
                            border: '1.5px solid #bda88a',
                          }}
                        >
                          <div>
                            <div style={{ color: '#e65100', fontSize: 12 }}>{'★'.repeat(star)}</div>
                            <div style={{ fontSize: 11.5, fontWeight: 800, color: '#3e2514' }}>{label}</div>
                          </div>
                          {!reached && <span>🔒</span>}
                        </div>
                      );
                    })}
                  </div>

                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: 11.5, fontWeight: 900, color: '#5c4028', marginBottom: 5 }}>
                      🧩 {selTotalShards} / {(selProg.stars + 1) * 20} Mảnh Kỹ Năng
                    </div>
                    <button
                      className="btn-pastel btn-primary"
                      style={{ width: '72%', padding: '10px', fontSize: 15 }}
                      disabled={selProg.stars >= 5 || selTotalShards < (selProg.stars + 1) * 20}
                      onClick={() => void handleStarUp(selectedSkill)}
                    >
                      {selProg.stars >= 5 ? '✨ MAX 5★ ✨' : 'Tăng Sao'}
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Hanging Bottom-Left Tabs ("Đột phá phẩm" | "Tăng Sao") like Screenshots 3 & 4! */}
            <div style={{ display: 'flex', gap: 4, marginTop: -2, paddingLeft: 10 }}>
              <button
                onClick={() => setModalTab('breakthrough')}
                style={{
                  border: '2px solid #4a2b16',
                  borderTop: 'none',
                  borderRadius: '0 0 12px 12px',
                  padding: '6px 14px',
                  fontWeight: 900,
                  fontSize: 12,
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  background: modalTab === 'breakthrough' ? '#f8eedc' : '#856c52',
                  color: modalTab === 'breakthrough' ? '#3e2514' : '#e6d5bf',
                }}
              >
                Đột phá phẩm
              </button>
              <button
                onClick={() => setModalTab('star')}
                style={{
                  border: '2px solid #4a2b16',
                  borderTop: 'none',
                  borderRadius: '0 0 12px 12px',
                  padding: '6px 14px',
                  fontWeight: 900,
                  fontSize: 12,
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  background: modalTab === 'star' ? '#f8eedc' : '#856c52',
                  color: modalTab === 'star' ? '#3e2514' : '#e6d5bf',
                }}
              >
                Tăng Sao
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
