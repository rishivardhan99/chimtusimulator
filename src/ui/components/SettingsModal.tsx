import { Trash2, X } from 'lucide-react';
import React, { useState } from 'react';
import { GameSettings, GraphicsQuality, TimeOfDay, WeatherMode } from '../../types/game';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onResetSave: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onChange,
  onResetSave,
  onClose,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);

  const update = <K extends keyof GameSettings>(key: K, val: GameSettings[K]) => {
    onChange({ ...settings, [key]: val });
  };

  return (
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
      <div className="warm-card pop-in" style={{ width: '100%', maxWidth: 460, maxHeight: '90vh', overflowY: 'auto', padding: '16px 20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <h2 className="display-font" style={{ margin: 0, fontSize: 24 }}>Settings</h2>
          <button className="btn-secondary" onClick={onClose} style={{ padding: '5px 9px' }}>
            <X size={18} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <SliderRow
            label={`Master Volume (${Math.round(settings.masterVolume * 100)}%)`}
            value={settings.masterVolume}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => update('masterVolume', v)}
          />
          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13.5, fontWeight: 800 }}>
            <span>Background Soundtrack</span>
            <input
              type="checkbox"
              checked={settings.musicEnabled}
              onChange={(e) => update('musicEnabled', e.target.checked)}
              style={{ width: 20, height: 20, accentColor: '#f2a900' }}
            />
          </label>
          {settings.musicEnabled && (
            <SliderRow
              label={`Music Volume (${Math.round(settings.musicVolume * 100)}%)`}
              value={settings.musicVolume}
              min={0}
              max={1}
              step={0.01}
              onChange={(v) => update('musicVolume', v)}
            />
          )}
          <SliderRow
            label={`Street Ambience (${Math.round(settings.ambientVolume * 100)}%)`}
            value={settings.ambientVolume}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => update('ambientVolume', v)}
          />
          <SliderRow
            label={`Sound Effects (${Math.round(settings.sfxVolume * 100)}%)`}
            value={settings.sfxVolume}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => update('sfxVolume', v)}
          />
          <SliderRow
            label={`Reaction Cue Volume (${Math.round(settings.dialogueVolume * 100)}%)`}
            value={settings.dialogueVolume}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => update('dialogueVolume', v)}
          />
          <SliderRow
            label={`Camera Sensitivity (${settings.cameraSensitivity.toFixed(1)}x)`}
            value={settings.cameraSensitivity}
            min={0.4}
            max={2.2}
            step={0.1}
            onChange={(v) => update('cameraSensitivity', v)}
          />

          <div>
            <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 6 }}>Graphics Quality</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
              {(['low', 'medium', 'high'] as GraphicsQuality[]).map((q) => (
                <button
                  key={q}
                  className={settings.graphicsQuality === q ? 'btn-primary' : 'btn-secondary'}
                  onClick={() => update('graphicsQuality', q)}
                  style={{ padding: '8px', textTransform: 'capitalize', fontSize: 13 }}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 6 }}>Day &amp; Night Time</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6 }}>
              {(['auto', 'morning', 'afternoon', 'evening', 'night'] as ('auto' | TimeOfDay)[]).map((t) => (
                <button
                  key={t}
                  className={settings.timeMode === t ? 'btn-primary' : 'btn-secondary'}
                  onClick={() => update('timeMode', t)}
                  style={{ padding: '7px 4px', textTransform: 'capitalize', fontSize: 11.5 }}
                >
                  {t === 'afternoon' ? 'Noon' : t}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 6 }}>Weather</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
              {(['auto', 'sunny', 'monsoon'] as ('auto' | WeatherMode)[]).map((w) => (
                <button
                  key={w}
                  className={settings.weatherMode === w ? 'btn-primary' : 'btn-secondary'}
                  onClick={() => update('weatherMode', w)}
                  style={{ padding: '8px', textTransform: 'capitalize', fontSize: 13 }}
                >
                  {w}
                </button>
              ))}
            </div>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 14, fontWeight: 800 }}>
            <span>Comedy Screen Shake</span>
            <input
              type="checkbox"
              checked={settings.screenShake}
              onChange={(e) => update('screenShake', e.target.checked)}
              style={{ width: 20, height: 20, accentColor: '#f2a900' }}
            />
          </label>

          <hr style={{ border: 'none', borderTop: '1.5px solid rgba(62,39,35,0.18)', margin: '4px 0' }} />

          {!confirmReset ? (
            <button
              className="btn-secondary"
              onClick={() => setConfirmReset(true)}
              style={{ padding: '9px 12px', color: '#b71c1c', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: 13 }}
            >
              <Trash2 size={15} /> Reset Saved Street Progress
            </button>
          ) : (
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                className="btn-secondary"
                onClick={() => setConfirmReset(false)}
                style={{ flex: 1, padding: 9, fontSize: 13 }}
              >
                Cancel
              </button>
              <button
                className="btn-primary"
                onClick={() => {
                  onResetSave();
                  setConfirmReset(false);
                  onClose();
                }}
                style={{ flex: 1, padding: 9, fontSize: 13, background: '#e53935', color: '#fff' }}
              >
                Confirm Reset
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const SliderRow: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}> = ({ label, value, min, max, step, onChange }) => (
  <div>
    <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 4 }}>{label}</div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      style={{ width: '100%', accentColor: '#f2a900' }}
    />
  </div>
);
