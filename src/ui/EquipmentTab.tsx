import React, { useMemo, useState } from 'react';
import { getHeroById } from '../data';
import {
  EQUIPMENT_SLOTS,
  RARITY_INFO,
  compareEquipmentStats,
  createEquipmentInstance,
  formatStatLine,
  formatStatValue,
  getDismantleRewards,
  getEnhanceCost,
  getEnhancedMainStatValue,
  STAT_META,
} from '../equipment/equipmentManager';
import { computeTotalPlayerBonuses } from '../meta/playerStats';
import { saveManager, type SaveDataV2 } from '../save/saveManager';
import { ShowcaseStage } from './ShowcaseStage';
import { HeroesTab } from './HeroesTab';
import { EquipmentSlotIcon, GameIcon } from './GameIcon';
import type { EquipmentInstance, EquipmentSlot } from '../core/types';

interface EquipmentTabProps {
  save: SaveDataV2;
  onOpenStarModal?: (heroId: string) => void;
  onGoGacha?: () => void;
}

export const EquipmentTab: React.FC<EquipmentTabProps> = ({
  save,
  onOpenStarModal,
  onGoGacha,
}) => {
  const [subTab, setSubTab] = useState<'gear' | 'heroes'>('gear');
  const [filterSlot, setFilterSlot] = useState<EquipmentSlot | 'all'>('all');
  const [inspectedUid, setInspectedUid] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const hero = getHeroById(save.squad.mainHeroId);
  const mainProg = save.heroes[hero.id] ?? { unlocked: true, level: 1, stars: 1, shards: 0 };
  const bonuses = useMemo(() => computeTotalPlayerBonuses(save), [save]);

  const flashToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2000);
  };

  const inspectedItem = inspectedUid
    ? save.inventory.find((i) => i.uid === inspectedUid) ?? null
    : null;

  const isEquipped = (item: EquipmentInstance) => save.equipped[item.slot] === item.uid;

  const equippedInSameSlot = inspectedItem
    ? save.inventory.find((i) => i.uid === save.equipped[inspectedItem.slot]) ?? null
    : null;

  const filteredItems =
    filterSlot === 'all'
      ? save.inventory
      : save.inventory.filter((i) => i.slot === filterSlot);

  const handleEquipToggle = async (item: EquipmentInstance) => {
    const currentlyEq = isEquipped(item);
    await saveManager.update((draft) => {
      draft.equipped[item.slot] = currentlyEq ? null : item.uid;
    });
    flashToast(currentlyEq ? `Đã tháo ${item.name}` : `Đã trang bị ${item.name}!`);
  };

  const handleEnhance = async (item: EquipmentInstance) => {
    if (item.enhanceLevel >= 20) return;
    const cost = getEnhanceCost(item);
    if (save.currencies.gold < cost.gold || save.currencies.forgeStones < cost.stones) return;

    await saveManager.update((draft) => {
      draft.currencies.gold -= cost.gold;
      draft.currencies.forgeStones -= cost.stones;
      const target = draft.inventory.find((i) => i.uid === item.uid);
      if (target && target.enhanceLevel < 20) target.enhanceLevel += 1;
    });
    flashToast(`Cường hóa ${item.name} +${item.enhanceLevel + 1}!`);
  };

  const handleDismantle = async (item: EquipmentInstance) => {
    if (isEquipped(item)) return;
    const reward = getDismantleRewards(item);
    await saveManager.update((draft) => {
      draft.inventory = draft.inventory.filter((i) => i.uid !== item.uid);
      draft.currencies.gold += reward.gold;
      draft.currencies.forgeStones += reward.stones;
    });
    setInspectedUid(null);
    flashToast(`Tách nhận +${reward.gold} Vàng & +${reward.stones} Đá Rèn!`);
  };

  const handleBatchDismantleCommon = async () => {
    const junk = save.inventory.filter((i) => i.rarity === 'common' && !isEquipped(i));
    if (junk.length === 0) {
      flashToast('Không có trang bị Thường dư để tách nhanh.');
      return;
    }
    let totalGold = 0;
    let totalStones = 0;
    for (const item of junk) {
      const r = getDismantleRewards(item);
      totalGold += r.gold;
      totalStones += r.stones;
    }
    const junkIds = new Set(junk.map((j) => j.uid));
    await saveManager.update((draft) => {
      draft.inventory = draft.inventory.filter((i) => !junkIds.has(i.uid));
      draft.currencies.gold += totalGold;
      draft.currencies.forgeStones += totalStones;
    });
    flashToast(`Tách ${junk.length} món Thường: +${totalGold} Vàng & +${totalStones} Đá Rèn!`);
  };

  const handleForgeNew = async () => {
    const costGold = 100;
    const costStones = 6;
    if (save.currencies.gold < costGold || save.currencies.forgeStones < costStones) {
      flashToast('Cần 100 Vàng + 6 Đá Rèn để Rèn!');
      return;
    }
    const forged = createEquipmentInstance(
      undefined,
      filterSlot === 'all' ? undefined : filterSlot,
      Math.max(1, save.clearedStages.length + 1),
    );
    await saveManager.update((draft) => {
      draft.currencies.gold -= costGold;
      draft.currencies.forgeStones -= costStones;
      draft.inventory.unshift(forged);
    });
    setInspectedUid(forged.uid);
    flashToast(`Rèn được ${forged.name} (${RARITY_INFO[forged.rarity].label})!`);
  };

  const enhanceCost = inspectedItem ? getEnhanceCost(inspectedItem) : null;
  const comparisons =
    inspectedItem && !isEquipped(inspectedItem)
      ? compareEquipmentStats(inspectedItem, equippedInSameSlot)
      : [];

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
      {toast && (
        <div
          style={{
            background: '#d6f5e3',
            border: '2px solid #2e9e6d',
            color: '#145236',
            padding: '5px 9px',
            borderRadius: 11,
            fontSize: 11.5,
            fontWeight: 900,
            textAlign: 'center',
          }}
        >
          {toast}
        </div>
      )}

      {subTab === 'heroes' ? (
        <HeroesTab save={save} onGoGacha={onGoGacha} />
      ) : (
        <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 7 }}>
          {/* TOP SPLIT PANEL (Screenshot 13 & 14: Left Hero Showcase | Right 2x3 6-Slots + Signature Weapon!) */}
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.15fr)', gap: 8, alignItems: 'stretch' }}>
            {/* Left: Hero Showcase + ATK/HP dark bars */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}>
              <div
                style={{
                  height: 184,
                  width: '100%',
                  borderRadius: 16,
                  border: '2.5px solid #4a2b16',
                  overflow: 'hidden',
                  cursor: 'pointer',
                  position: 'relative',
                }}
                onClick={() => onOpenStarModal?.(hero.id)}
                title="Chạm để Tăng Sao Anh Hùng"
              >
                <ShowcaseStage hero={hero} compact={true} />
                <div
                  className="outlined-sm"
                  style={{
                    position: 'absolute',
                    bottom: 4,
                    left: 0,
                    right: 0,
                    textAlign: 'center',
                    fontSize: 11,
                    zIndex: 5,
                  }}
                >
                  {hero.name} {'★'.repeat(mainProg.stars)}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
                <div
                  className="dark-wood-card"
                  style={{ padding: '4px 6px', fontSize: 11, fontWeight: 900, textAlign: 'center', borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}
                >
                  <GameIcon name="sword" size={14} /> {hero.stats.attack + bonuses.attack}
                </div>
                <div
                  className="dark-wood-card"
                  style={{ padding: '4px 6px', fontSize: 11, fontWeight: 900, textAlign: 'center', borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}
                >
                  <GameIcon name="heart" size={14} /> {hero.stats.maxHp + bonuses.maxHp}
                </div>
              </div>
            </div>

            {/* Right: 2x3 Vertical Grid of 6 Equipment Slots + Signature Weapon Card */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 5 }}>
                {EQUIPMENT_SLOTS.map((slot) => {
                  const uid = save.equipped[slot.id];
                  const item = uid ? save.inventory.find((i) => i.uid === uid) : null;
                  const r = item ? RARITY_INFO[item.rarity] : null;
                  return (
                    <button
                      key={slot.id}
                      onClick={() => {
                        if (item) setInspectedUid(item.uid);
                        else setFilterSlot(slot.id);
                      }}
                      style={{
                        position: 'relative',
                        height: 54,
                        border: `2.5px solid ${r ? r.border : '#5e3b20'}`,
                        background: r ? r.bg : 'rgba(58, 36, 20, 0.45)',
                        borderRadius: 12,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 24,
                        boxShadow: 'inset 0 2px 0 rgba(255,255,255,0.4), 0 2px 4px rgba(0,0,0,0.28)',
                      }}
                      title={item ? item.name : slot.label}
                    >
                      <span
                        style={{
                          position: 'absolute',
                          top: 2,
                          left: 4,
                          fontSize: 8.5,
                          fontWeight: 900,
                          color: r ? r.color : '#e2c59d',
                        }}
                      >
                        {item ? `Lv.${item.itemLevel}` : slot.label}
                      </span>
                      <EquipmentSlotIcon slot={slot.id} size={30} dimmed={!item} />
                      {item && item.enhanceLevel > 0 && (
                        <span
                          className="outlined-sm"
                          style={{ position: 'absolute', bottom: 1, right: 4, fontSize: 10, color: '#ffe082' }}
                        >
                          +{item.enhanceLevel}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Signature Weapon Card (like Bậc 1 Lv.6 in Screenshot 14) */}
              <div
                onClick={() => onOpenStarModal?.(hero.id)}
                style={{
                  background: 'linear-gradient(135deg, #ffe082 0%, #f57c00 100%)',
                  border: '2.5px solid #4a2308',
                  borderRadius: 12,
                  padding: '5px 8px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  cursor: 'pointer',
                  boxShadow: '0 3px 6px rgba(0,0,0,0.3)',
                }}
              >
                <div>
                  <div className="outlined-sm" style={{ fontSize: 11 }}>
                    {hero.weaponName}
                  </div>
                  <div style={{ fontSize: 9.5, fontWeight: 900, color: '#fff8d6' }}>
                    Bậc {mainProg.stars} • Lv.{mainProg.level}
                  </div>
                </div>
                <span style={{ fontSize: 20 }}>⚔️</span>
              </div>
            </div>
          </div>

          {/* MIDDLE ACTION BAR: Teal "Tách" | "Trang Bị ALL" + Đá Rèn | Golden "Rèn" (Screenshot 14) */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
            <button
              className="btn-pastel btn-mint"
              style={{ padding: '7px 14px', fontSize: 13 }}
              onClick={() => void handleBatchDismantleCommon()}
            >
              Tách
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <span className="outlined-sm" style={{ fontSize: 13 }}>
                Trang Bị
              </span>
              <span
                style={{
                  background: '#3d2413',
                  border: '1.5px solid #c9a270',
                  borderRadius: 8,
                  padding: '2px 7px',
                  fontSize: 10.5,
                  fontWeight: 900,
                  color: '#ffe8ba',
                }}
              >
                🪨 {save.currencies.forgeStones}
              </span>
            </div>

            <button
              className="btn-pastel btn-primary"
              style={{ padding: '7px 14px', fontSize: 13 }}
              onClick={() => void handleForgeNew()}
            >
              Rèn
            </button>
          </div>

          {/* Slot Filter Chips */}
          <div style={{ display: 'flex', gap: 4, overflowX: 'auto', paddingBottom: 1 }}>
            <button
              className={`btn-pastel ${filterSlot === 'all' ? 'btn-gold' : 'btn-soft'}`}
              style={{ padding: '3px 9px', fontSize: 10.5, flexShrink: 0 }}
              onClick={() => setFilterSlot('all')}
            >
              ALL ({save.inventory.length})
            </button>
            {EQUIPMENT_SLOTS.map((s) => (
              <button
                key={s.id}
                className={`btn-pastel ${filterSlot === s.id ? 'btn-gold' : 'btn-soft'}`}
                style={{ padding: '3px 8px', fontSize: 10.5, flexShrink: 0 }}
                onClick={() => setFilterSlot(s.id)}
              >
                {s.icon} {s.label}
              </button>
            ))}
          </div>

          {/* 5-Column Glossy Rarity-Framed Inventory Grid (Screenshot 14) */}
          <div
            className="dark-wood-card"
            style={{
              flex: 1,
              minHeight: 120,
              padding: 7,
              display: 'grid',
              gridTemplateColumns: 'repeat(5, 1fr)',
              gap: 6,
              alignContent: 'start',
            }}
          >
            {filteredItems.map((item) => {
              const r = RARITY_INFO[item.rarity];
              return (
                <button
                  key={item.uid}
                  onClick={() => setInspectedUid(item.uid)}
                  style={{
                    position: 'relative',
                    aspectRatio: '1 / 1',
                    border: `2.5px solid ${r.border}`,
                    background: r.bg,
                    borderRadius: 11,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 22,
                    boxShadow: 'inset 0 2px 0 rgba(255,255,255,0.5), 0 2px 4px rgba(0,0,0,0.35)',
                  }}
                >
                  <span
                    style={{
                      position: 'absolute',
                      top: 1,
                      left: 3,
                      fontSize: 8.5,
                      fontWeight: 900,
                      color: r.color,
                    }}
                  >
                    L{item.itemLevel}
                  </span>
                  {isEquipped(item) && (
                    <span
                      style={{
                        position: 'absolute',
                        bottom: 1,
                        left: 3,
                        fontSize: 8.5,
                        fontWeight: 900,
                        color: '#1b7a46',
                      }}
                    >
                      E
                    </span>
                  )}
                  {item.enhanceLevel > 0 && (
                    <span
                      style={{
                        position: 'absolute',
                        bottom: 1,
                        right: 3,
                        fontSize: 9,
                        fontWeight: 900,
                        color: '#b85c00',
                      }}
                    >
                      +{item.enhanceLevel}
                    </span>
                  )}
                  <EquipmentSlotIcon slot={item.slot} size={30} />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Sub-Tabs Bar ("Trang Bị" | "Anh Hùng") exactly like Screenshots 13 & 14! */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
        <button
          onClick={() => setSubTab('gear')}
          style={{
            border: '2px solid #3b2314',
            borderRadius: 10,
            padding: '7px 6px',
            fontWeight: 900,
            fontSize: 12.5,
            cursor: 'pointer',
            fontFamily: 'inherit',
            background: subTab === 'gear' ? 'linear-gradient(180deg, #e7c28b, #c69658)' : '#4d301c',
            color: subTab === 'gear' ? '#fff' : '#bfa07a',
            textShadow: subTab === 'gear' ? '0 1px 2px #3b2314' : 'none',
          }}
        >
          🛡️ Trang Bị
        </button>
        <button
          onClick={() => setSubTab('heroes')}
          style={{
            border: '2px solid #3b2314',
            borderRadius: 10,
            padding: '7px 6px',
            fontWeight: 900,
            fontSize: 12.5,
            cursor: 'pointer',
            fontFamily: 'inherit',
            background: subTab === 'heroes' ? 'linear-gradient(180deg, #e7c28b, #c69658)' : '#4d301c',
            color: subTab === 'heroes' ? '#fff' : '#bfa07a',
            textShadow: subTab === 'heroes' ? '0 1px 2px #3b2314' : 'none',
          }}
        >
          🧙‍♀️ Anh Hùng
        </button>
      </div>

      {/* Item Inspector + Comparison + Enhance +1..+20 Modal */}
      {inspectedItem && (
        <div className="modal-backdrop" onClick={() => setInspectedUid(null)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                <div
                  className="skill-card-icon"
                  style={{
                    background: RARITY_INFO[inspectedItem.rarity].bg,
                    borderColor: RARITY_INFO[inspectedItem.rarity].border,
                  }}
                >
                  {inspectedItem.icon}
                </div>
                <div>
                  <strong style={{ fontSize: 15, color: RARITY_INFO[inspectedItem.rarity].color }}>
                    {inspectedItem.name} {inspectedItem.enhanceLevel > 0 ? `+${inspectedItem.enhanceLevel}` : ''}
                  </strong>
                  <div style={{ fontSize: 11, fontWeight: 800, color: '#76563b' }}>
                    {RARITY_INFO[inspectedItem.rarity].label} • Bậc {inspectedItem.itemLevel}
                    {isEquipped(inspectedItem) ? ' • ✓ Đang mặc' : ''}
                  </div>
                </div>
              </div>
              <button
                className="btn-pastel btn-soft"
                style={{ padding: '4px 9px', fontSize: 12 }}
                onClick={() => setInspectedUid(null)}
              >
                ✕
              </button>
            </div>

            <div style={{ fontSize: 13, fontWeight: 900, color: '#3b2314', marginBottom: 5 }}>
              Dòng chính: {formatStatLine(inspectedItem.mainStat.key, getEnhancedMainStatValue(inspectedItem))}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 8 }}>
              {inspectedItem.subStats.map((sub, i) => (
                <span
                  key={i}
                  style={{
                    fontSize: 11,
                    fontWeight: 800,
                    background: '#efe0c4',
                    color: '#4d2e19',
                    padding: '2px 8px',
                    borderRadius: 999,
                  }}
                >
                  {formatStatLine(sub.key, sub.value)}
                </span>
              ))}
            </div>

            {comparisons.length > 0 && (
              <div
                style={{
                  background: '#fffaf0',
                  border: '1.5px solid #d6be98',
                  borderRadius: 12,
                  padding: '6px 9px',
                  marginBottom: 10,
                  fontSize: 11,
                  fontWeight: 800,
                }}
              >
                <div style={{ color: '#76563b', marginBottom: 3 }}>
                  So sánh với món đang mặc ({equippedInSameSlot ? equippedInSameSlot.name : 'Trống'}):
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {comparisons.map((c) => (
                    <span
                      key={c.key}
                      style={{
                        color: c.delta > 0 ? '#1b7a46' : c.delta < 0 ? '#c9384a' : '#76563b',
                      }}
                    >
                      {STAT_META[c.key].label} {c.delta >= 0 ? '▲+' : '▼'}
                      {formatStatValue(c.key, c.delta)}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.3fr 0.85fr', gap: 6 }}>
              <button
                className={`btn-pastel ${isEquipped(inspectedItem) ? 'btn-soft' : 'btn-primary'}`}
                style={{ padding: '9px 4px', fontSize: 12 }}
                onClick={() => void handleEquipToggle(inspectedItem)}
              >
                {isEquipped(inspectedItem) ? 'Tháo' : 'Trang bị'}
              </button>
              <button
                className={`btn-pastel ${
                  inspectedItem.enhanceLevel < 20 &&
                  enhanceCost &&
                  save.currencies.gold >= enhanceCost.gold &&
                  save.currencies.forgeStones >= enhanceCost.stones
                    ? 'btn-gold'
                    : 'btn-soft'
                }`}
                style={{ padding: '9px 4px', fontSize: 11 }}
                disabled={
                  inspectedItem.enhanceLevel >= 20 ||
                  !enhanceCost ||
                  save.currencies.gold < enhanceCost.gold ||
                  save.currencies.forgeStones < enhanceCost.stones
                }
                onClick={() => void handleEnhance(inspectedItem)}
              >
                {inspectedItem.enhanceLevel >= 20
                  ? 'MAX +20'
                  : `⬆️ +${inspectedItem.enhanceLevel + 1} (🪙${enhanceCost?.gold} 🪨${enhanceCost?.stones})`}
              </button>
              <button
                className="btn-pastel btn-danger"
                style={{ padding: '9px 4px', fontSize: 11.5 }}
                disabled={isEquipped(inspectedItem)}
                onClick={() => void handleDismantle(inspectedItem)}
              >
                🗑️ Tách
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
