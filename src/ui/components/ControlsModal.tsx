import { X } from 'lucide-react';
import React from 'react';

export const ControlsModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const keys = [
    ['W / A / S / D', 'Run & Trot in camera direction'],
    ['Mouse Move / Click', 'Free 3D Camera Steering & 360° Look'],
    ['Mouse Wheel', 'Zoom 3D Camera In & Out'],
    ['Left-Click or F', 'Bark! (Scares pigeons, starts Gully Race & jokes with NPCs)'],
    ['Right-Click or V', 'Play Bow / Nudge (Befriend dogs, greet humans & knock balls!)'],
    ['Shift', 'Zoomies Sprint (dash through park & escape chases!)'],
    ['Space', 'Jump over agility hoops, buckets & kerbs'],
    ['E', 'Steal / Raid Trash / Stash Slipper / Befriend Dog / Eat / Dig / Drink'],
    ['X', 'Drop carried food, tiffin, market greens, slipper, or ball'],
    ['T', 'Mark Territory on lampposts, trees & parked scooters'],
    ['Q', 'Sniff! (Reveals glowing food, treasure mounds & hidden items)'],
    ['C', 'Toggle Sneak (tip-toe quietly past Babu & Watchman Ramu)'],
    ['R', 'Howl! (Rally pack dogs, wake sleepers & claim Celebration Podium)'],
    ['U', 'Pack Follow / Stay (bring street dog friends or ask them to wait)'],
    ['Tab / 1–8', 'Action Drawer & Tricks (1 Beg, 2 Nap, 3 Roll, 4 Scratch, 5 Shake, 6 Dig, 7 Sit, 8 Play)'],
    ['Esc', 'Pause & Sound / World Settings'],
  ];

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
      <div className="warm-card pop-in" style={{ width: '100%', maxWidth: 530, maxHeight: '90vh', overflowY: 'auto', padding: 22 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h2 className="display-font" style={{ margin: 0, fontSize: 26 }}>How to Be a Street Legend</h2>
          <button className="btn-secondary" onClick={onClose} style={{ padding: '6px 10px' }}>
            <X size={18} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          {keys.map(([k, desc]) => (
            <div
              key={k}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
                padding: '6px 10px',
                background: 'rgba(255,255,255,0.65)',
                borderRadius: 10,
                border: '1px solid rgba(62,39,35,0.16)',
              }}
            >
              <span
                style={{
                  background: '#ffc82c',
                  border: '1.5px solid #3e2723',
                  borderRadius: 7,
                  padding: '2px 9px',
                  fontWeight: 800,
                  fontSize: 12,
                  whiteSpace: 'nowrap',
                }}
              >
                {k}
              </span>
              <span style={{ fontSize: 12.5, fontWeight: 700, textAlign: 'right' }}>{desc}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
