import React, { useState } from 'react';
import { ENEMIES, HEROES, PETS, SKILLS, STAGES } from '../data';
import { createEquipmentInstance } from '../equipment/equipmentManager';
import { saveManager, type SaveDataV2 } from '../save/saveManager';
import type { DevSettings } from '../core/types';

interface DevMenuModalProps {
  save: SaveDataV2;
  devSettings: DevSettings;
  inCombat: boolean;
  onChangeDevSettings: (next: DevSettings) => void;
  onDevLevelUp?: () => void;
  onDevAddBattleGold?: () => void;
  onDevClearRound?: () => void;
  onDevJumpBossRound?: () => void;
  onDevMaxKaitoSkills?: () => void;
  onClose: () => void;
}

export const DevMenuModal: React.FC<DevMenuModalProps> = ({
  save,
  devSettings,
  inCombat,
  onChangeDevSettings,
  onDevLevelUp,
  onDevAddBattleGold,
  onDevClearRound,
  onDevJumpBossRound,
  onDevMaxKaitoSkills,
  onClose,
}) => {
  const [importText, setImportText] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 2400);
  };

  const addResource = async (
    field: 'gold' | 'gems' | 'heroShards' | 'skillShards' | 'forgeStones',
    amount: number,
    label: string,
  ) => {
    await saveManager.update((draft) => {
      draft.currencies[field] += amount;
      if (field === 'heroShards') {
        for (const h of HEROES) {
          if (draft.heroes[h.id]) draft.heroes[h.id].shards += 25;
        }
      } else if (field === 'skillShards') {
        for (const s of SKILLS) {
          if (draft.skillCodex[s.id]) draft.skillCodex[s.id].shards += 50;
        }
      }
    });
    showNotice(`Đã cộng +${amount.toLocaleString()} ${label}!`);
  };

  const handleGiveGearChests = async () => {
    await saveManager.update((draft) => {
      const rarities = ['rare', 'epic', 'epic', 'legendary', 'mythic'] as const;
      for (const r of rarities) {
        draft.inventory.unshift(createEquipmentInstance(r, undefined, 2));
      }
    });
    showNotice('Đã mở +5 Rương Trang Bị (Hiếm → Thần Thoại) vào Túi Đồ!');
  };

  const handleUnlockAll = async () => {
    await saveManager.update((draft) => {
      for (const h of HEROES) {
        draft.heroes[h.id] = {
          ...(draft.heroes[h.id] ?? { level: 1, stars: 1, shards: 0 }),
          unlocked: true,
          shards: (draft.heroes[h.id]?.shards ?? 0) + 500,
        };
      }
      draft.unlockedStages = STAGES.map((s) => s.id);
      draft.clearedStages = STAGES.map((s) => s.id);
      draft.pets.unlockedIds = PETS.map((p) => p.id);
      for (const en of ENEMIES) {
        if (!draft.bestiarySeen.includes(en.id)) draft.bestiarySeen.push(en.id);
      }
    });
    showNotice(`Đã mở khóa All Hero (+500 Mảnh/Hero để test 8★ Bát Môn), Pet, BST Quái & ${STAGES.length} Chương!`);
  };

  const handleGiveCores = async () => {
    await saveManager.update((draft) => {
      draft.currencies.elementalCores.fire += 20;
      draft.currencies.elementalCores.ice += 20;
      draft.currencies.elementalCores.lightning += 20;
    });
    showNotice('Đã cộng +20 Lõi Hỏa 🔥, Băng ❄️ & Lôi ⚡!');
  };

  const handleExport = () => {
    const json = saveManager.exportJSON();
    setImportText(json);
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(json);
      showNotice('Đã sao chép JSON Save vào clipboard & ô bên dưới!');
    } else {
      showNotice('Đã xuất JSON Save ra ô bên dưới!');
    }
  };

  const handleImport = async () => {
    try {
      await saveManager.importJSON(importText);
      showNotice('Đã nhập Save thành công!');
    } catch {
      showNotice('Lỗi: JSON Save không hợp lệ.');
    }
  };

  const handleReset = async () => {
    await saveManager.reset();
    showNotice('Đã reset toàn bộ dữ liệu Save về mặc định.');
  };

  return (
    <div className="modal-backdrop" style={{ zIndex: 60 }}>
      <div className="modal-panel" style={{ padding: '14px 14px' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 8,
          }}
        >
          <h3 style={{ margin: 0, fontSize: 17, fontWeight: 900 }}>🛠️ Menu Dev & Test</h3>
          <button
            className="btn-pastel btn-soft"
            style={{ padding: '5px 12px', fontSize: 12 }}
            onClick={onClose}
          >
            Đóng
          </button>
        </div>

        {notice && (
          <div
            style={{
              background: '#e0f7ea',
              border: '1.5px solid #63d6a1',
              color: '#1b573b',
              padding: '6px 10px',
              borderRadius: 12,
              fontSize: 11.5,
              fontWeight: 800,
              marginBottom: 8,
            }}
          >
            {notice}
          </div>
        )}

        {/* In-Combat Round & BattleGold Cheats */}
        {inCombat && (
          <div style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 10.5, fontWeight: 900, color: '#7e6889', marginBottom: 5 }}>
              TEST NHANH TRONG TRẬN (ROUND & KINH TẾ)
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <button
                className="btn-pastel btn-gold"
                style={{ padding: '7px 6px', fontSize: 11.5 }}
                onClick={() => {
                  onDevAddBattleGold?.();
                  showNotice('Đã cộng +20 Đồng Trận!');
                }}
              >
                💰 +20 Đồng Trận
              </button>
              <button
                className="btn-pastel btn-primary"
                style={{ padding: '7px 6px', fontSize: 11.5 }}
                onClick={() => {
                  onDevLevelUp?.();
                  onClose();
                }}
              >
                ⬆️ +1 Cấp (3 thẻ)
              </button>
              <button
                className="btn-pastel btn-mint"
                style={{ padding: '7px 6px', fontSize: 11.5 }}
                onClick={() => {
                  onDevClearRound?.();
                  onClose();
                }}
              >
                ⏭️ Kết thúc Round ngay
              </button>
              <button
                className="btn-pastel btn-danger"
                style={{ padding: '7px 6px', fontSize: 11.5 }}
                onClick={() => {
                  onDevJumpBossRound?.();
                  onClose();
                }}
              >
                👑 Nhảy tới Round Boss
              </button>
              {onDevMaxKaitoSkills && (
                <button
                  className="btn-pastel btn-gold"
                  style={{ padding: '7px 6px', fontSize: 11.5, gridColumn: 'span 2' }}
                  onClick={() => {
                    onDevMaxKaitoSkills();
                    onClose();
                  }}
                >
                  🥋 Max 3 Skill Kaito Lv.6 (Hổ Xanh / Flash / Sky Breaker)
                </button>
              )}
            </div>
          </div>
        )}

        {/* Meta Resources */}
        <div style={{ fontSize: 10.5, fontWeight: 900, color: '#7e6889', marginBottom: 5 }}>
          TÀI NGUYÊN META (🪙{save.currencies.gold} | 💎{save.currencies.gems} | 🪨{save.currencies.forgeStones})
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 10 }}>
          <button
            className="btn-pastel btn-gold"
            style={{ padding: '7px 6px', fontSize: 11.5 }}
            onClick={() => void addResource('gold', 10000, 'Vàng Meta')}
          >
            +10K Vàng Meta
          </button>
          <button
            className="btn-pastel btn-mint"
            style={{ padding: '7px 6px', fontSize: 11.5 }}
            onClick={() => void addResource('gems', 10000, 'Kim Cương')}
          >
            +10K Kim Cương
          </button>
          <button
            className="btn-pastel btn-soft"
            style={{ padding: '7px 6px', fontSize: 11.5 }}
            onClick={() => void addResource('heroShards', 100, 'Mảnh Hero')}
          >
            +100 Mảnh Hero
          </button>
          <button
            className="btn-pastel btn-soft"
            style={{ padding: '7px 6px', fontSize: 11.5 }}
            onClick={() => void addResource('forgeStones', 100, 'Đá Rèn')}
          >
            +100 Đá Rèn
          </button>
          <button
            className="btn-pastel btn-mint"
            style={{ padding: '7px 6px', fontSize: 11.5 }}
            onClick={() => void addResource('skillShards', 200, 'Mảnh KN (+50/kỹ năng)')}
          >
            🧩 +200 Mảnh KN
          </button>
          <button
            className="btn-pastel btn-primary"
            style={{ padding: '7px 6px', fontSize: 11.5 }}
            onClick={() => void handleGiveGearChests()}
          >
            🎁 +5 Rương Trang Bị
          </button>
          <button
            className="btn-pastel btn-soft"
            style={{ padding: '7px 6px', fontSize: 11.5 }}
            onClick={() => void handleGiveCores()}
          >
            🔥❄️⚡ +20 Lõi NT
          </button>
          <button
            className="btn-pastel btn-gold"
            style={{ padding: '7px 6px', fontSize: 11.5 }}
            onClick={() => void handleUnlockAll()}
          >
            🔓 Mở All Hero/Pet/BST
          </button>
        </div>

        {/* Combat Toggles */}
        <div style={{ fontSize: 10.5, fontWeight: 900, color: '#7e6889', marginBottom: 5 }}>
          TOGGLE COMBAT & TỐC ĐỘ
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 10 }}>
          <button
            className={`btn-pastel ${devSettings.godMode ? 'btn-mint' : 'btn-soft'}`}
            style={{ padding: '6px 9px', fontSize: 11.5 }}
            onClick={() => onChangeDevSettings({ ...devSettings, godMode: !devSettings.godMode })}
          >
            🛡️ Bất tử: {devSettings.godMode ? 'BẬT' : 'TẮT'}
          </button>
          <button
            className={`btn-pastel ${devSettings.oneHitBoss ? 'btn-danger' : 'btn-soft'}`}
            style={{ padding: '6px 9px', fontSize: 11.5 }}
            onClick={() =>
              onChangeDevSettings({ ...devSettings, oneHitBoss: !devSettings.oneHitBoss })
            }
          >
            💥 One-hit Boss: {devSettings.oneHitBoss ? 'BẬT' : 'TẮT'}
          </button>
          <button
            className={`btn-pastel ${devSettings.useGlbModels ? 'btn-mint' : 'btn-gold'}`}
            style={{ padding: '6px 9px', fontSize: 11.5 }}
            onClick={() =>
              onChangeDevSettings({ ...devSettings, useGlbModels: !devSettings.useGlbModels })
            }
          >
            📦 Model Quái: {devSettings.useGlbModels ? 'GLB 3D' : 'Procedural'}
          </button>
          {([1, 2, 4] as const).map((spd) => (
            <button
              key={spd}
              className={`btn-pastel ${devSettings.gameSpeed === spd ? 'btn-gold' : 'btn-soft'}`}
              style={{ padding: '6px 9px', fontSize: 11.5 }}
              onClick={() => onChangeDevSettings({ ...devSettings, gameSpeed: spd })}
            >
              ⏩ x{spd}
            </button>
          ))}
        </div>

        {/* Direct Stat Adjustments */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6, marginBottom: 10 }}>
          <label style={{ fontSize: 10.5, fontWeight: 800 }}>
            +Công
            <input
              type="number"
              value={devSettings.bonusAttack}
              onChange={(e) =>
                onChangeDevSettings({ ...devSettings, bonusAttack: Number(e.target.value) || 0 })
              }
              style={{
                width: '100%',
                marginTop: 2,
                padding: '5px',
                borderRadius: 9,
                border: '1.5px solid #dec6a8',
                fontWeight: 800,
              }}
            />
          </label>
          <label style={{ fontSize: 10.5, fontWeight: 800 }}>
            +Max HP
            <input
              type="number"
              value={devSettings.bonusMaxHp}
              onChange={(e) =>
                onChangeDevSettings({ ...devSettings, bonusMaxHp: Number(e.target.value) || 0 })
              }
              style={{
                width: '100%',
                marginTop: 2,
                padding: '5px',
                borderRadius: 9,
                border: '1.5px solid #dec6a8',
                fontWeight: 800,
              }}
            />
          </label>
          <label style={{ fontSize: 10.5, fontWeight: 800 }}>
            +Tốc chạy
            <input
              type="number"
              step="0.5"
              value={devSettings.bonusMoveSpeed}
              onChange={(e) =>
                onChangeDevSettings({
                  ...devSettings,
                  bonusMoveSpeed: Number(e.target.value) || 0,
                })
              }
              style={{
                width: '100%',
                marginTop: 2,
                padding: '5px',
                borderRadius: 9,
                border: '1.5px solid #dec6a8',
                fontWeight: 800,
              }}
            />
          </label>
        </div>

        {/* Save Export / Import / Reset */}
        <textarea
          value={importText}
          onChange={(e) => setImportText(e.target.value)}
          placeholder="Nhấn Export để xem JSON Save, hoặc dán JSON để Import..."
          rows={2}
          style={{
            width: '100%',
            borderRadius: 10,
            border: '1.5px solid #dec6a8',
            padding: 6,
            fontSize: 10.5,
            fontFamily: 'monospace',
            marginBottom: 6,
            userSelect: 'text',
            WebkitUserSelect: 'text',
          }}
        />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
          <button className="btn-pastel btn-soft" style={{ padding: '7px 4px', fontSize: 11 }} onClick={handleExport}>
            📤 Export
          </button>
          <button
            className="btn-pastel btn-mint"
            style={{ padding: '7px 4px', fontSize: 11 }}
            onClick={() => void handleImport()}
          >
            📥 Import
          </button>
          <button
            className="btn-pastel btn-danger"
            style={{ padding: '7px 4px', fontSize: 11 }}
            onClick={() => void handleReset()}
          >
            🗑️ Reset
          </button>
        </div>
      </div>
    </div>
  );
};
