import React, { useEffect, useState } from 'react';
import { BUILDINGS, getBuildingById } from '../data';
import type {
  BuildingSlotSnapshot,
  BuildingTypeId,
  RoundIncomeBreakdown,
} from '../core/types';

interface BuildingPanelModalProps {
  isPrepPhase: boolean;
  currentRound: number;
  totalRounds: number;
  battleGold: number;
  buildingDiscount?: number;
  projectedNextIncome: number;
  buildings: BuildingSlotSnapshot[];
  lastRoundIncome: RoundIncomeBreakdown | null;
  initialSelectedSlot?: number | null;
  onBuild: (slotIndex: number, buildingId: BuildingTypeId) => void;
  onUpgrade: (slotIndex: number) => void;
  onStartNextRound: () => void;
  onClose: () => void;
}

const BUILDING_ART_THUMB: Record<BuildingTypeId, string> = {
  main_hall: '/assets/art/castle_base.png',
  gold_mine: '/assets/art/gold_mine.png',
  magic_tower: '/assets/art/magic_tower.png',
  chibi_barracks: '/assets/art/chibi_barracks.png',
};

export const BuildingPanelModal: React.FC<BuildingPanelModalProps> = ({
  isPrepPhase,
  currentRound,
  totalRounds,
  battleGold,
  buildingDiscount = 0,
  projectedNextIncome,
  buildings,
  lastRoundIncome,
  initialSelectedSlot,
  onBuild,
  onUpgrade,
  onStartNextRound,
  onClose,
}) => {
  const [selectedSlot, setSelectedSlot] = useState<number>(() => {
    if (typeof initialSelectedSlot === 'number') return initialSelectedSlot;
    const firstEmpty = buildings.find((b) => b.slotIndex > 0 && b.buildingId === null);
    return firstEmpty ? firstEmpty.slotIndex : 0;
  });

  useEffect(() => {
    if (typeof initialSelectedSlot === 'number') {
      setSelectedSlot(initialSelectedSlot);
    }
  }, [initialSelectedSlot]);

  const activeSlot = buildings.find((b) => b.slotIndex === selectedSlot) ?? buildings[0];
  const placeableBuildings = BUILDINGS.filter((b) => b.placeable);
  const nextRoundNumber = currentRound + 1;
  const isNextBoss = nextRoundNumber >= totalRounds;

  const getDiscountedCost = (raw: number) =>
    Math.max(1, Math.round(raw * (1 - buildingDiscount)));

  const renderSlotDetails = () => {
    if (!activeSlot) return null;

    if (!activeSlot.buildingId) {
      return (
        <div>
          <div style={{ fontSize: 12, fontWeight: 900, color: '#6b5577', marginBottom: 6 }}>
            Ô ĐẤT #{activeSlot.slotIndex} (TRỐNG) — CHỌN CÔNG TRÌNH ĐỂ XÂY
            {buildingDiscount > 0 ? ` (Giảm ${Math.round(buildingDiscount * 100)}%!)` : ''}:
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {placeableBuildings.map((cfg) => {
              const cost = getDiscountedCost(cfg.levels[0].cost);
              const canAfford = battleGold >= cost;
              return (
                <button
                  key={cfg.id}
                  className="skill-card-btn"
                  style={{
                    padding: '9px 11px',
                    opacity: canAfford ? 1 : 0.58,
                  }}
                  disabled={!canAfford}
                  onClick={() => onBuild(activeSlot.slotIndex, cfg.id)}
                >
                  <div
                    className="skill-card-icon"
                    style={{
                      width: 48,
                      height: 48,
                      padding: 3,
                      background: cfg.accentColor,
                    }}
                  >
                    <img
                      src={BUILDING_ART_THUMB[cfg.id]}
                      alt={cfg.name}
                      style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: 14, color: '#3f2848' }}>{cfg.name}</strong>
                      <span
                        style={{
                          fontSize: 12,
                          fontWeight: 900,
                          color: canAfford ? '#9a5b0c' : '#b83c6b',
                          background: '#fff3cc',
                          padding: '2px 8px',
                          borderRadius: 999,
                        }}
                      >
                        💰 {cost}
                      </span>
                    </div>
                    <div style={{ fontSize: 11, color: '#6b5577', fontWeight: 700, marginTop: 2 }}>
                      {cfg.description}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    const cfg = getBuildingById(activeSlot.buildingId);
    const curLvl = cfg.levels[activeSlot.level - 1];
    const isMax = activeSlot.level >= cfg.maxLevel;
    const nextLvl = !isMax ? cfg.levels[activeSlot.level] : null;
    const upgradeCost = nextLvl ? getDiscountedCost(nextLvl.cost) : 0;
    const canUpgrade = !!nextLvl && battleGold >= upgradeCost;

    return (
      <div
        style={{
          background: '#fff6ee',
          border: '2px solid #ecd6b8',
          borderRadius: 18,
          padding: '10px 12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <img
              src={BUILDING_ART_THUMB[cfg.id]}
              alt={cfg.name}
              style={{ width: 42, height: 42, objectFit: 'contain' }}
            />
            <div>
              <strong style={{ fontSize: 15, color: '#3f2848' }}>
                {cfg.name} (Lv.{activeSlot.level}/{cfg.maxLevel})
              </strong>
              <div style={{ fontSize: 11, fontWeight: 800, color: '#7e6889' }}>
                HP {activeSlot.hp}/{activeSlot.maxHp}
              </div>
            </div>
          </div>
        </div>

        <div style={{ fontSize: 11.5, color: '#5c4666', fontWeight: 700, marginBottom: 8 }}>
          {cfg.id === 'main_hall' && (
            <>
              Thu nhập cuối round: <b>+{curLvl.incomePerRound}</b> • Buff Hero:{' '}
              <b>+{Math.round((curLvl.heroAtkBonus ?? 0) * 100)}% Công</b>,{' '}
              <b>+{Math.round((curLvl.heroHpBonus ?? 0) * 100)}% HP</b>
            </>
          )}
          {cfg.id === 'gold_mine' && (
            <>
              Đào thêm cuối mỗi round: <b>+{curLvl.incomePerRound} Vàng Trận</b>
            </>
          )}
          {cfg.id === 'magic_tower' && (
            <>
              Sát thương: <b>{curLvl.damage}</b> • Tầm bắn: <b>{curLvl.attackRange}m</b> • Chu kỳ:{' '}
              <b>{curLvl.attackCooldown}s</b>
            </>
          )}
          {cfg.id === 'chibi_barracks' && (
            <>
              Triệu hồi: <b>{curLvl.unitCount} Lính Chibi</b> • Sát thương lính: <b>{curLvl.unitAttack}</b>
            </>
          )}
        </div>

        {isMax ? (
          <div style={{ textAlign: 'center', fontSize: 12, fontWeight: 900, color: '#3da879' }}>
            ✨ ĐÃ ĐẠT CẤP TỐI ĐA ✨
          </div>
        ) : (
          <button
            className={`btn-pastel ${canUpgrade ? 'btn-gold' : 'btn-soft'}`}
            style={{ width: '100%', padding: '10px', fontSize: 13 }}
            disabled={!canUpgrade}
            onClick={() => onUpgrade(activeSlot.slotIndex)}
          >
            ⬆️ Nâng lên Lv.{activeSlot.level + 1} (💰 {upgradeCost} đồng)
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="modal-backdrop" style={{ zIndex: 45 }}>
      <div className="modal-panel" style={{ padding: '14px 14px' }}>
        {/* Header / Round Complete Banner */}
        {isPrepPhase && lastRoundIncome ? (
          <div
            style={{
              background: 'linear-gradient(135deg, #d8fbe4 0%, #fff4cc 100%)',
              border: '2px solid #95e1b8',
              borderRadius: 18,
              padding: '9px 12px',
              marginBottom: 10,
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: 15, fontWeight: 900, color: '#1f6443' }}>
              🎉 ROUND {lastRoundIncome.roundCleared} HOÀN THÀNH!
            </div>
            <div style={{ fontSize: 11.5, fontWeight: 800, color: '#4d6654', marginTop: 2 }}>
              Nhận <b>+{lastRoundIncome.totalIncome} Vàng Trận</b> (Cơ bản {lastRoundIncome.baseIncome} + Nhà Chính {lastRoundIncome.mainHallBonus} + Mỏ Vàng {lastRoundIncome.goldMineBonus} + Thưởng {lastRoundIncome.roundBonus})
            </div>
          </div>
        ) : (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 8,
            }}
          >
            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 900 }}>🏗️ Xây & Nâng Công Trình</h3>
            <button
              className="btn-pastel btn-soft"
              style={{ padding: '5px 11px', fontSize: 12 }}
              onClick={onClose}
            >
              Đóng
            </button>
          </div>
        )}

        {/* Battle Economy Strip */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 8,
            marginBottom: 10,
          }}
        >
          <div className="stat-chip" style={{ background: '#fff4d4', borderColor: '#f3d078' }}>
            Vàng Trận hiện có
            <strong style={{ color: '#9a5b0c' }}>💰 {battleGold}</strong>
          </div>
          <div className="stat-chip" style={{ background: '#e8fbf1', borderColor: '#98e2bc' }}>
            Thu nhập dự kiến Round sau
            <strong style={{ color: '#1f6e49' }}>+{projectedNextIncome} 💰</strong>
          </div>
        </div>

        {/* Slot Selector Grid: Nhà Chính + 6 Outer Pads */}
        <div style={{ fontSize: 11, fontWeight: 900, color: '#7e6889', marginBottom: 6 }}>
          CHỌN Ô ĐẤT QUANH NHÀ CHÍNH (CHẠM ĐỂ XÂY / NÂNG):
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: 6,
            marginBottom: 10,
          }}
        >
          {buildings.map((slot) => {
            const cfg = slot.buildingId ? getBuildingById(slot.buildingId) : null;
            const isSel = slot.slotIndex === selectedSlot;
            return (
              <button
                key={slot.slotIndex}
                onClick={() => setSelectedSlot(slot.slotIndex)}
                style={{
                  border: isSel ? '2.5px solid #ec4899' : '2px solid #e7d4bc',
                  background: isSel ? '#ffe6f2' : cfg ? '#fffaf4' : '#f7f2fb',
                  borderRadius: 14,
                  padding: '6px 4px',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 2,
                  fontFamily: 'inherit',
                }}
              >
                {cfg ? (
                  <img
                    src={BUILDING_ART_THUMB[cfg.id]}
                    alt={cfg.name}
                    style={{ width: 28, height: 28, objectFit: 'contain' }}
                  />
                ) : (
                  <span style={{ fontSize: 20 }}>➕</span>
                )}
                <span style={{ fontSize: 10, fontWeight: 900, color: '#45314d', whiteSpace: 'nowrap' }}>
                  {slot.slotIndex === 0
                    ? `Chính L${slot.level}`
                    : cfg
                      ? `Ô ${slot.slotIndex} L${slot.level}`
                      : `Ô #${slot.slotIndex}`}
                </span>
              </button>
            );
          })}
        </div>

        {/* Selected Slot Build / Upgrade Actions */}
        <div style={{ marginBottom: 12 }}>{renderSlotDetails()}</div>

        {/* Primary CTA */}
        {isPrepPhase ? (
          <button
            className="btn-pastel btn-primary"
            style={{ width: '100%', padding: '13px', fontSize: 15 }}
            onClick={onStartNextRound}
          >
            {isNextBoss
              ? `👑 BẮT ĐẦU ROUND ${nextRoundNumber} (BOSS!)`
              : `⚔️ BẮT ĐẦU ROUND ${nextRoundNumber} / ${totalRounds}`}
          </button>
        ) : (
          <button
            className="btn-pastel btn-mint"
            style={{ width: '100%', padding: '11px', fontSize: 14 }}
            onClick={onClose}
          >
            ▶️ Quay Lại Trận Đấu
          </button>
        )}
      </div>
    </div>
  );
};
