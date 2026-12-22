import React from 'react';
import { META_UPGRADES } from '../data';
import { getMetaUpgradeCost } from '../meta/playerStats';
import { saveManager, type SaveDataV2 } from '../save/saveManager';

interface MetaTreeTabProps {
  save: SaveDataV2;
}

export const MetaTreeTab: React.FC<MetaTreeTabProps> = ({ save }) => {
  const handleUpgrade = async (id: string, cost: number, maxLevel: number) => {
    const cur = save.metaUpgrades[id] ?? 0;
    if (cur >= maxLevel || save.currencies.gold < cost) return;
    await saveManager.update((draft) => {
      draft.currencies.gold -= cost;
      draft.metaUpgrades[id] = (draft.metaUpgrades[id] ?? 0) + 1;
    });
  };

  return (
    <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8, paddingBottom: 4 }}>
      <div className="stage-card" style={{ padding: '10px 12px', textAlign: 'center' }}>
        <div style={{ fontSize: 15, fontWeight: 900, color: '#3f2848' }}>
          🌳 Cây Nâng Cấp Vĩnh Viễn
        </div>
        <div style={{ fontSize: 11.5, fontWeight: 700, color: '#7e6889', marginTop: 2 }}>
          Dùng Vàng ngoài trận (🪙 {save.currencies.gold.toLocaleString()}) cộng chỉ số vĩnh viễn cho mọi trận đấu!
        </div>
      </div>

      {META_UPGRADES.map((cfg) => {
        const lvl = save.metaUpgrades[cfg.id] ?? 0;
        const isMax = lvl >= cfg.maxLevel;
        const cost = getMetaUpgradeCost(cfg, lvl);
        const canAfford = !isMax && save.currencies.gold >= cost;
        const totalBonus = cfg.valuePerLevel * lvl;
        const bonusText = cfg.isPercent
          ? `+${(totalBonus * 100).toFixed(1)}%`
          : `+${Math.round(totalBonus)}`;
        const stepText = cfg.isPercent
          ? `+${(cfg.valuePerLevel * 100).toFixed(1)}%`
          : `+${cfg.valuePerLevel}`;

        return (
          <div
            key={cfg.id}
            className="stage-card"
            style={{
              padding: '10px 12px',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <div
              className="skill-card-icon"
              style={{
                width: 46,
                height: 46,
                fontSize: 22,
                background: 'linear-gradient(150deg, #fff5d6, #ffd6e7)',
              }}
            >
              {cfg.icon}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: 13.5, color: '#3f2848' }}>{cfg.name}</strong>
                <span style={{ fontSize: 11, fontWeight: 900, color: '#7c4dff' }}>
                  Lv.{lvl}/{cfg.maxLevel}
                </span>
              </div>
              <div style={{ fontSize: 11, color: '#6b5577', fontWeight: 700 }}>
                Hiện tại: <b style={{ color: '#218358' }}>{bonusText}</b> (Mỗi cấp {stepText})
              </div>
              <div
                style={{
                  marginTop: 5,
                  height: 6,
                  background: '#f1e5d6',
                  borderRadius: 999,
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    width: `${(lvl / cfg.maxLevel) * 100}%`,
                    height: '100%',
                    background: 'linear-gradient(90deg, #7ae5b2, #7ce8ff)',
                  }}
                />
              </div>
            </div>
            <button
              className={`btn-pastel ${canAfford ? 'btn-gold' : 'btn-soft'}`}
              style={{ padding: '8px 10px', fontSize: 11.5, flexShrink: 0 }}
              disabled={!canAfford}
              onClick={() => void handleUpgrade(cfg.id, cost, cfg.maxLevel)}
            >
              {isMax ? 'MAX' : `🪙 ${cost}`}
            </button>
          </div>
        );
      })}
    </div>
  );
};
