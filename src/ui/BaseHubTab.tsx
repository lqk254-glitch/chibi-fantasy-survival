import React, { useMemo, useState } from 'react';
import { BASE_HUB_BUILDINGS, BUILDINGS, ELEMENTS, PETS } from '../data';
import { RARITY_INFO } from '../equipment/equipmentManager';
import {
  computeBaseHubCombatPerks,
  computePatrolPendingRewards,
  getBaseHubUpgradeCost,
} from '../meta/baseHubLogic';
import { saveManager, type SaveDataV2 } from '../save/saveManager';
import { MetaTreeTab } from './MetaTreeTab';
import type { BuildingTypeId, PetConfig } from '../core/types';

interface BaseHubTabProps {
  save: SaveDataV2;
}

type HubSubTab = 'base' | 'pets' | 'meta';

export const BaseHubTab: React.FC<BaseHubTabProps> = ({ save }) => {
  const [subTab, setSubTab] = useState<HubSubTab>('base');
  const [toast, setToast] = useState<string | null>(null);

  const patrol = useMemo(() => computePatrolPendingRewards(save), [save]);
  const perks = useMemo(() => computeBaseHubCombatPerks(save), [save]);
  const workshopLvl = save.baseHub.levels.mine_workshop ?? 0;
  const placeableBuildings = BUILDINGS.filter((b) => b.placeable);

  const flashToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2200);
  };

  const handleClaimPatrol = async () => {
    const now = Date.now();
    const reward = computePatrolPendingRewards(save, now);
    if (reward.gold <= 0 && reward.forgeStones <= 0) {
      flashToast('Kho Tuần Tra đang tích trữ, quay lại sau ít phút nhé!');
      return;
    }
    await saveManager.update((draft) => {
      draft.currencies.gold += reward.gold;
      draft.currencies.forgeStones += reward.forgeStones;
      draft.baseHub.lastClaimAt = now;
    });
    flashToast(`Đã thu hoạch +${reward.gold} Vàng & +${reward.forgeStones} Đá Rèn!`);
  };

  const handleUpgradeBuilding = async (id: (typeof BASE_HUB_BUILDINGS)[number]['id']) => {
    const cfg = BASE_HUB_BUILDINGS.find((b) => b.id === id);
    if (!cfg) return;
    const cur = save.baseHub.levels[id] ?? 0;
    if (cur >= cfg.maxLevel) return;
    const cost = getBaseHubUpgradeCost(cfg, cur);
    const haveCores = save.currencies.elementalCores[cost.coreElement];
    if (save.currencies.gold < cost.gold || haveCores < cost.coreAmount) return;

    await saveManager.update((draft) => {
      draft.currencies.gold -= cost.gold;
      draft.currencies.elementalCores[cost.coreElement] -= cost.coreAmount;
      draft.baseHub.levels[id] = cur + 1;
      if (id === 'mine_workshop' && cur === 0 && !draft.baseHub.startingSlot1Building) {
        draft.baseHub.startingSlot1Building = 'gold_mine';
      }
    });
    flashToast(`Đã nâng ${cfg.name} lên Lv.${cur + 1}!`);
  };

  const handleSelectStartingBuilding = async (bld: BuildingTypeId | null) => {
    if (workshopLvl < 1) return;
    await saveManager.update((draft) => {
      draft.baseHub.startingSlot1Building = bld;
    });
    flashToast(
      bld
        ? `Đã cấu hình mang sẵn ${BUILDINGS.find((b) => b.id === bld)?.name} vào Ô #1!`
        : 'Đã tắt công trình mang sẵn Ô #1.',
    );
  };

  const handleUnlockOrEquipPet = async (pet: PetConfig) => {
    const unlocked = save.pets.unlockedIds.includes(pet.id);
    if (unlocked) {
      await saveManager.update((draft) => {
        draft.pets.activePetId = pet.id;
      });
      flashToast(`Đã chọn ${pet.name} làm Pet đồng hành!`);
      return;
    }

    const coreNeed = pet.unlockCost.core;
    const haveCore = coreNeed ? save.currencies.elementalCores[coreNeed.element] : 999;
    if (save.currencies.gold < pet.unlockCost.gold || (coreNeed && haveCore < coreNeed.amount)) {
      flashToast('Chưa đủ Vàng hoặc Lõi Nguyên Tố để triệu hồi Pet này!');
      return;
    }

    await saveManager.update((draft) => {
      draft.currencies.gold -= pet.unlockCost.gold;
      if (coreNeed) {
        draft.currencies.elementalCores[coreNeed.element] -= coreNeed.amount;
      }
      if (!draft.pets.unlockedIds.includes(pet.id)) {
        draft.pets.unlockedIds.push(pet.id);
      }
      draft.pets.activePetId = pet.id;
    });
    flashToast(`🎉 Triệu hồi thành công ${pet.name}!`);
  };

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
      {/* 3-Subtab Pill Bar: Căn Cứ | Pet Chibi | Cây Meta */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr 1fr',
          gap: 6,
          background: 'rgba(56, 33, 18, 0.35)',
          padding: 4,
          borderRadius: 14,
          border: '2px solid #754a24',
          flexShrink: 0,
        }}
      >
        {(
          [
            { id: 'base', label: '🏰 Căn Cứ' },
            { id: 'pets', label: '🐾 Pet 3D' },
            { id: 'meta', label: '🌳 Cây Meta' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            className={`btn-pastel ${subTab === t.id ? 'btn-gold' : 'btn-soft'}`}
            style={{ padding: '6px 4px', fontSize: 11.5, borderRadius: 10 }}
            onClick={() => setSubTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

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
            flexShrink: 0,
          }}
        >
          {toast}
        </div>
      )}

      {subTab === 'meta' && <MetaTreeTab save={save} />}

      {subTab === 'base' && (
        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8, paddingBottom: 6 }}>
          {/* Offline Patrol Collector Card */}
          <div
            className="stage-card"
            style={{
              padding: '10px 12px',
              background: 'linear-gradient(135deg, #fff9e6 0%, #ffecc2 100%)',
              borderColor: '#e6b85c',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 900, color: '#5c340a' }}>
                  🚚 Kho Tuần Tra Offline ({patrol.goldPerHour} 🪙/giờ)
                </div>
                <div style={{ fontSize: 11, fontWeight: 800, color: '#8a5c22', marginTop: 2 }}>
                  Tích trữ {patrol.minutes} phút: <b>🪙 +{patrol.gold}</b> • <b>🪨 +{patrol.forgeStones}</b>
                </div>
              </div>
              <button
                className={`btn-pastel ${patrol.gold > 0 ? 'btn-primary' : 'btn-soft'}`}
                style={{ padding: '7px 11px', fontSize: 12, whiteSpace: 'nowrap', flexShrink: 0 }}
                onClick={() => void handleClaimPatrol()}
              >
                🎁 Thu Hoạch
              </button>
            </div>
          </div>

          {/* Elemental Cores Bar */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
            <div className="stat-chip" style={{ background: '#fff0eb', borderColor: '#f5b09a' }}>
              🔥 Lõi Hỏa
              <strong style={{ color: '#c0392b' }}>{save.currencies.elementalCores.fire}</strong>
            </div>
            <div className="stat-chip" style={{ background: '#eaf7ff', borderColor: '#98d6f5' }}>
              ❄️ Lõi Băng
              <strong style={{ color: '#1b6ca8' }}>{save.currencies.elementalCores.ice}</strong>
            </div>
            <div className="stat-chip" style={{ background: '#fffbe6', borderColor: '#f3d46a' }}>
              ⚡ Lõi Lôi
              <strong style={{ color: '#a87408' }}>{save.currencies.elementalCores.lightning}</strong>
            </div>
          </div>

          {/* Pre-Battle Starting Building Loadout (Slot 1) */}
          <div className="stage-card" style={{ padding: '10px 12px' }}>
            <div style={{ fontSize: 12.5, fontWeight: 900, color: '#3b2314' }}>
              🏗️ Công Trình Mang Vào Trận (Đặt sẵn Ô #1)
            </div>
            <div style={{ fontSize: 10.5, fontWeight: 700, color: '#7a5a3a', marginTop: 2, marginBottom: 7 }}>
              {workshopLvl >= 1
                ? `Hiệu lực: +${perks.startingBattleGoldBonus} 💰 khởi đầu • +${perks.mainHallHpBonus} HP Nhà Chính`
                : 'Nâng Xưởng Công Trình lên Lv.1 để mở khóa đặt sẵn công trình miễn phí ở Round 1!'}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5 }}>
              <button
                className={`btn-pastel ${save.baseHub.startingSlot1Building === null ? 'btn-gold' : 'btn-soft'}`}
                style={{ padding: '6px 3px', fontSize: 10.5 }}
                disabled={workshopLvl < 1}
                onClick={() => void handleSelectStartingBuilding(null)}
              >
                🚫 Không
              </button>
              {placeableBuildings.map((b) => (
                <button
                  key={b.id}
                  className={`btn-pastel ${save.baseHub.startingSlot1Building === b.id ? 'btn-mint' : 'btn-soft'}`}
                  style={{ padding: '6px 3px', fontSize: 10 }}
                  disabled={workshopLvl < 1}
                  onClick={() => void handleSelectStartingBuilding(b.id)}
                >
                  {b.icon} {b.name.split(' ')[0]}
                </button>
              ))}
            </div>
          </div>

          {/* 4 Base Hub Buildings */}
          {BASE_HUB_BUILDINGS.map((cfg) => {
            const lvl = save.baseHub.levels[cfg.id] ?? 0;
            const isMax = lvl >= cfg.maxLevel;
            const cost = getBaseHubUpgradeCost(cfg, lvl);
            const coreElem = ELEMENTS[cost.coreElement];
            const haveCore = save.currencies.elementalCores[cost.coreElement];
            const canAfford =
              !isMax && save.currencies.gold >= cost.gold && haveCore >= cost.coreAmount;

            return (
              <div
                key={cfg.id}
                className="stage-card"
                style={{ padding: '10px 11px', display: 'flex', alignItems: 'center', gap: 10 }}
              >
                <div
                  className="skill-card-icon"
                  style={{
                    width: 46,
                    height: 46,
                    fontSize: 22,
                    background: 'linear-gradient(150deg, #fff4d2, #ffd6a5)',
                  }}
                >
                  {cfg.icon}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: 13.5, color: '#3b2314' }}>{cfg.name}</strong>
                    <span style={{ fontSize: 11, fontWeight: 900, color: '#b45309' }}>
                      Lv.{lvl}/{cfg.maxLevel}
                    </span>
                  </div>
                  <div style={{ fontSize: 10.5, fontWeight: 700, color: '#6b5039', marginTop: 2 }}>
                    {cfg.description}
                  </div>
                </div>
                <button
                  className={`btn-pastel ${canAfford ? 'btn-gold' : 'btn-soft'}`}
                  style={{
                    padding: '6px 8px',
                    fontSize: 10.5,
                    flexShrink: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    lineHeight: 1.2,
                  }}
                  disabled={!canAfford}
                  onClick={() => void handleUpgradeBuilding(cfg.id)}
                >
                  {isMax ? (
                    <span>MAX</span>
                  ) : (
                    <>
                      <span>🪙 {cost.gold}</span>
                      {cost.coreAmount > 0 && (
                        <span>
                          {coreElem.icon} {cost.coreAmount}
                        </span>
                      )}
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {subTab === 'pets' && (
        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8, paddingBottom: 6 }}>
          <div className="stage-card" style={{ padding: '9px 12px', textAlign: 'center' }}>
            <div style={{ fontSize: 14, fontWeight: 900, color: '#3b2314' }}>
              🐾 Linh Thú Chibi 3D Đồng Hành
            </div>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#7a5a3a', marginTop: 2 }}>
              Pet bay cạnh Anh Hùng trong trận, tự động tung chiêu nguyên tố & cộng chỉ số vĩnh viễn!
            </div>
          </div>

          {PETS.map((pet) => {
            const unlocked = save.pets.unlockedIds.includes(pet.id);
            const active = save.pets.activePetId === pet.id;
            const elem = ELEMENTS[pet.element];
            const rar = RARITY_INFO[pet.rarity];
            const coreNeed = pet.unlockCost.core;
            const canUnlock =
              save.currencies.gold >= pet.unlockCost.gold &&
              (!coreNeed || save.currencies.elementalCores[coreNeed.element] >= coreNeed.amount);

            return (
              <div
                key={pet.id}
                style={{
                  background: active
                    ? 'linear-gradient(135deg, #fffdf2 0%, #ffe9b8 100%)'
                    : rar.bg,
                  border: `2.5px solid ${active ? '#f59e0b' : rar.border}`,
                  borderRadius: 16,
                  padding: '10px 11px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: 14,
                      border: `2.5px solid ${pet.palette.outline}`,
                      background: `radial-gradient(circle, #fff 0%, ${pet.palette.body} 100%)`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 25,
                      flexShrink: 0,
                    }}
                  >
                    {pet.icon}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 14, color: '#3b2314' }}>{pet.name}</strong>
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 900,
                          color: rar.color,
                          background: '#fff',
                          border: `1.5px solid ${rar.border}`,
                          borderRadius: 999,
                          padding: '1px 6px',
                        }}
                      >
                        {elem.icon} {rar.label}
                      </span>
                    </div>
                    <div style={{ fontSize: 11, fontWeight: 700, color: '#6b5039', marginTop: 2 }}>
                      {pet.description}
                    </div>
                    <div style={{ fontSize: 10.5, fontWeight: 900, color: '#218358', marginTop: 3 }}>
                      ⚡ Chiêu: {pet.skillName} (CD {pet.skillCooldown}s)
                    </div>
                  </div>
                </div>

                <div style={{ marginTop: 8 }}>
                  {unlocked ? (
                    <button
                      className={`btn-pastel ${active ? 'btn-mint' : 'btn-gold'}`}
                      style={{ width: '100%', padding: '8px 10px', fontSize: 12.5 }}
                      disabled={active}
                      onClick={() => void handleUnlockOrEquipPet(pet)}
                    >
                      {active ? '✅ Đang Đồng Hành Trong Trận' : `🐾 Chọn ${pet.name}`}
                    </button>
                  ) : (
                    <button
                      className={`btn-pastel ${canUnlock ? 'btn-primary' : 'btn-soft'}`}
                      style={{ width: '100%', padding: '8px 10px', fontSize: 12.5 }}
                      disabled={!canUnlock}
                      onClick={() => void handleUnlockOrEquipPet(pet)}
                    >
                      🔓 Triệu Hồi (🪙 {pet.unlockCost.gold}
                      {coreNeed
                        ? ` + ${ELEMENTS[coreNeed.element].icon} ${coreNeed.amount} Lõi`
                        : ''}
                      )
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
