import { ArrowUp, Hand, HeartHandshake, Smile, Sparkles, Volume2, X } from 'lucide-react';
import React, { useMemo, useRef, useState } from 'react';
import { DogEmote } from '../../types/game';

interface MobileControlsProps {
  onMove: (x: number, z: number, sprint: boolean) => void;
  onLook: (dx: number, dy: number) => void;
  onAction: (
    action:
      | 'jump'
      | 'interact'
      | 'drop'
      | 'bark'
      | 'play'
      | 'mark'
      | 'howl'
      | 'sniff'
      | 'sneak'
      | 'unfollow'
  ) => void;
  onEmote: (emote: DogEmote) => void;
  hasCarried: boolean;
  isSneaking: boolean;
  interactPrompt: string | null;
  packCount: number;
  followingCount: number;
}

export const MobileControls: React.FC<MobileControlsProps> = ({
  onMove,
  onLook,
  onAction,
  onEmote,
  hasCarried,
  isSneaking,
  interactPrompt,
  packCount,
  followingCount,
}) => {
  const [isSprinting, setIsSprinting] = useState(false);
  const [emoteMenuOpen, setEmoteMenuOpen] = useState(false);

  const knobRef = useRef<HTMLDivElement | null>(null);
  const sprintRef = useRef(false);
  const joyTouchId = useRef<number | null>(null);
  const joyCenter = useRef({ x: 0, y: 0 });
  const lookTouchId = useRef<number | null>(null);
  const lastLook = useRef({ x: 0, y: 0 });
  const lastTouchFire = useRef(0);

  const fireInstant = (
    act:
      | 'jump'
      | 'interact'
      | 'drop'
      | 'bark'
      | 'play'
      | 'mark'
      | 'howl'
      | 'sniff'
      | 'sneak'
      | 'unfollow',
    fromTouch: boolean
  ) => {
    const now = performance.now();
    if (fromTouch) {
      lastTouchFire.current = now;
      onAction(act);
    } else if (now - lastTouchFire.current > 400) {
      onAction(act);
    }
  };

  const handleJoyStart = (e: React.TouchEvent) => {
    e.stopPropagation();
    const t = e.changedTouches[0];
    if (!t) return;
    joyTouchId.current = t.identifier;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    joyCenter.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    if (knobRef.current) knobRef.current.style.transition = 'none';
  };

  const handleJoyMove = (e: React.TouchEvent) => {
    e.stopPropagation();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === joyTouchId.current) {
        const dx = t.clientX - joyCenter.current.x;
        const dy = t.clientY - joyCenter.current.y;
        const maxR = 44;
        const dist = Math.hypot(dx, dy);
        const clamped = Math.min(maxR, dist);
        const nx = dist > 0.1 ? (dx / dist) * (clamped / maxR) : 0;
        const ny = dist > 0.1 ? (dy / dist) * (clamped / maxR) : 0;
        const sprinting = dist > maxR * 0.84;
        // Direct DOM update avoids 120Hz React re-renders during touch drag!
        if (knobRef.current) {
          knobRef.current.style.transform = `translate3d(${(nx * maxR).toFixed(1)}px, ${(ny * maxR).toFixed(1)}px, 0)`;
        }
        if (sprintRef.current !== sprinting) {
          sprintRef.current = sprinting;
          setIsSprinting(sprinting);
        }
        onMove(nx, ny, sprinting);
      }
    }
  };

  const handleJoyEnd = () => {
    joyTouchId.current = null;
    if (knobRef.current) {
      knobRef.current.style.transition = 'transform 0.12s ease';
      knobRef.current.style.transform = 'translate3d(0px, 0px, 0)';
    }
    if (sprintRef.current) {
      sprintRef.current = false;
      setIsSprinting(false);
    }
    onMove(0, 0, false);
  };

  const handleLookStart = (e: React.TouchEvent) => {
    const t = e.changedTouches[0];
    if (!t) return;
    lookTouchId.current = t.identifier;
    lastLook.current = { x: t.clientX, y: t.clientY };
  };

  const handleLookMove = (e: React.TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === lookTouchId.current) {
        onLook((t.clientX - lastLook.current.x) * 1.65, (t.clientY - lastLook.current.y) * 1.65);
        lastLook.current = { x: t.clientX, y: t.clientY };
      }
    }
  };

  const actLabel = useMemo(() => {
    if (!interactPrompt) return 'ACT';
    const low = interactPrompt.toLowerCase();
    if (low.includes('befriend')) return 'FRIEND';
    if (low.includes('hide')) return 'HIDE';
    if (low.includes('steal') || low.includes('snatch')) return 'STEAL';
    if (low.includes('eat')) return 'EAT';
    if (low.includes('raid')) return 'RAID';
    if (low.includes('dig')) return 'DIG';
    if (low.includes('drink')) return 'DRINK';
    if (low.includes('pick')) return 'GRAB';
    return 'ACT';
  }, [interactPrompt]);

  const emotes: { id: DogEmote; emoji: string; label: string }[] = [
    { id: 'beg', emoji: '🙏', label: 'Beg' },
    { id: 'sleep', emoji: '😴', label: 'Nap' },
    { id: 'sit', emoji: '🪑', label: 'Sit' },
    { id: 'play', emoji: '🐾', label: 'Play' },
    { id: 'roll', emoji: '🔄', label: 'Roll' },
    { id: 'scratch', emoji: '🦴', label: 'Scratch' },
    { id: 'shake', emoji: '💦', label: 'Shake' },
    { id: 'dig', emoji: '🕳️', label: 'Dig' },
  ];

  const circleBtn: React.CSSProperties = {
    borderRadius: '50%',
    border: '2.5px solid #231712',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
    fontWeight: 800,
    color: '#231712',
    boxShadow: '0 4px 12px rgba(0,0,0,0.34)',
    touchAction: 'manipulation',
  };

  return (
    <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 14 }}>
      {/* Free-look Touch Swipe Zone (right 62% of screen, behind buttons) */}
      <div
        className="ui-interactive"
        onTouchStart={handleLookStart}
        onTouchMove={handleLookMove}
        style={{
          position: 'fixed',
          top: 0,
          right: 0,
          bottom: 0,
          left: '38%',
          zIndex: 11,
          touchAction: 'none',
        }}
      />

      {/* Bottom-Left: Classic GTA / Free Fire Virtual Joystick */}
      <div
        className="ui-interactive"
        onTouchStart={handleJoyStart}
        onTouchMove={handleJoyMove}
        onTouchEnd={handleJoyEnd}
        onTouchCancel={handleJoyEnd}
        style={{
          position: 'fixed',
          left: 22,
          bottom: 20,
          width: 114,
          height: 114,
          borderRadius: '50%',
          background: 'rgba(255, 246, 227, 0.24)',
          border: `2.5px solid ${isSprinting ? '#ffc82c' : 'rgba(255, 246, 227, 0.55)'}`,
          boxShadow: isSprinting ? '0 0 18px rgba(255, 200, 44, 0.55)' : '0 4px 16px rgba(0,0,0,0.28)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 15,
          touchAction: 'none',
        }}
      >
        <div
          ref={knobRef}
          style={{
            width: 48,
            height: 48,
            borderRadius: '50%',
            background: isSprinting ? '#ff9800' : '#ffc82c',
            border: '2.5px solid #231712',
            boxShadow: '0 3px 8px rgba(0,0,0,0.35)',
            transform: 'translate3d(0px, 0px, 0)',
          }}
        />
        {isSprinting && (
          <span
            style={{
              position: 'absolute',
              top: -16,
              fontSize: 9,
              fontWeight: 900,
              color: '#ffc82c',
              letterSpacing: '0.06em',
              textShadow: '0 1px 3px #000',
            }}
          >
            SPRINT
          </span>
        )}
      </div>

      {/* Free Fire Style Emote / Actions Toggle Button (Beside Top-Right Map) */}
      <button
        className="ui-interactive"
        onClick={() => setEmoteMenuOpen((v) => !v)}
        aria-label="Actions and Emotes"
        style={{
          ...circleBtn,
          position: 'fixed',
          top: 12,
          right: 126,
          width: 44,
          height: 44,
          background: emoteMenuOpen ? '#ffc82c' : 'rgba(255, 246, 227, 0.92)',
          zIndex: 26,
        }}
      >
        {emoteMenuOpen ? <X size={18} /> : <Smile size={18} color="#bf360c" />}
        <span style={{ fontSize: 7.5, lineHeight: 1 }}>{emoteMenuOpen ? 'CLOSE' : 'EMOTES'}</span>
      </button>

      {/* Pop-Out Free Fire Style Emote + Street Skills Wheel Drawer */}
      {emoteMenuOpen && (
        <>
          <div
            className="ui-interactive"
            onClick={() => setEmoteMenuOpen(false)}
            style={{ position: 'fixed', inset: 0, zIndex: 24, background: 'rgba(18, 10, 7, 0.25)' }}
          />
          <div
            className="warm-card ui-interactive pop-in"
            style={{
              position: 'fixed',
              top: 62,
              right: 124,
              width: 224,
              padding: 10,
              zIndex: 27,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <div style={{ fontSize: 10, fontWeight: 900, color: '#bf360c', letterSpacing: '0.06em', display: 'flex', alignItems: 'center', gap: 4 }}>
              <Sparkles size={12} /> FREE FIRE EMOTES
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
              {emotes.map((em) => (
                <button
                  key={em.id}
                  className="btn-secondary"
                  onClick={() => {
                    onEmote(em.id);
                    setEmoteMenuOpen(false);
                  }}
                  style={{
                    padding: '6px 4px',
                    fontSize: 10.5,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 1,
                  }}
                >
                  <span style={{ fontSize: 15, lineHeight: 1.1 }}>{em.emoji}</span>
                  <span>{em.label}</span>
                </button>
              ))}
            </div>

            <div style={{ fontSize: 10, fontWeight: 900, color: '#3e2723', letterSpacing: '0.06em', marginTop: 2 }}>
              EXTRA STREET ACTIONS
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 6 }}>
              <button
                className="btn-secondary"
                onClick={() => {
                  onAction('sniff');
                  setEmoteMenuOpen(false);
                }}
                style={{ padding: '6px 4px', fontSize: 10.5 }}
              >
                👃 Sniff
              </button>
              <button
                className="btn-secondary"
                onClick={() => {
                  onAction('sneak');
                  setEmoteMenuOpen(false);
                }}
                style={{
                  padding: '6px 4px',
                  fontSize: 10.5,
                  background: isSneaking ? '#c8e6c9' : undefined,
                  borderColor: isSneaking ? '#2e7d32' : undefined,
                }}
              >
                🥷 {isSneaking ? 'Sneak: ON' : 'Sneak'}
              </button>
              <button
                className="btn-secondary"
                onClick={() => {
                  onAction('mark');
                  setEmoteMenuOpen(false);
                }}
                style={{ padding: '6px 4px', fontSize: 10.5 }}
              >
                🚩 Mark Turf
              </button>
              <button
                className="btn-secondary"
                onClick={() => {
                  onAction('howl');
                  setEmoteMenuOpen(false);
                }}
                style={{ padding: '6px 4px', fontSize: 10.5 }}
              >
                🐺 Howl
              </button>
              {packCount > 0 && (
                <button
                  className="btn-secondary"
                  onClick={() => {
                    onAction('unfollow');
                    setEmoteMenuOpen(false);
                  }}
                  style={{ padding: '6px 4px', fontSize: 10.5, gridColumn: 'span 2' }}
                >
                  {followingCount > 0 ? '🐕 Unfollow Pack' : '🐕 Call Pack Back'}
                </button>
              )}
            </div>
          </div>
        </>
      )}

      {/* Bottom-Right: Clean GTA/Free Fire Thumb Cluster (ONLY Essential Core Buttons!) */}
      <div
        className="ui-interactive"
        style={{
          position: 'fixed',
          right: 18,
          bottom: 18,
          width: 170,
          height: 144,
          zIndex: 15,
          pointerEvents: 'none',
        }}
      >
        {/* Main Primary PLAY BOW Button */}
        <button
          onTouchStart={(e) => {
            e.stopPropagation();
            fireInstant('play', true);
          }}
          onClick={() => fireInstant('play', false)}
          style={{
            ...circleBtn,
            pointerEvents: 'auto',
            position: 'absolute',
            right: 0,
            bottom: 0,
            width: 68,
            height: 68,
            background: 'linear-gradient(160deg, #66bb6a, #2e7d32)',
            color: '#fff6e3',
            fontSize: 10,
          }}
        >
          <HeartHandshake size={22} />
          <span>PLAY</span>
        </button>

        {/* BARK Button */}
        <button
          onTouchStart={(e) => {
            e.stopPropagation();
            fireInstant('bark', true);
          }}
          onClick={() => fireInstant('bark', false)}
          style={{
            ...circleBtn,
            pointerEvents: 'auto',
            position: 'absolute',
            right: 80,
            bottom: 6,
            width: 56,
            height: 56,
            background: 'linear-gradient(180deg, #ffc82c, #f2a900)',
            fontSize: 9.5,
          }}
        >
          <Volume2 size={19} />
          <span>BARK</span>
        </button>

        {/* Contextual E ACTION Button */}
        <button
          onTouchStart={(e) => {
            e.stopPropagation();
            fireInstant('interact', true);
          }}
          onClick={() => fireInstant('interact', false)}
          style={{
            ...circleBtn,
            pointerEvents: 'auto',
            position: 'absolute',
            right: 72,
            bottom: 72,
            width: 56,
            height: 56,
            background: interactPrompt
              ? 'linear-gradient(180deg, #ffb74d, #f57c00)'
              : 'rgba(255, 246, 227, 0.9)',
            fontSize: 9,
            boxShadow: interactPrompt
              ? '0 0 14px rgba(255, 167, 38, 0.75), 0 4px 10px rgba(0,0,0,0.35)'
              : circleBtn.boxShadow,
          }}
        >
          <Hand size={18} />
          <span>{actLabel}</span>
        </button>

        {/* JUMP Button */}
        <button
          onTouchStart={(e) => {
            e.stopPropagation();
            fireInstant('jump', true);
          }}
          onClick={() => fireInstant('jump', false)}
          style={{
            ...circleBtn,
            pointerEvents: 'auto',
            position: 'absolute',
            right: 6,
            bottom: 78,
            width: 48,
            height: 48,
            background: 'rgba(255, 246, 227, 0.92)',
            fontSize: 8.5,
          }}
        >
          <ArrowUp size={17} />
          <span>JUMP</span>
        </button>

        {/* Contextual DROP Button (Only shown when Chintu is holding an item!) */}
        {hasCarried && (
          <button
            onTouchStart={(e) => {
              e.stopPropagation();
              fireInstant('drop', true);
            }}
            onClick={() => fireInstant('drop', false)}
            style={{
              ...circleBtn,
              pointerEvents: 'auto',
              position: 'absolute',
              right: 142,
              bottom: 12,
              width: 44,
              height: 44,
              background: '#fff6e3',
              fontSize: 8.5,
            }}
          >
            DROP
          </button>
        )}
      </div>
    </div>
  );
};
