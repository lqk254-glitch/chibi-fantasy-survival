import React from 'react';
import { DUNGEONS, ELEMENTS, getEnemyById } from '../data';
import type { SaveDataV2 } from '../save/saveManager';

interface DungeonModalProps {
  save: SaveDataV2;
  onLaunchDungeon: (dungeonId: string) => void;
  onClose: () => void;
}

export const DungeonModal: React.FC<DungeonModalProps> = ({
  save,
  onLaunchDungeon,
  onClose,
}) => {
  const cores = save.currencies.elementalCores;

  return (
    <div className="modal-backdrop" style={{ zIndex: 55 }} onClick={onClose}>
      <div className="modal-panel" style={{ padding: '14px 14px' }} onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 8,
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 900, color: '#3b2314' }}>
              ⚔️ Khiêu Chiến • Dungeon Nguyên Tố
            </h3>
            <div style={{ fontSize: 10.5, fontWeight: 800, color: '#8a623c', marginTop: 2 }}>
              Khắc chế +25% ST: 🔥 &gt; 🍃 &gt; ⚡ &gt; ❄️ &gt; 🔥 • ✨ ↔ 🌙
            </div>
          </div>
          <button
            className="btn-pastel btn-soft"
            style={{ padding: '5px 11px', fontSize: 12 }}
            onClick={onClose}
          >
            Đóng
          </button>
        </div>

        {/* Player's Elemental Cores Inventory Strip */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr 1fr',
            gap: 6,
            marginBottom: 10,
          }}
        >
          <div className="stat-chip" style={{ background: '#fff0eb', borderColor: '#f5b09a' }}>
            🔥 Lõi Hỏa
            <strong style={{ color: '#c0392b' }}>{cores.fire}</strong>
          </div>
          <div className="stat-chip" style={{ background: '#eaf7ff', borderColor: '#98d6f5' }}>
            ❄️ Lõi Băng
            <strong style={{ color: '#1b6ca8' }}>{cores.ice}</strong>
          </div>
          <div className="stat-chip" style={{ background: '#fffbe6', borderColor: '#f3d46a' }}>
            ⚡ Lõi Lôi
            <strong style={{ color: '#a87408' }}>{cores.lightning}</strong>
          </div>
        </div>

        {/* 3 Elemental Dungeons List */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
          {DUNGEONS.map((d) => {
            const unlocked = save.clearedStages.includes(d.unlockCondition.stageId);
            const elem = ELEMENTS[d.element];
            const counter = ELEMENTS[d.recommendedCounter];
            const boss = getEnemyById(d.bossId);
            const coreElem = ELEMENTS[d.rewards.elementalCore.element];

            return (
              <div
                key={d.id}
                style={{
                  background: unlocked
                    ? `linear-gradient(135deg, #fffdf7 0%, ${elem.palette.secondary}44 100%)`
                    : '#f1ebe4',
                  border: `2.5px solid ${unlocked ? elem.palette.primary : '#c7baa8'}`,
                  borderRadius: 16,
                  padding: '10px 11px',
                  opacity: unlocked ? 1 : 0.8,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    marginBottom: 6,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    <div
                      style={{
                        width: 42,
                        height: 42,
                        borderRadius: 12,
                        border: '2px solid #3b2314',
                        background: elem.palette.primary,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 22,
                        flexShrink: 0,
                      }}
                    >
                      {d.icon}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 14.5, fontWeight: 900, color: '#3b2314' }}>
                        {d.name}{' '}
                        <span style={{ fontSize: 11, color: '#7a5a3a' }}>({d.roundCount} Round)</span>
                      </div>
                      <div style={{ fontSize: 11, fontWeight: 800, color: '#6b5039' }}>
                        👑 Boss: {boss.name} • Đề xuất:{' '}
                        <span style={{ color: '#b45309' }}>
                          {counter.icon} {counter.name} (+25% ST)
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Rewards Row */}
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 6,
                    fontSize: 11,
                    fontWeight: 900,
                    color: '#4e3422',
                    marginBottom: 8,
                  }}
                >
                  <span
                    style={{
                      background: '#fff3cc',
                      border: '1.5px solid #e6c166',
                      borderRadius: 999,
                      padding: '2px 7px',
                    }}
                  >
                    🪙 +{d.rewards.metaGold}
                  </span>
                  <span
                    style={{
                      background: '#f2ecff',
                      border: '1.5px solid #c9b2f0',
                      borderRadius: 999,
                      padding: '2px 7px',
                    }}
                  >
                    🧩 +{d.rewards.skillShards} Mảnh KN
                  </span>
                  <span
                    style={{
                      background: '#edf5fa',
                      border: '1.5px solid #a8cde0',
                      borderRadius: 999,
                      padding: '2px 7px',
                    }}
                  >
                    🪨 +{d.rewards.forgeStones} Đá Rèn
                  </span>
                  <span
                    style={{
                      background: '#fff6e0',
                      border: `1.5px solid ${coreElem.palette.primary}`,
                      borderRadius: 999,
                      padding: '2px 7px',
                    }}
                  >
                    {coreElem.icon} +{d.rewards.elementalCore.amount} Lõi
                  </span>
                </div>

                {unlocked ? (
                  <button
                    className="btn-pastel btn-primary"
                    style={{ width: '100%', padding: '9px 12px', fontSize: 13.5, whiteSpace: 'nowrap' }}
                    onClick={() => onLaunchDungeon(d.id)}
                  >
                    ⚔️ Khiêu Chiến Ngay
                  </button>
                ) : (
                  <div
                    style={{
                      textAlign: 'center',
                      fontSize: 11.5,
                      fontWeight: 900,
                      color: '#7c6252',
                      background: 'rgba(60, 38, 22, 0.08)',
                      borderRadius: 10,
                      padding: '7px 8px',
                    }}
                  >
                    🔒 Mở khóa khi: {d.unlockCondition.label}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
