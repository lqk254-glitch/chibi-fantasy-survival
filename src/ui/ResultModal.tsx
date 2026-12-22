import React from 'react';
import { ELEMENTS, getSkillById } from '../data';
import { RARITY_INFO } from '../equipment/equipmentManager';
import type { RunSummary } from '../core/types';

interface ResultModalProps {
  summary: RunSummary;
  onReplay: () => void;
  onHome: () => void;
}

export const ResultModal: React.FC<ResultModalProps> = ({ summary, onReplay, onHome }) => {
  const totalMetaGold = summary.metaGoldConverted + summary.clearBonusGold;

  return (
    <div className="modal-backdrop">
      <div className="modal-panel" style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 42, marginBottom: 4 }}>{summary.victory ? '👑' : '💫'}</div>
        <h2
          style={{
            margin: 0,
            fontSize: 24,
            fontWeight: 900,
            color: summary.victory ? '#c97a16' : '#c94b76',
          }}
        >
          {summary.victory ? 'CHIẾN THẮNG!' : 'THẤT BẠI'}
        </h2>
        <p style={{ margin: '4px 0 12px', fontSize: 13, fontWeight: 700, color: '#7e6889' }}>
          {summary.victory
            ? `Đã hoàn thành toàn bộ ${summary.totalRounds} Round tại ${summary.stageName}!`
            : `Dừng bước ở Round ${Math.min(summary.totalRounds, summary.roundsCleared + 1)}/${summary.totalRounds} — ${summary.stageName}`}
        </p>

        <div className="stat-chips" style={{ marginBottom: 12 }}>
          <div className="stat-chip">
            Round vượt
            <strong>
              {summary.roundsCleared}/{summary.totalRounds}
            </strong>
          </div>
          <div className="stat-chip">
            Quái hạ gục
            <strong>{summary.kills}</strong>
          </div>
          <div className="stat-chip">
            Đạt cấp
            <strong>Lv.{summary.levelReached}</strong>
          </div>
        </div>

        <div
          style={{
            background: '#fff5df',
            border: '2px solid #f5d896',
            borderRadius: 18,
            padding: '10px 12px',
            marginBottom: 12,
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 900, color: '#9c6c18', marginBottom: 4 }}>
            PHẦN THƯỞNG NGOÀI TRẬN (ĐÃ LƯU OFFLINE)
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              flexWrap: 'wrap',
              gap: 12,
              fontWeight: 900,
              fontSize: 14,
            }}
          >
            <span>🪙 +{totalMetaGold} Vàng Meta</span>
            {summary.victory && <span>💎 +{summary.clearBonusGems} Kim Cương</span>}
            {summary.victory && <span>🪨 +{summary.rewardForgeStones ?? 5} Đá Rèn</span>}
            {summary.victory && (summary.rewardSkillShards ?? 0) > 0 && (
              <span>🧩 +{summary.rewardSkillShards} Mảnh KN</span>
            )}
            {summary.victory && summary.rewardElementalCore && (
              <span>
                {ELEMENTS[summary.rewardElementalCore.element].icon} +{summary.rewardElementalCore.amount}{' '}
                Lõi {ELEMENTS[summary.rewardElementalCore.element].name}
              </span>
            )}
          </div>
          <div style={{ fontSize: 11, color: '#a87d32', marginTop: 3, fontWeight: 700 }}>
            Quy đổi từ 💰{summary.totalBattleGold} Vàng Trận (+{summary.metaGoldConverted} Vàng)
            {summary.victory ? ` + Thưởng qua ải (+${summary.clearBonusGold})` : ''}
          </div>
        </div>

        {summary.rewardEquipment && (
          <div
            style={{
              background: RARITY_INFO[summary.rewardEquipment.rarity].bg,
              border: `2px solid ${RARITY_INFO[summary.rewardEquipment.rarity].border}`,
              borderRadius: 14,
              padding: '8px 10px',
              marginBottom: 12,
              fontSize: 12,
              fontWeight: 800,
              color: RARITY_INFO[summary.rewardEquipment.rarity].color,
            }}
          >
            🎁 Nhận trang bị mới: {summary.rewardEquipment.icon} {summary.rewardEquipment.name} (
            {RARITY_INFO[summary.rewardEquipment.rarity].label})
          </div>
        )}

        {summary.skillsPicked.length > 0 && (
          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#7e6889', marginBottom: 6 }}>
              KỸ NĂNG TRONG TRẬN
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 6 }}>
              {summary.skillsPicked.map((s) => {
                const cfg = getSkillById(s.id);
                return (
                  <div key={s.id} className="skill-slot-chip" title={cfg.name}>
                    {cfg.icon}
                    <span className="skill-slot-lvl">{s.level}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <button className="btn-pastel btn-soft" style={{ padding: '12px 10px' }} onClick={onHome}>
            🏠 Về Sảnh
          </button>
          <button className="btn-pastel btn-primary" style={{ padding: '12px 10px' }} onClick={onReplay}>
            ⚔️ Chơi Lại
          </button>
        </div>
      </div>
    </div>
  );
};
