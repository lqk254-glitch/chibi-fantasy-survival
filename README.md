# Chibi Fantasy Survival

Offline 100% iOS portrait mobile 3D WebGL Survivor / Auto-Battler + Base-Defense game built with **TypeScript + Vite + React + Three.js + Capacitor 7**.

## Quick Start

```bash
npm install
npm run dev      # Mobile preview on http://localhost:5173/ (recommended viewport: 390x844)
npm run build    # TypeScript check (tsc) + production Vite build
```

See [IOS_BUILD_GUIDE.md](./IOS_BUILD_GUIDE.md) for offline Capacitor iOS packaging (`npx cap add ios`).

---

## Architecture & Module Map (Handoff Guide for Claude)

All gameplay tuning values live in JSON data files under `src/data/` so stats, heroes, skills, monsters, buildings, stages, and gacha rates can be adjusted cleanly without touching engine logic.

```text
src/
├── core/
│   ├── types.ts              # All TypeScript interfaces (HeroConfig, HeroPassiveGate, SkillConfig, StageConfig...)
│   ├── arenaBuilder.ts       # Hand-painted chapter maps (map_meadow / map_forest / map_ruins) + Stylized Nature props + butterflies
│   ├── toonMaterials.ts      # 3-step MeshToonMaterial ramp, inverted-hull outlines, soft ground shadows
│   └── soundManager.ts       # Web Audio / iOS Safari unlocked SFX manager
├── combat/
│   ├── combatEngine.ts       # Main round-based lane defense loop, auto-attack, Kaito 3 Taijutsu skills (Lv1-6), 4-stage Morning Peacock, 8-Gate passive effects, buildings, bosses
│   ├── buildingBuilder.ts    # Stylized 2.5D isometric building sprites (castle_base, gold_mine, magic_tower, chibi_barracks) + GLB fallback
│   ├── enemyBuilder.ts       # GLB + procedural chibi monsters + goblin sprite + UAL2 skeletal retargeting
│   ├── vfxManager.ts         # Floating damage/EXP numbers, shockwave rings, particles, slash & flurry VFX
│   └── ...glb loaders        # Cached async GLB loaders (enemy, building, nature, ual2)
├── heroes/
│   ├── chibiBuilder.ts       # Procedural 3D chibi builder + 2.5D animated billboard sprite rig + PERSISTENT 6-frame animated Anime Gate Aura (back flames + front chakra wisps)
│   ├── modelLoader.ts        # Drop-in hero model/sprite router
│   └── petBuilder.ts         # 4 procedural 3D floating companion pets
├── skills/
│   ├── skillDraft.ts         # 3-of-1 roguelike level-up draft (prioritizes heroOnly skills like Kaito's 3 Taijutsu skills)
│   └── codexEffects.ts       # 2-axis Skill Codex bonuses (Star + Quality Breakthrough)
├── meta/
│   ├── playerStats.ts        # Stat aggregation, Power Score, Hero Star-Up costs (1★..8★), Shard shop constants, computeHeroPassives()
│   ├── elements.ts           # Elemental counter table (1.25x / 1.0x / 0.8x) & Squad Resonance
│   └── baseHubLogic.ts       # Offline Patrol Gold & Base Hub combat perks
├── equipment/                # 6-slot equipment generator, +1..+20 enhance, dismantle/forge
├── gacha/                    # Offline Gold/Gem banners with pity & duplicate-to-shard conversion
├── dungeon/                  # 3 Elemental Dungeons (Fire, Ice, Lightning)
├── save/
│   └── saveManager.ts        # Versioned offline IndexedDB + localStorage JSON save with Export/Import/Reset
├── dev/
│   └── DevMenuModal.tsx      # Full cheat/QA menu (+Gold/Gems/Shards, Unlock All, Max Kaito Lv6 Skills, Jump to Boss, God Mode, x1/x2/x4)
└── ui/
    ├── HomeScreen.tsx        # Portrait mobile shell & bottom navigation
    ├── CombatScreen.tsx      # Unified milky-pastel combat HUD, active Gate badge, skill HUD, cut-in banner, VirtualJoystick
    ├── HeroStarModal.tsx     # "Bát Môn & Tăng Sao" screen: 1★..8★ passives, live Gate preview, shard shop (+10 shards)
    ├── ShowcaseStage.tsx     # Spotlight radial-gradient hero stage with sparkles & live Gate sprite/aura preview
    ├── HeroesTab.tsx         # Squad selector (1 Main + 2 Support) & hero showcase
    ├── SkillDraftModal.tsx   # 3-column golden scroll skill cards (supports 6★ evolutions & custom skill art)
    ├── BuildingPanelModal.tsx# Between-round & in-battle building/upgrade UI (8đ start: Main Hall 4đ, Gold Mine 4đ, Tower 1đ, Barracks 2đ)
    ├── GameIcon.tsx          # Custom UI icons & Kaito skill sprite icons
    └── styles.css            # Pastel fantasy mobile portrait styles + iOS safe-area handling
```

---

## Asset Layout (`public/assets/`)

- **`public/assets/art/`** — Hand-painted isometric maps (`map_meadow.jpg`, `map_forest.jpg`, `map_ruins.jpg`), 4 stylized 2.5D buildings (`castle_base.png`, `gold_mine.png`, `magic_tower.png`, `chibi_barracks.png`), Aria & Goblin art.
- **`public/assets/heroes/kaito_frames/`** — 15 cleaned transparent animation frames for Kaito (`idle_1..3`, `run_1..4`, `atk_1..3`, `atk_kick`, `ult_1..2`, `ult_dash`, `slam`).
- **`public/assets/heroes/kaito_gates/`** — 8 transparent Eight Gates passive aura poses (`gate_1_open.png` .. `gate_8_death.png`).
- **`public/assets/heroes/kaito_skills/`** — 18 transparent Taijutsu skill & 4-stage Morning Peacock frames (`whirlwind_lv1..6_tiger`, `dynamic_lv1..6_flash`, `rising_lv1..6_skybreaker`, `ult_peacock_1..4`).
- **`public/assets/models/`** — GLB monsters, nature props, hero models, and Universal Animation Library 2 (`ual2_combat.glb`).
- **`public/assets/sfx/`** & **`public/assets/icons/`** — Offline SFX & pastel UI icons.

---

## Key Mechanics & Design Rules (Preserve When Iterating)

1. **Round-based Top-to-Bottom Lane Defense:** No survival countdown timer. Enemies spawn from the top portal and march toward Nhà Chính at bottom center (`z = +11.6`).
2. **Economy:** No EXP orbs on the ground (EXP goes directly to player on kill with floating `+EXP`), no kill-dropped gold. Players start with **8 Battle Gold** and earn fixed Round Income + Gold Mine / Main Hall income between rounds (`Nhà Chính Lv2 = 4đ`, `Mỏ Vàng = 4đ`, `Tháp Canh = 1đ`, `Trại Lính = 2đ`).
3. **Out-of-Battle Hero Passives:** Unlocking a hero grants Passive Lv.1 by default. Buying shards and starring up (`1★ → 8★` for Kaito's **Bát Môn Độn Giáp**) unlocks new combat mechanics & visual auras.
4. **Persistent Animated Aura:** In `src/heroes/chibiBuilder.ts`, `auraBackPlane` + `auraFrontPlane` stay attached to `bodyPivot` so the Gate aura remains continuously animated across all movement and skill animations.
5. **100% Offline:** Never add external backend calls, analytics, or ads.

---

## Great Next Areas for Polish (Ideas for Claude)

- Replace procedural/GLB sprites for **Aria, Lina, Kael, Miko** with matching custom animated 2.5D sprite sheets & skill art (same pattern as `kaito_monk`).
- Polish `HeroStarModal` top shard-shop button wrapping & `styles.css` micro-animations / screen transitions.
- Add animated VFX sprites (slash arcs, tiger phantom overlay, dust impact decals, floating hitstop/screen-shake) in `vfxManager.ts`.
- Add more custom monster/boss illustrated sprites matching `goblin_enemy.png`.
