import React from 'react';
import { ELEMENTS, ENEMIES } from '../data';
import { saveManager, type SaveDataV2 } from '../save/saveManager';

interface BestiaryModalProps {
  save: SaveDataV2;
  onClose: () => void;
}

export function getBestiaryGemReward(isBoss: boolean): number {
  return isBoss ? 50 : 20;
}

export const BestiaryModal: React.FC<BestiaryModalProps> = ({ save, onClose }) => {
  const seenSet = new Set(save.bestiarySeen);
  const claimedSet = new Set(save.bestiaryClaimed);

  const unclaimedEnemies = ENEMIES.filter((e) => seenSet.has(e.id) && !claimedSet.has(e.id));
  const totalUnclaimedGems = unclaimedEnemies.reduce(
    (sum, e) => sum + getBestiaryGemReward(e.isBoss),
    0,
  );

  const handleClaimOne = async (enemyId: string, gems: number) => {
    if (!seenSet.has(enemyId) || claimedSet.has(enemyId)) return;
    await saveManager.update((draft) => {
      if (!draft.bestiaryClaimed.includes(enemyId)) {
        draft.bestiaryClaimed.push(enemyId);
        draft.currencies.gems += gems;
      }
    });
  };

  const handleClaimAll = async () => {
    if (unclaimedEnemies.length === 0) return;
    await saveManager.update((draft) => {
      for (const e of unclaimedEnemies) {
        if (!draft.bestiaryClaimed.includes(e.id)) {
          draft.bestiaryClaimed.push(e.id);
          draft.currencies.gems += getBestiaryGemReward(e.isBoss);
        }
      }
    });
  };

  return (
    <div className="modal-backdrop" style={{ zIndex: 58 }} onClick={onClose}>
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
              📖 Bộ Sưu Tập Quái Vật
            </h3>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#8a623c', marginTop: 2 }}>
              Đã chạm trán: {seenSet.size} / {ENEMIES.length} loài • Gặp lần đầu nhận Kim Cương!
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

        {unclaimedEnemies.length > 0 && (
          <button
            className="btn-pastel btn-gold"
            style={{ width: '100%', padding: '9px 12px', fontSize: 13, marginBottom: 10 }}
            onClick={() => void handleClaimAll()}
          >
            🎁 Nhận Tất Cả Thưởng Khám Phá (+{totalUnclaimedGems} 💎)
          </button>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {ENEMIES.map((en) => {
            const seen = seenSet.has(en.id);
            const claimed = claimedSet.has(en.id);
            const rewardGems = getBestiaryGemReward(en.isBoss);
            const elem = ELEMENTS[en.element];

            return (
              <div
                key={en.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  background: !seen
                    ? '#efe9e1'
                    : en.isBoss
                      ? 'linear-gradient(135deg, #fff3e0 0%, #ffe0d6 100%)'
                      : '#fffaf2',
                  border: `2px solid ${!seen ? '#cfc2b2' : en.isBoss ? '#e67e22' : '#dfc5a0'}`,
                  borderRadius: 15,
                  padding: '9px 11px',
                  opacity: seen ? 1 : 0.72,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                  <div
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 12,
                      border: '2px solid #3b2314',
                      background: seen ? elem.palette.primary : '#9e958e',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 20,
                      flexShrink: 0,
                    }}
                  >
                    {seen ? (
                      en.spritePath ? (
                        <img
                          src={en.spritePath}
                          alt={en.name}
                          style={{ width: '90%', height: '90%', objectFit: 'contain' }}
                        />
                      ) : en.isBoss ? (
                        '👑'
                      ) : (
                        elem.icon
                      )
                    ) : (
                      '❓'
                    )}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 900, color: '#3b2314' }}>
                      {seen ? en.name : '??? (Chưa chạm trán)'}
                    </div>
                    <div style={{ fontSize: 11, fontWeight: 700, color: '#755840' }}>
                      {seen ? (
                        <>
                          {elem.icon} {elem.name} • ❤️ {en.stats.maxHp} • ⚔️ {en.stats.attack} • +{en.stats.expDrop} EXP
                        </>
                      ) : (
                        <>Vào phiêu lưu hoặc Dungeon để mở khóa ghi chép</>
                      )}
                    </div>
                  </div>
                </div>

                {seen ? (
                  claimed ? (
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 900,
                        color: '#218358',
                        background: '#ddf7e9',
                        border: '1.5px solid #82d9ac',
                        borderRadius: 999,
                        padding: '4px 8px',
                        whiteSpace: 'nowrap',
                        flexShrink: 0,
                      }}
                    >
                      ✅ Đã nhận
                    </span>
                  ) : (
                    <button
                      className="btn-pastel btn-gold"
                      style={{ padding: '6px 10px', fontSize: 11.5, whiteSpace: 'nowrap', flexShrink: 0 }}
                      onClick={() => void handleClaimOne(en.id, rewardGems)}
                    >
                      🎁 +{rewardGems}💎
                    </button>
                  )
                ) : (
                  <span style={{ fontSize: 11, fontWeight: 900, color: '#8f7d6e', flexShrink: 0 }}>
                    🔒 +{rewardGems}💎
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
