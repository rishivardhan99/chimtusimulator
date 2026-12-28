import { BookOpen, Home, Play, RotateCcw, Settings, Shirt } from 'lucide-react';
import React from 'react';

interface PauseMenuProps {
  onResume: () => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  onOpenControls: () => void;
  onOpenWardrobe: () => void;
  onMainMenu: () => void;
}

export const PauseMenu: React.FC<PauseMenuProps> = ({
  onResume,
  onRestart,
  onOpenSettings,
  onOpenControls,
  onOpenWardrobe,
  onMainMenu,
}) => {
  return (
    <div
      className="ui-interactive"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(35, 23, 18, 0.58)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        zIndex: 30,
      }}
    >
      <div className="warm-card pop-in" style={{ width: '100%', maxWidth: 360, padding: 24 }}>
        <h2 className="display-font" style={{ margin: '0 0 6px', fontSize: 30, textAlign: 'center' }}>
          PAUSED
        </h2>
        <p style={{ margin: '0 0 18px', textAlign: 'center', fontSize: 13, color: '#6d4c41' }}>
          Chintu is catching his breath. Progress auto-saved!
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button
            className="btn-primary"
            onClick={onResume}
            style={{ padding: '11px', fontSize: 17, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
          >
            <Play size={18} fill="#231712" /> Resume Chaos
          </button>

          <button
            className="btn-secondary"
            onClick={onOpenWardrobe}
            style={{ padding: '10px', fontSize: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
          >
            <Shirt size={16} /> Chintu Wardrobe
          </button>

          <button
            className="btn-secondary"
            onClick={onOpenSettings}
            style={{ padding: '10px', fontSize: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
          >
            <Settings size={16} /> Settings & Graphics
          </button>

          <button
            className="btn-secondary"
            onClick={onOpenControls}
            style={{ padding: '10px', fontSize: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
          >
            <BookOpen size={16} /> Controls Guide
          </button>

          <button
            className="btn-secondary"
            onClick={onRestart}
            style={{ padding: '10px', fontSize: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
          >
            <RotateCcw size={16} /> Respawn in Colony
          </button>

          <button
            className="btn-secondary"
            onClick={onMainMenu}
            style={{ padding: '10px', fontSize: 14, color: '#b71c1c', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
          >
            <Home size={16} /> Main Menu
          </button>
        </div>
      </div>
    </div>
  );
};
