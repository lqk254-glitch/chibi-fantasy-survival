import React, { useState } from 'react';
import { ELEMENTS, HEROES, SKILLS } from '../data';
import { RARITY_INFO } from '../equipment/equipmentManager';
import {
  GEAR_BANNER_COST,
  HERO_BANNER_COST,
  performGearGacha,
  performHeroGacha,
  type EquipmentGachaPullResult,
  type HeroGachaPullResult,
} from '../gacha/gachaEngine';
import { saveManager, type SaveDataV2 } from '../save/saveManager';

interface GachaTabProps {
  save: SaveDataV2;
}

export const GachaTab: React.FC<GachaTabProps> = ({ save }) => {
  const [heroResults, setHeroResults] = useState<HeroGachaPullResult[] | null>(null);
  const [gearResults, setGearResults] = useState<EquipmentGachaPullResult[] | null>(null);
  const [skillResultMsg, setSkillResultMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fundExp = save.gachaPity.skillFundExp ?? 40;
  const fundLevel = Math.floor(fundExp / 200) + 1;
  const fundProgress = fundExp % 200;

  const runHeroPull = async (count: 1 | 10) => {
    setErrorMsg(null);
    let pulled: HeroGachaPullResult[] = [];
    try {
      await saveManager.update((draft) => {
        pulled = performHeroGacha(draft, count);
      });
      setHeroResults(pulled);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không đủ Kim Cương!');
    }
  };

  const runSkillSupplyPull = async (count: 1 | 10) => {
    setErrorMsg(null);
    const cost = count === 10 ? 750 : 90;
    if (save.currencies.gold < cost) {
      setErrorMsg(`Cần ${cost} Vàng Meta để Tiếp Tế Kỹ Năng!`);
      return;
    }
    const gained: string[] = [];
    await saveManager.update((draft) => {
      draft.currencies.gold -= cost;
      draft.gachaPity.skillFundExp = (draft.gachaPity.skillFundExp ?? 0) + count * 20;
      for (let i = 0; i < count; i++) {
        const sk = SKILLS[Math.floor(Math.random() * SKILLS.length)];
        const qty = 8 + Math.floor(Math.random() * 10);
        if (!draft.skillCodex[sk.id]) {
          draft.skillCodex[sk.id] = { tier: 1, stars: 1, shards: 0 };
        }
        draft.skillCodex[sk.id].shards += qty;
        draft.currencies.skillShards += Math.floor(qty / 2);
        if (i < 3) gained.push(`${sk.icon} ${sk.name} +${qty}`);
      }
    });
    setSkillResultMsg(`Nhận mảnh kỹ năng (${count}x): ${gained.join(', ')}${count > 3 ? '...' : ''}!`);
  };

  const runGearPull = async (count: 1 | 10) => {
    setErrorMsg(null);
    let pulled: EquipmentGachaPullResult[] = [];
    try {
      await saveManager.update((draft) => {
        pulled = performGearGacha(draft, count);
      });
      setGearResults(pulled);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không đủ Vàng!');
    }
  };

  return (
    <div className="shop-screen-bg">
      {/* Warm Striped Shop Awning (Screenshot 5) */}
      <div className="shop-awning" />

      {errorMsg && (
        <div
          style={{
            background: '#ffe6ec',
            border: '2px solid #d9384a',
            color: '#8a1426',
            padding: '6px 10px',
            borderRadius: 11,
            fontSize: 12,
            fontWeight: 900,
            textAlign: 'center',
          }}
        >
          {errorMsg}
        </div>
      )}

      {skillResultMsg && (
        <div
          style={{
            background: '#dffae9',
            border: '2px solid #2e9e6d',
            color: '#145236',
            padding: '7px 10px',
            borderRadius: 11,
            fontSize: 11.5,
            fontWeight: 900,
            textAlign: 'center',
          }}
          onClick={() => setSkillResultMsg(null)}
        >
          ✨ {skillResultMsg}
        </div>
      )}

      {/* BANNER 1: Tiếp Tế Kỹ Năng (Screenshot 5 Purple Banner!) */}
      <div style={{ textAlign: 'center' }}>
        <div className="outlined-text" style={{ fontSize: 15, marginBottom: 5 }}>
          Tiếp Tế Kỹ Năng
        </div>
        <div
          style={{
            background: 'linear-gradient(155deg, #c77dff 0%, #7b2cbf 100%)',
            border: '2.5px solid #3c1053',
            borderRadius: 16,
            padding: '10px',
            color: '#fff',
            boxShadow: '0 6px 16px rgba(10, 5, 25, 0.45)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <div style={{ display: 'flex', gap: 4 }}>
              {SKILLS.slice(0, 3).map((sk, i) => (
                <div
                  key={sk.id}
                  style={{
                    width: 36,
                    height: 44,
                    borderRadius: 8,
                    border: '2px solid #ffe082',
                    background: '#3c1361',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 20,
                    transform: `rotate(${(i - 1) * 10}deg)`,
                  }}
                >
                  {sk.icon}
                </div>
              ))}
            </div>
            <div style={{ flex: 1, marginLeft: 10, textAlign: 'left' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 900 }}>
                <span>Quỹ Thẻ Lv.{fundLevel}</span>
                <span>{fundProgress}/200</span>
              </div>
              <div
                style={{
                  height: 10,
                  background: '#2b1045',
                  borderRadius: 999,
                  overflow: 'hidden',
                  marginTop: 3,
                  border: '1px solid #e0b3ff',
                }}
              >
                <div
                  style={{
                    width: `${(fundProgress / 200) * 100}%`,
                    height: '100%',
                    background: 'linear-gradient(90deg, #7be64b, #43d9bd)',
                  }}
                />
              </div>
              <div style={{ fontSize: 10, color: '#f3d9ff', marginTop: 3, fontWeight: 700 }}>
                Rút mảnh kỹ năng để Đột phá phẩm & Tăng Sao!
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            <button
              className="btn-pastel btn-primary"
              style={{ padding: '8px 4px', fontSize: 11, whiteSpace: 'nowrap' }}
              onClick={() => void runSkillSupplyPull(1)}
            >
              Rút x1 (🪙90)
            </button>
            <button
              className="btn-pastel btn-primary"
              style={{ padding: '8px 4px', fontSize: 11, whiteSpace: 'nowrap' }}
              onClick={() => void runSkillSupplyPull(10)}
            >
              Rút x10 (🪙750)
            </button>
          </div>
        </div>
      </div>

      {/* BANNER 2: Tiếp Tế Anh Hùng (Screenshot 5 Hero Trio Banner!) */}
      <div style={{ textAlign: 'center' }}>
        <div className="outlined-text" style={{ fontSize: 15, marginBottom: 5 }}>
          Tiếp Tế Anh Hùng
        </div>
        <div
          style={{
            background: 'radial-gradient(circle at 50% 35%, #6658a6 0%, #2a244f 75%, #1c1738 100%)',
            border: '2.5px solid #ffd54f',
            borderRadius: 16,
            padding: '10px',
            color: '#fff',
            boxShadow: '0 6px 16px rgba(10, 5, 25, 0.45)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-end', gap: 10, marginBottom: 6 }}>
            <span style={{ fontSize: 28 }}>❄️</span>
            <img
              src="/assets/heroes/kaito_monk.png"
              alt="Kaito"
              style={{ width: 66, height: 66, objectFit: 'contain', filter: 'drop-shadow(0 0 10px #ffd54f)' }}
            />
            <span style={{ fontSize: 28 }}>🔥</span>
          </div>
          <div className="outlined-sm" style={{ fontSize: 11.5, marginBottom: 8 }}>
            <span style={{ color: '#ff8a65' }}>
              {HERO_BANNER_COST.pityLimit - save.gachaPity.hero} lần
            </span>{' '}
            nữa chắc chắn nhận Anh Hùng Sử Thi / Huyền Thoại!
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button
              className="btn-pastel btn-primary"
              style={{ padding: '8px 6px', fontSize: 12 }}
              onClick={() => void runHeroPull(1)}
            >
              Rút 1 lần (💎{HERO_BANNER_COST.singleGems})
            </button>
            <button
              className="btn-pastel btn-primary"
              style={{ padding: '8px 6px', fontSize: 12 }}
              onClick={() => void runHeroPull(10)}
            >
              Rút 10 lần (💎{HERO_BANNER_COST.tenGems})
            </button>
          </div>
        </div>
      </div>

      {/* BANNER 3: Rương Trang Bị */}
      <div style={{ textAlign: 'center' }}>
        <div className="outlined-text" style={{ fontSize: 15, marginBottom: 5 }}>
          Rương Trang Bị Thảo Nguyên
        </div>
        <div
          style={{
            background: 'linear-gradient(155deg, #d97a3a 0%, #8c4116 100%)',
            border: '2.5px solid #ffd54f',
            borderRadius: 16,
            padding: '10px',
            color: '#fff',
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 800, color: '#fff3d6', marginBottom: 8 }}>
            Pity: {save.gachaPity.equipment}/{GEAR_BANNER_COST.pityLimit} (Chắc chắn Sử Thi / Huyền Thoại)
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button
              className="btn-pastel btn-gold"
              style={{ padding: '8px 6px', fontSize: 12 }}
              onClick={() => void runGearPull(1)}
            >
              Mở x1 (🪙{GEAR_BANNER_COST.singleGold})
            </button>
            <button
              className="btn-pastel btn-primary"
              style={{ padding: '8px 6px', fontSize: 12 }}
              onClick={() => void runGearPull(10)}
            >
              Mở x10 (🪙{GEAR_BANNER_COST.tenGold})
            </button>
          </div>
        </div>
      </div>

      {/* Hero Gacha Results Modal */}
      {heroResults && (
        <div className="modal-backdrop">
          <div className="modal-panel" style={{ textAlign: 'center' }}>
            <h3 style={{ margin: '0 0 10px', fontSize: 18, fontWeight: 900 }}>
              ✨ Kết Quả Tiếp Tế Anh Hùng ({HEROES.length} Hero)
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 7, marginBottom: 12 }}>
              {heroResults.map((res, idx) => {
                const r = RARITY_INFO[res.rarity];
                const el = ELEMENTS[res.hero.element];
                return (
                  <div
                    key={idx}
                    style={{
                      background: r.bg,
                      border: `2px solid ${r.border}`,
                      borderRadius: 14,
                      padding: '8px 6px',
                    }}
                  >
                    <div style={{ fontSize: 20 }}>{res.hero.elementIconOverride ?? el.icon}</div>
                    <div style={{ fontSize: 12, fontWeight: 900, color: r.color }}>
                      {res.hero.name}
                    </div>
                    <div style={{ fontSize: 10, fontWeight: 800, color: '#5c4666' }}>
                      {res.isNewHero
                        ? '🎉 HERO MỚI!'
                        : res.type === 'hero'
                          ? `Trùng → +${res.shardsGained} Mảnh`
                          : `+${res.shardsGained} Mảnh Sao`}
                    </div>
                  </div>
                );
              })}
            </div>
            <button
              className="btn-pastel btn-primary"
              style={{ width: '100%', padding: '11px' }}
              onClick={() => setHeroResults(null)}
            >
              Nhận Tất Cả
            </button>
          </div>
        </div>
      )}

      {/* Gear Gacha Results Modal */}
      {gearResults && (
        <div className="modal-backdrop">
          <div className="modal-panel" style={{ textAlign: 'center' }}>
            <h3 style={{ margin: '0 0 10px', fontSize: 18, fontWeight: 900 }}>
              🎁 Kết Quả Mở Rương Trang Bị
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 7, marginBottom: 12 }}>
              {gearResults.map((res, idx) => {
                const r = RARITY_INFO[res.item.rarity];
                return (
                  <div
                    key={idx}
                    style={{
                      background: r.bg,
                      border: `2px solid ${r.border}`,
                      borderRadius: 14,
                      padding: '8px 6px',
                    }}
                  >
                    <div style={{ fontSize: 20 }}>{res.item.icon}</div>
                    <div style={{ fontSize: 11.5, fontWeight: 900, color: r.color }}>
                      {res.item.name}
                    </div>
                    <div style={{ fontSize: 10, fontWeight: 800, color: '#5c4666' }}>
                      {r.label}
                    </div>
                  </div>
                );
              })}
            </div>
            <button
              className="btn-pastel btn-gold"
              style={{ width: '100%', padding: '11px' }}
              onClick={() => setGearResults(null)}
            >
              Cất Vào Túi Đồ
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
