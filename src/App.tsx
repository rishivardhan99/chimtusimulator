import { X } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { GameEngine } from './game/core/GameEngine';
import { createInitialSave, DEFAULT_SETTINGS, SaveManager } from './game/save/SaveManager';
import { DogCosmetics, GameHudSnapshot, GameSettings } from './types/game';
import { ControlsModal } from './ui/components/ControlsModal';
import { GameHUD } from './ui/components/GameHUD';
import { MainMenu } from './ui/components/MainMenu';
import { MissionsModal } from './ui/components/MissionsModal';
import { MobileControls } from './ui/components/MobileControls';
import { PauseMenu } from './ui/components/PauseMenu';
import { SettingsModal } from './ui/components/SettingsModal';

class GameErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(err: Error) {
    return { hasError: true, message: err.message || 'Unexpected error' };
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div
        style={{
          position: 'fixed',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#231712',
          padding: 20,
        }}
      >
        <div className="warm-card" style={{ maxWidth: 420, padding: 24, textAlign: 'center' }}>
          <h2 className="display-font" style={{ margin: '0 0 8px', fontSize: 28, color: '#bf360c' }}>
            Oops! Chintu Tripped Over a Wire
          </h2>
          <p style={{ fontSize: 13, color: '#5d4037', margin: '0 0 16px' }}>{this.state.message}</p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
            <button className="btn-primary" onClick={() => window.location.reload()} style={{ padding: '9px 18px' }}>
              Reload Street
            </button>
            <button
              className="btn-secondary"
              onClick={() => {
                SaveManager.clearSave();
                window.location.reload();
              }}
              style={{ padding: '9px 14px', fontSize: 13 }}
            >
              Reset Save & Reload
            </button>
          </div>
        </div>
      </div>
    );
  }
}

type ModalKind = 'none' | 'settings' | 'controls' | 'missions' | 'wardrobe' | 'about';

function AppContent() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [loading, setLoading] = useState(true);
  const [hud, setHud] = useState<GameHudSnapshot | null>(null);
  const [settings, setSettings] = useState<GameSettings>(DEFAULT_SETTINGS);
  const [cosmetics, setCosmetics] = useState<DogCosmetics>(createInitialSave().cosmetics);
  const [modal, setModal] = useState<ModalKind>('none');
  const [showActionWheel, setShowActionWheel] = useState(false);
  const [isMobileView, setIsMobileView] = useState(false);
  const [isPortrait, setIsPortrait] = useState(false);
  const [portraitDismissed, setPortraitDismissed] = useState(false);

  const requestHorizontalMode = async () => {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Fullscreen denied or unsupported (e.g. iOS Safari)
    }
    try {
      const ori = screen.orientation as ScreenOrientation & { lock?: (m: string) => Promise<void> };
      await ori?.lock?.('landscape');
    } catch {
      // Orientation lock not supported cleanly falls back to CSS rotate hint
    }
  };

  useEffect(() => {
    const syncViewport = () => {
      const touch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
      const mobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
      const smallViewport = window.innerWidth <= 1180 || window.innerHeight <= 760;
      const mobile = touch && (mobileUa || smallViewport);
      setIsMobileView(mobile);
      setIsPortrait(mobile && window.innerHeight > window.innerWidth);
    };
    syncViewport();
    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', syncViewport);
    return () => {
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
    };
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const engine = new GameEngine(host, (snap) => {
      setHud(snap);
    });
    engine.onToggleWheelRequest = () => {
      setShowActionWheel((prev) => !prev);
    };
    engineRef.current = engine;
    setSettings(engine.settings);
    setCosmetics(engine.save.cosmetics);

    let alive = true;
    engine
      .init()
      .then(() => {
        if (alive) setLoading(false);
      })
      .catch((err) => {
        console.error('Engine init error:', err);
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const engine = engineRef.current;

  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <div ref={hostRef} className="chintu-canvas-host" />

      {loading && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 50,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            background: '#231712',
            color: '#fff6e3',
            gap: 12,
          }}
        >
          <h1 className="display-font" style={{ margin: 0, fontSize: 52, color: '#ffc82c' }}>
            CHINTU
          </h1>
          <div style={{ fontSize: 15, fontWeight: 700, opacity: 0.9 }}>
            Waking up the street dogs of Chintupuram...
          </div>
        </div>
      )}

      {!loading && hud && (
        <div className="ui-layer">
          {hud.mode === 'menu' && (
            <MainMenu
              onPlayNew={() => {
                setModal('none');
                if (isMobileView) void requestHorizontalMode();
                engine?.startNewGame();
              }}
              onContinue={() => {
                setModal('none');
                if (isMobileView) void requestHorizontalMode();
                engine?.continueGame();
              }}
              onOpenSettings={() => setModal('settings')}
              onOpenControls={() => setModal('controls')}
              onOpenMissions={() => setModal('missions')}
              onOpenAbout={() => setModal('about')}
            />
          )}

          {hud.mode === 'playing' && (
            <>
              <GameHUD
                hud={hud}
                isMobile={isMobileView}
                showActionWheel={showActionWheel}
                onToggleWheel={() => setShowActionWheel((v) => !v)}
                onPause={() => engine?.setMode('paused')}
                onOpenMissions={() => setModal('missions')}
                onOpenWardrobe={() => setModal('wardrobe')}
                onEmote={(em) => engine?.triggerMobileEmote(em)}
                onAction={(a) => engine?.input.triggerAction(a)}
                onSkipStory={() => engine?.skipStoryScene()}
              />

              {isMobileView && !hud.storyScene && (
                <MobileControls
                  onMove={(x, z, sprint) => engine?.input.setMobileMove(x, z, sprint)}
                  onLook={(dx, dy) => engine?.input.addMobileLook(dx, dy)}
                  onAction={(a) => engine?.input.triggerAction(a)}
                  onEmote={(em) => engine?.triggerMobileEmote(em)}
                  hasCarried={Boolean(hud.carriedItemLabel)}
                  isSneaking={hud.isSneaking}
                  interactPrompt={hud.interactPrompt}
                  packCount={hud.packCount}
                  followingCount={hud.followingCount}
                />
              )}

              {isMobileView && isPortrait && !portraitDismissed && (
                <div
                  className="ui-interactive pop-in"
                  style={{
                    position: 'fixed',
                    inset: 0,
                    background: 'rgba(20, 12, 9, 0.84)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 20,
                    zIndex: 60,
                  }}
                >
                  <div className="warm-card" style={{ maxWidth: 340, padding: 22, textAlign: 'center' }}>
                    <div style={{ fontSize: 38, marginBottom: 6 }}>📱↻</div>
                    <h2 className="display-font" style={{ margin: '0 0 6px', fontSize: 22 }}>
                      Rotate Horizontally
                    </h2>
                    <p style={{ fontSize: 13, color: '#5d4037', margin: '0 0 14px', lineHeight: 1.45 }}>
                      CHINTU plays best in horizontal landscape view (GTA / Free Fire layout).
                    </p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <button
                        className="btn-primary"
                        onClick={() => void requestHorizontalMode()}
                        style={{ padding: '10px 16px', fontSize: 15 }}
                      >
                        Switch to Horizontal View
                      </button>
                      <button
                        className="btn-secondary"
                        onClick={() => setPortraitDismissed(true)}
                        style={{ padding: '8px 14px', fontSize: 12 }}
                      >
                        Continue Anyway
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {hud.mode === 'paused' && modal === 'none' && (
            <PauseMenu
              onResume={() => {
                if (isMobileView) void requestHorizontalMode();
                engine?.setMode('playing');
              }}
              onRestart={() => engine?.restartGame()}
              onOpenSettings={() => setModal('settings')}
              onOpenControls={() => setModal('controls')}
              onOpenWardrobe={() => setModal('wardrobe')}
              onMainMenu={() => engine?.setMode('menu')}
            />
          )}

          {modal === 'settings' && (
            <SettingsModal
              settings={settings}
              onChange={(next) => {
                setSettings(next);
                engine?.applySettings(next);
              }}
              onResetSave={() => {
                engine?.resetAllProgress();
                setCosmetics(createInitialSave().cosmetics);
              }}
              onClose={() => setModal('none')}
            />
          )}

          {modal === 'controls' && <ControlsModal onClose={() => setModal('none')} />}

          {(modal === 'missions' || modal === 'wardrobe') && (
            <MissionsModal
              hud={hud}
              cosmetics={cosmetics}
              initialTab={modal === 'wardrobe' ? 'wardrobe' : 'missions'}
              onSelectMission={(id) => {
                engine?.missions.setActiveMission(id);
                engine?.emitHud();
              }}
              onChangeCosmetics={(next) => {
                setCosmetics(next);
                engine?.applyCosmetics(next);
              }}
              onClose={() => setModal('none')}
            />
          )}

          {modal === 'about' && (
            <div
              className="ui-interactive"
              style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(35, 23, 18, 0.62)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 16,
                zIndex: 40,
              }}
            >
              <div className="warm-card pop-in" style={{ maxWidth: 460, padding: 22 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <h2 className="display-font" style={{ margin: 0, fontSize: 26 }}>About CHINTU</h2>
                  <button className="btn-secondary" onClick={() => setModal('none')} style={{ padding: '6px 10px' }}>
                    <X size={18} />
                  </button>
                </div>
                <p style={{ fontSize: 14, lineHeight: 1.55, margin: '0 0 10px' }}>
                  <strong>CHINTU: King of the Streets</strong> is an original open-world comedy
                  sandbox built with Three.js, React, TypeScript, Rapier WASM physics, and Web Audio.
                </p>
                <p style={{ fontSize: 13, lineHeight: 1.5, color: '#5d4037', margin: 0 }}>
                  All 3D models & sound effects are bundled locally under verified CC0 1.0 Public
                  Domain licenses (Quaternius & OpenGameArt) alongside procedural Indian vehicles,
                  props, and Web Audio synthesis.
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function App() {
  return (
    <GameErrorBoundary>
      <AppContent />
    </GameErrorBoundary>
  );
}

export default App;
