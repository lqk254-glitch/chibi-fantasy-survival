import React, { useEffect, useState } from 'react';
import { ENEMIES, HEROES } from './data';
import { preloadEnemyGlbs } from './combat/enemyGlbLoader';
import { preloadBuildingGlbs } from './combat/buildingGlbLoader';
import { preloadNatureProps } from './combat/natureGlbLoader';
import { preloadHeroGlbs } from './heroes/modelLoader';
import { soundManager } from './core/soundManager';
import { createDefaultSave, saveManager, type SaveDataV2 } from './save/saveManager';
import { HomeScreen } from './ui/HomeScreen';
import { CombatScreen } from './ui/CombatScreen';
import { DevMenuModal } from './dev/DevMenuModal';
import type { DevSettings, RunSummary } from './core/types';

export const App: React.FC = () => {
  const [screen, setScreen] = useState<'home' | 'combat'>('home');
  const [activeDungeonId, setActiveDungeonId] = useState<string | null>(null);
  const [save, setSave] = useState<SaveDataV2>(() => createDefaultSave());
  const [saveLoaded, setSaveLoaded] = useState(false);
  const [homeDevOpen, setHomeDevOpen] = useState(false);

  const [devSettings, setDevSettings] = useState<DevSettings>({
    godMode: false,
    oneHitBoss: false,
    useGlbModels: true,
    gameSpeed: 1,
    bonusAttack: 0,
    bonusMaxHp: 0,
    bonusMoveSpeed: 0,
  });

  useEffect(() => {
    preloadEnemyGlbs(
      ENEMIES.map((e) => e.modelPath).filter((p): p is string => typeof p === 'string'),
    );
    preloadBuildingGlbs();
    preloadNatureProps();
    preloadHeroGlbs(
      HEROES.map((h) => h.modelPath).filter((p): p is string => typeof p === 'string'),
    );
    const unsub = saveManager.subscribe((next) => {
      setSave(next);
      soundManager.setMuted(next.settings.sfxMuted);
    });
    void saveManager.init().then((loaded) => {
      setSave(loaded);
      soundManager.setMuted(loaded.settings.sfxMuted);
      setSaveLoaded(true);
    });
    return unsub;
  }, []);

  const handleRunCompleted = (summary: RunSummary, seenEnemyIds: string[]) => {
    void saveManager.recordRunResult(summary, seenEnemyIds);
  };

  return (
    <div className="app-shell">
      <div className="portrait-frame">
        {!saveLoaded ? (
          <div
            style={{
              width: '100%',
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 900,
              color: '#7c5c94',
            }}
          >
            ✨ Đang tải dữ liệu Chibi Fantasy...
          </div>
        ) : screen === 'home' ? (
          <>
            <HomeScreen
              save={save}
              onStartCombat={() => {
                setActiveDungeonId(null);
                setScreen('combat');
              }}
              onStartDungeon={(dungeonId) => {
                setActiveDungeonId(dungeonId);
                setScreen('combat');
              }}
              onOpenDev={() => setHomeDevOpen(true)}
            />
            {homeDevOpen && (
              <DevMenuModal
                save={save}
                devSettings={devSettings}
                inCombat={false}
                onChangeDevSettings={setDevSettings}
                onClose={() => setHomeDevOpen(false)}
              />
            )}
          </>
        ) : (
          <CombatScreen
            save={save}
            activeDungeonId={activeDungeonId}
            devSettings={devSettings}
            onChangeDevSettings={setDevSettings}
            onRunCompleted={handleRunCompleted}
            onExitToHome={() => {
              setActiveDungeonId(null);
              setScreen('home');
            }}
          />
        )}
      </div>
    </div>
  );
};

export default App;
