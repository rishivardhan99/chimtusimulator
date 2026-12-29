import { Award, BookOpen, HelpCircle, Play, RotateCcw, Settings, Sparkles } from 'lucide-react';
import React from 'react';
import { SaveManager } from '../../game/save/SaveManager';

interface MainMenuProps {
  onPlayNew: () => void;
  onContinue: () => void;
  onOpenSettings: () => void;
  onOpenControls: () => void;
  onOpenMissions: () => void;
  onOpenAbout: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  onPlayNew,
  onContinue,
  onOpenSettings,
  onOpenControls,
  onOpenMissions,
  onOpenAbout,
}) => {
  const hasSave = SaveManager.hasSave();

  return (
    <div
      className="ui-interactive"
      style={{
        position: 'fixed',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        overflowY: 'auto',
        gap: 10,
        padding: 'clamp(10px, 2.5vw, 34px)',
        background:
          'linear-gradient(105deg, rgba(35, 23, 18, 0.78) 0%, rgba(35, 23, 18, 0.35) 52%, rgba(35, 23, 18, 0.12) 100%)',
      }}
    >
      {/* Top badge */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div
          style={{
            background: 'rgba(255, 246, 227, 0.92)',
            border: '2px solid #3e2723',
            borderRadius: 999,
            padding: '6px 16px',
            fontWeight: 800,
            fontSize: 13,
            color: '#3e2723',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <Sparkles size={15} color="#d84315" />
          CHINTUPURAM EDITION • 100% BROWSER 3D SANDBOX
        </div>

        <button
          className="btn-secondary"
          onClick={onOpenAbout}
          style={{ padding: '8px 14px', display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}
        >
          <HelpCircle size={16} /> About
        </button>
      </div>

      {/* Left-aligned Indie Game Hero */}
      <div style={{ maxWidth: 460 }}>
        <div
          style={{
            display: 'inline-block',
            background: '#d84315',
            color: '#fff6e3',
            padding: '4px 14px',
            borderRadius: 10,
            fontWeight: 800,
            fontSize: 13,
            letterSpacing: '0.08em',
            marginBottom: 10,
            border: '2px solid #231712',
          }}
        >
          THE ULTIMATE INDIAN STREET DOG SIMULATOR
        </div>

        <h1
          className="display-font"
          style={{
            margin: 0,
            fontSize: 'clamp(36px, 7.5vw, 84px)',
            lineHeight: 0.95,
            color: '#ffc82c',
            textShadow: '0 5px 0 #3e2723, 0 10px 24px rgba(0,0,0,0.45)',
            letterSpacing: '0.02em',
          }}
        >
          CHINTU
        </h1>
        <p
          className="display-font"
          style={{
            margin: '3px 0 8px',
            fontSize: 'clamp(15px, 2.4vw, 24px)',
            color: '#fff6e3',
            fontWeight: 700,
            textShadow: '0 2px 8px rgba(0,0,0,0.6)',
          }}
        >
          King of the Streets
        </p>

        <p
          style={{
            margin: '0 0 14px',
            color: '#f7ead1',
            fontSize: 'clamp(12px, 1.8vw, 15px)',
            lineHeight: 1.4,
            textShadow: '0 1px 4px rgba(0,0,0,0.75)',
          }}
        >
          Steal tandoori chicken from Babu Broiler, outrun Watchman Ramu, hijack chappals from
          Shanti Colony, and rule Chintupuram.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 11, maxWidth: 320 }}>
          {hasSave && (
            <button
              className="btn-primary"
              onClick={onContinue}
              style={{
                padding: '13px 22px',
                fontSize: 19,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 10,
              }}
            >
              <Play size={20} fill="#231712" /> Continue Street Life
            </button>
          )}

          <button
            className={hasSave ? 'btn-secondary' : 'btn-primary'}
            onClick={onPlayNew}
            style={{
              padding: hasSave ? '11px 18px' : '14px 22px',
              fontSize: hasSave ? 16 : 20,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
            }}
          >
            {hasSave ? <RotateCcw size={17} /> : <Play size={21} fill="#231712" />}
            {hasSave ? 'New Street Run' : 'Unleash Chintu'}
          </button>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginTop: 4 }}>
            <button
              className="btn-secondary"
              onClick={onOpenMissions}
              style={{ padding: '9px 10px', fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
            >
              <Award size={15} /> Street Log
            </button>
            <button
              className="btn-secondary"
              onClick={onOpenControls}
              style={{ padding: '9px 10px', fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
            >
              <BookOpen size={15} /> Controls
            </button>
            <button
              className="btn-secondary"
              onClick={onOpenSettings}
              style={{ padding: '9px 10px', fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
            >
              <Settings size={15} /> Settings
            </button>
          </div>
        </div>
      </div>

      {/* Footer tip */}
      <div style={{ color: '#f7ead1', fontSize: 13, opacity: 0.9 }}>
        Tip: Move/Click mouse for 360° 3D look • Scroll to zoom • <strong>F / L-Click</strong> to Bark • <strong>V / R-Click</strong> for Play Bow!
      </div>
    </div>
  );
};
