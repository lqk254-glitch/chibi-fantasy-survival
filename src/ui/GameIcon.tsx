import React from 'react';
import type { EquipmentSlot } from '../core/types';

export type GameIconName =
  | 'coin'
  | 'gem'
  | 'hero_shard'
  | 'sword'
  | 'upg_sword'
  | 'helmet'
  | 'armor'
  | 'shield'
  | 'wand'
  | 'hammer'
  | 'dagger'
  | 'axe_double'
  | 'backpack'
  | 'map'
  | 'tome'
  | 'tools'
  | 'scroll'
  | 'heart'
  | 'potion_red'
  | 'potion_blue'
  | 'potion_green'
  | 'gem_red'
  | 'gem_green';

interface GameIconProps {
  name: GameIconName;
  size?: number;
  alt?: string;
  style?: React.CSSProperties;
}

const ICON_PATHS: Record<GameIconName, { src: string; label: string }> = {
  coin: { src: '/assets/icons/coin.png', label: 'Vàng' },
  gem: { src: '/assets/icons/gem.png', label: 'Kim Cương' },
  hero_shard: { src: '/assets/icons/hero_shard.png', label: 'Mảnh Hero' },
  sword: { src: '/assets/icons/sword.png', label: 'Vũ Khí' },
  upg_sword: { src: '/assets/icons/upg_sword.png', label: 'Kiếm Chiến' },
  helmet: { src: '/assets/icons/helmet.png', label: 'Mũ' },
  armor: { src: '/assets/icons/armor.png', label: 'Giáp' },
  shield: { src: '/assets/icons/shield.png', label: 'Khiên' },
  wand: { src: '/assets/icons/wand.png', label: 'Phép Thuật' },
  hammer: { src: '/assets/icons/hammer.png', label: 'Găng Tay' },
  dagger: { src: '/assets/icons/dagger.png', label: 'Giày Tốc' },
  axe_double: { src: '/assets/icons/axe_double.png', label: 'Lưỡi Xoay' },
  backpack: { src: '/assets/icons/backpack.png', label: 'Cửa Hàng' },
  map: { src: '/assets/icons/map.png', label: 'Phiêu Lưu' },
  tome: { src: '/assets/icons/tome.png', label: 'Kỹ Năng' },
  tools: { src: '/assets/icons/tools.png', label: 'Căn Cứ' },
  scroll: { src: '/assets/icons/scroll.png', label: 'Sổ Tay' },
  heart: { src: '/assets/icons/heart.png', label: 'Sinh Lực' },
  potion_red: { src: '/assets/icons/potion_red.png', label: 'Bình Đỏ' },
  potion_blue: { src: '/assets/icons/potion_blue.png', label: 'Bình Xanh' },
  potion_green: { src: '/assets/icons/potion_green.png', label: 'Tốc Độ' },
  gem_red: { src: '/assets/icons/gem_red.png', label: 'Hỏa Cầu' },
  gem_green: { src: '/assets/icons/gem_green.png', label: 'Ngọc Lục' },
};

export const GameIcon: React.FC<GameIconProps> = ({ name, size = 16, alt, style }) => {
  const info = ICON_PATHS[name];
  return (
    <img
      src={info.src}
      alt={alt ?? info.label}
      width={size}
      height={size}
      style={{
        width: size,
        height: size,
        objectFit: 'contain',
        verticalAlign: 'middle',
        display: 'inline-block',
        flexShrink: 0,
        filter: 'drop-shadow(0 1px 2px rgba(45, 22, 8, 0.45))',
        ...style,
      }}
      draggable={false}
    />
  );
};

const SLOT_ICON_MAP: Record<EquipmentSlot, GameIconName> = {
  weapon: 'sword',
  helmet: 'helmet',
  armor: 'armor',
  gloves: 'hammer',
  boots: 'dagger',
  accessory: 'wand',
};

export const EquipmentSlotIcon: React.FC<{
  slot: EquipmentSlot;
  size?: number;
  dimmed?: boolean;
}> = ({ slot, size = 28, dimmed = false }) => (
  <GameIcon
    name={SLOT_ICON_MAP[slot]}
    size={size}
    style={dimmed ? { opacity: 0.42, filter: 'grayscale(0.55)' } : undefined}
  />
);

const SKILL_ICON_MAP: Record<string, GameIconName> = {
  orbit_blades: 'axe_double',
  fireball: 'gem_red',
  chain_lightning: 'wand',
  frost_shield: 'shield',
  haste_wind: 'potion_green',
  starlight_power: 'upg_sword',
  vitality_bloom: 'heart',
  exp_aura: 'tome',
  lucky_pouch: 'backpack',
};

const CUSTOM_SKILL_SPRITE: Record<string, string> = {
  konoha_whirlwind: '/assets/heroes/kaito_skills/whirlwind_lv6_tiger.png',
  dynamic_entry: '/assets/heroes/kaito_skills/dynamic_lv6_flash.png',
  leaf_rising_wind: '/assets/heroes/kaito_skills/rising_lv6_skybreaker.png',
};

export const SkillArtIcon: React.FC<{ skillId: string; size?: number; fallback?: string }> = ({
  skillId,
  size = 30,
  fallback = '✨',
}) => {
  const customSrc = CUSTOM_SKILL_SPRITE[skillId];
  if (customSrc) {
    return (
      <img
        src={customSrc}
        alt={skillId}
        width={size}
        height={size}
        style={{
          width: size,
          height: size,
          objectFit: 'contain',
          display: 'inline-block',
          filter: 'drop-shadow(0 1px 2px rgba(45, 22, 8, 0.45))',
        }}
        draggable={false}
      />
    );
  }
  const mapped = SKILL_ICON_MAP[skillId];
  if (!mapped) return <span style={{ fontSize: Math.round(size * 0.72) }}>{fallback}</span>;
  return <GameIcon name={mapped} size={size} />;
};
