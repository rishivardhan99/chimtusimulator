import { Award, Flag, Pause, Shirt, Sparkles } from 'lucide-react';
import React from 'react';
import { MISSIONS } from '../../data/missions';
import { DogEmote, GameHudSnapshot } from '../../types/game';
import { Minimap } from './Minimap';

interface GameHUDProps {
  hud: GameHudSnapshot;
  isMobile?: boolean;
  showActionWheel: boolean;
  onToggleWheel: () => void;
  onPause: () => void;
  onOpenMissions: () => void;
  onOpenWardrobe: () => void;
  onEmote: (emote: DogEmote) => void;
  onAction: (action: 'interact' | 'drop' | 'play' | 'mark' | 'howl' | 'bark' | 'sniff' | 'unfollow') => void;
  onSkipStory?: () => void;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  isMobile = false,
  showActionWheel,
  onToggleWheel,
  onPause,
  onOpenMissions,
  onOpenWardrobe,
  onEmote,
  onAction,
  onSkipStory,
}) => {
  const activeMission = MISSIONS.find((m) => m.id === hud.activeMissionId);
  const activeProg = activeMission ? hud.missions[activeMission.id] : null;
  const completedCount = Object.values(hud.missions).filter((m) => m.completed).length;

  const triggerContextAction = (act: string) => {
    if (act === 'interact' || act === 'drop' || act === 'play' || act === 'mark' || act === 'howl' || act === 'bark' || act === 'sniff' || act === 'unfollow') {
      onAction(act);
    } else if (act === 'beg' || act === 'sleep' || act === 'roll' || act === 'scratch' || act === 'shake' || act === 'dig' || act === 'sit') {
      onEmote(act as DogEmote);
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none' }}>
      {/* Subtle Startle Vignette */}
      {hud.damageFlash > 0.05 && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            boxShadow: `inset 0 0 80px rgba(255, 138, 0, ${Math.min(0.65, hud.damageFlash)})`,
            pointerEvents: 'none',
            zIndex: 5,
          }}
        />
      )}

      {/* Close Active Speech Bubbles (max 2, unobtrusive) */}
      {hud.speechBubbles.map((b) => (
        <div
          key={b.id}
          style={{
            position: 'fixed',
            left: b.screenX,
            top: b.screenY,
            transform: 'translate(-50%, -100%)',
            maxWidth: 225,
            padding: '5px 10px',
            borderRadius: 11,
            fontSize: 12,
            fontWeight: 700,
            background:
              b.tone === 'angry'
                ? '#ffebee'
                : b.tone === 'friendly'
                ? '#e8f5e9'
                : b.tone === 'curious'
                ? '#e3f2fd'
                : '#fff6e3',
            color: b.tone === 'angry' ? '#b71c1c' : '#231712',
            border: `2px solid ${b.tone === 'angry' ? '#c62828' : '#3e2723'}`,
            boxShadow: '0 4px 10px rgba(0,0,0,0.22)',
            textAlign: 'center',
            pointerEvents: 'none',
            zIndex: 12,
          }}
        >
          <div style={{ fontSize: 10, opacity: 0.72, textTransform: 'uppercase' }}>{b.speaker}</div>
          <div>{b.text}</div>
        </div>
      ))}

      {/* Top-Center: GTA-Style Banner for Story/Mission/Comedy Moments */}
      {hud.banner && (
        <div
          key={hud.banner.id}
          className="warm-card pop-in"
          style={{
            position: 'fixed',
            top: 14,
            left: '50%',
            transform: 'translateX(-50%)',
            padding: '10px 20px',
            textAlign: 'center',
            maxWidth: 430,
            borderColor: hud.banner.kind === 'comedy' ? '#2e7d32' : '#f2a900',
            zIndex: 16,
          }}
        >
          <div
            className="display-font"
            style={{
              fontSize: 16,
              fontWeight: 800,
              color: hud.banner.kind === 'comedy' ? '#1b5e20' : '#bf360c',
            }}
          >
            {hud.banner.title}
          </div>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#231712' }}>{hud.banner.body}</div>
        </div>
      )}

      {/* Active Reaction Chain Caption or Live Race Banner */}
      {hud.raceStatus && (
        <div
          className="warm-card pop-in"
          style={{
            position: 'fixed',
            top: hud.banner ? 82 : 14,
            left: '50%',
            transform: 'translateX(-50%)',
            padding: '7px 16px',
            background: '#e8f5e9',
            borderColor: '#2e7d32',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            fontSize: 12,
            fontWeight: 800,
            zIndex: 15,
          }}
        >
          <Flag size={15} color="#2e7d32" />
          <span>Checkpoint {hud.raceStatus.checkpoint}/{hud.raceStatus.totalCheckpoints}</span>
          <span>• {hud.raceStatus.elapsedSec.toFixed(1)}s</span>
          <span style={{ color: '#bf360c' }}>{hud.raceStatus.rivalPlaceText}</span>
        </div>
      )}

      {/* Top-Left: Menu Buttons + Active Chase Pill + Pack/Cat Status */}
      <div
        style={{
          position: 'fixed',
          top: isMobile ? 10 : 12,
          left: isMobile ? 12 : 14,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          gap: 6,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <div className="ui-interactive" style={{ display: 'flex', gap: 5 }}>
            <button
              className="btn-secondary"
              onClick={onPause}
              title="Pause (Esc)"
              style={{ padding: isMobile ? '5px 8px' : '7px 10px', display: 'flex', alignItems: 'center' }}
            >
              <Pause size={14} />
            </button>
            <button
              className="btn-secondary"
              onClick={onOpenMissions}
              title="Story, Activities & Trophies"
              style={{ padding: isMobile ? '5px 8px' : '7px 10px', display: 'flex', alignItems: 'center', gap: 4, fontSize: 11.5 }}
            >
              <Award size={14} /> {completedCount}/{MISSIONS.length}
            </button>
            <button
              className="btn-secondary"
              onClick={onOpenWardrobe}
              title="Wardrobe & Poses"
              style={{ padding: isMobile ? '5px 8px' : '7px 10px', display: 'flex', alignItems: 'center' }}
            >
              <Shirt size={14} />
            </button>
          </div>

          {hud.activeChaseCount > 0 && (
            <div
              className="pop-in wanted-blinking"
              style={{
                background: 'rgba(198, 40, 40, 0.92)',
                border: '2px solid #231712',
                borderRadius: 999,
                padding: '4px 10px',
                color: '#fff6e3',
                fontSize: 11,
                fontWeight: 800,
              }}
            >
              🏃 Escaping {hud.chasedByName ?? 'Local'}!
            </div>
          )}

          {!isMobile && hud.packCount > 0 && (
            <button
              className="warm-card ui-interactive"
              onClick={() => onAction('unfollow')}
              title={
                hud.followingCount > 0
                  ? 'Tell following dogs to wait (U)'
                  : 'Call your Street Pack dogs to follow (U)'
              }
              style={{
                padding: '4px 10px',
                borderRadius: 999,
                fontSize: 11,
                fontWeight: 800,
                cursor: 'pointer',
                color: hud.followingCount > 0 ? '#2e7d32' : '#6d4c41',
                borderColor: hud.followingCount > 0 ? '#2e7d32' : '#8d6e63',
              }}
            >
              {hud.followingCount > 0
                ? `Pack: ${hud.followingCount} • U Stay`
                : `Pack (${hud.packCount}) • U Follow`}
            </button>
          )}

          {hud.catBefriended && !isMobile && (
            <span
              className="warm-card"
              style={{
                padding: '4px 9px',
                borderRadius: 999,
                fontSize: 10.5,
                fontWeight: 800,
                color: '#ef6c00',
              }}
            >
              🐈 Cat-Approved
            </span>
          )}
        </div>

        {/* Mobile GTA Top-Left Compact Vitals + 1-line Objective */}
        {isMobile && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5, alignItems: 'flex-start' }}>
            <div
              className="warm-card"
              style={{
                padding: '6px 9px',
                width: 172,
                borderRadius: 12,
                display: 'flex',
                flexDirection: 'column',
                gap: 3.5,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="display-font" style={{ fontSize: 11.5, fontWeight: 800, color: '#3e2723' }}>
                  {hud.rankTitle}
                </span>
                <span style={{ fontSize: 10, fontWeight: 800, color: '#bf360c' }}>
                  ★{hud.reputation}
                </span>
              </div>
              <VitalBar label="FOOD" value={hud.hunger} color="#ef6c00" compact />
              <VitalBar label="RUN" value={hud.stamina} color="#f2a900" compact />
            </div>

            {activeMission && activeProg && (
              <button
                className="warm-card ui-interactive"
                onClick={onOpenMissions}
                style={{
                  padding: '4px 9px',
                  maxWidth: 196,
                  borderRadius: 10,
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                <div style={{ fontSize: 9, fontWeight: 900, color: '#bf360c' }}>
                  CHAPTER {hud.storyChapter <= 10 ? hud.storyChapter : 'BONUS'} ({activeProg.progress}/{activeProg.target})
                </div>
                <div className="display-font" style={{ fontSize: 11.5, fontWeight: 800, color: '#231712', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {activeMission.title}
                </div>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Top-Right: Mobile = GTA Circular Minimap | Desktop = Vitals & Objective */}
      {isMobile ? (
        <div style={{ position: 'fixed', top: 10, right: 12, zIndex: 13 }}>
          <Minimap
            playerPos={hud.playerPos}
            cameraYaw={hud.cameraYaw}
            blips={hud.minimapBlips}
            areaName={hud.areaName}
            size={96}
          />
        </div>
      ) : (
        <>
          <div
            style={{
              position: 'fixed',
              top: 12,
              right: 14,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-end',
              gap: 8,
            }}
          >
            <div
              className="warm-card"
              style={{
                padding: '9px 13px',
                minWidth: 222,
                display: 'flex',
                flexDirection: 'column',
                gap: 5,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="display-font" style={{ fontSize: 14, fontWeight: 800, color: '#3e2723' }}>
                  {hud.rankTitle}
                </span>
                <span style={{ fontSize: 11, fontWeight: 800, color: '#bf360c' }}>
                  ★ {hud.reputation} REP
                </span>
              </div>

              <VitalBar label="BELLY" value={hud.hunger} color="#ef6c00" />
              <VitalBar label="STAMINA" value={hud.stamina} color="#f2a900" />
              {(hud.isWet || hud.isDirty) && (
                <div style={{ fontSize: 10, fontWeight: 800, color: hud.isDirty ? '#5d4037' : '#0277bd' }}>
                  {hud.isDirty ? '🟤 Muddy Coat (Splash + Shake 5)' : '💦 Wet Fur (Shake 5!)'}
                </div>
              )}
            </div>

            {activeMission && activeProg && (
              <button
                className="warm-card ui-interactive"
                onClick={onOpenMissions}
                style={{
                  padding: '8px 12px',
                  maxWidth: 255,
                  textAlign: 'right',
                  cursor: 'pointer',
                }}
              >
                <div style={{ fontSize: 10, fontWeight: 800, color: '#bf360c', letterSpacing: '0.05em' }}>
                  OBJECTIVE ({activeProg.progress}/{activeProg.target})
                </div>
                <div className="display-font" style={{ fontSize: 13.5, fontWeight: 800, color: '#231712' }}>
                  {activeMission.title}
                </div>
                <div style={{ fontSize: 11, color: '#5d4037', lineHeight: 1.35 }}>
                  {activeMission.objectiveText}
                </div>
              </button>
            )}
          </div>

          <div style={{ position: 'fixed', bottom: 14, left: 16 }}>
            <Minimap
              playerPos={hud.playerPos}
              cameraYaw={hud.cameraYaw}
              blips={hud.minimapBlips}
              areaName={hud.areaName}
            />
          </div>
        </>
      )}

      {/* Cinema Story Card Overlay */}
      {hud.storyScene && (
        <>
          <div
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              height: 44,
              background: 'linear-gradient(180deg, rgba(20,12,9,0.86), rgba(20,12,9,0))',
              pointerEvents: 'none',
              zIndex: 19,
            }}
          />
          <div
            className="warm-card ui-interactive pop-in"
            style={{
              position: 'fixed',
              bottom: isMobile ? 10 : 22,
              left: '50%',
              transform: 'translateX(-50%)',
              width: isMobile ? 'min(88vw, 480px)' : 'min(92vw, 560px)',
              padding: isMobile ? '10px 14px' : '14px 18px',
              borderColor: '#f2a900',
              zIndex: 22,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <span style={{ fontSize: 11, fontWeight: 800, color: '#bf360c', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                {hud.storyScene.title}
              </span>
              <button
                className="btn-secondary"
                onClick={() => onSkipStory?.()}
                style={{ padding: '3px 10px', fontSize: 11 }}
              >
                Skip [Space]
              </button>
            </div>
            <div style={{ fontSize: 12, fontWeight: 800, color: '#2e7d32', marginBottom: 3 }}>
              {hud.storyScene.speaker}
            </div>
            <div style={{ fontSize: 14, fontWeight: 700, color: '#231712', lineHeight: 1.4 }}>
              {hud.storyScene.line}
            </div>
          </div>
        </>
      )}

      {/* Bottom-Center: Dialogue Subtitles + Contextual Prompts */}
      {!hud.storyScene && (
        <div
          style={{
            position: 'fixed',
            bottom: isMobile ? 8 : 16,
            left: '50%',
            transform: 'translateX(-50%)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: isMobile ? 4 : 7,
            maxWidth: isMobile ? '42vw' : '54vw',
          }}
        >
          {hud.activeChainCaption && !isMobile && (
            <div
              className="pop-in"
              style={{
                background: 'rgba(46, 125, 50, 0.9)',
                color: '#fff6e3',
                padding: '4px 12px',
                borderRadius: 999,
                fontSize: 11.5,
                fontWeight: 800,
              }}
            >
              📰 {hud.activeChainCaption}
            </div>
          )}

          {hud.subtitle && (
            <div
              className="pop-in"
              style={{
                background: 'rgba(28, 18, 14, 0.9)',
                color: '#fff6e3',
                padding: '7px 15px',
                borderRadius: 11,
                fontSize: isMobile ? 11.5 : 13,
                fontWeight: 700,
                textAlign: 'center',
                border: '1.5px solid rgba(255,200,44,0.55)',
              }}
            >
              <span style={{ color: '#ffc82c', fontWeight: 900, marginRight: 6 }}>
                {hud.subtitle.speaker}:
              </span>
              {hud.subtitle.text}
            </div>
          )}

          {(hud.interactPrompt || hud.secondaryPrompt) && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
              {hud.interactPrompt && (
                <div
                  className="pop-in"
                  style={{
                    background: '#ffc82c',
                    color: '#231712',
                    border: '2px solid #3e2723',
                    borderRadius: 999,
                    padding: '6px 16px',
                    fontWeight: 800,
                    fontSize: 13,
                    boxShadow: '0 4px 0 #3e2723',
                  }}
                >
                  {hud.interactPrompt}
                </div>
              )}
              {hud.secondaryPrompt && (
                <div
                  className="warm-card"
                  style={{ padding: '6px 13px', fontSize: 12, fontWeight: 800, borderRadius: 999 }}
                >
                  {hud.secondaryPrompt}
                </div>
              )}
            </div>
          )}

          {/* Contextual Secondary Action Chips on Desktop */}
          {!isMobile && hud.contextActions.length > 0 && !showActionWheel && (
            <div className="ui-interactive" style={{ display: 'flex', gap: 5, flexWrap: 'wrap', justifyContent: 'center' }}>
              {hud.contextActions.map((ca) => (
                <button
                  key={`${ca.action}_${ca.label}`}
                  className="btn-secondary"
                  onClick={() => triggerContextAction(ca.action)}
                  style={{ padding: '3px 9px', fontSize: 10.5 }}
                >
                  {ca.label}
                </button>
              ))}
            </div>
          )}

          {hud.isSniffing && (
            <div
              style={{
                background: 'rgba(255, 200, 44, 0.92)',
                borderRadius: 999,
                padding: '3px 12px',
                fontSize: 11,
                fontWeight: 800,
                border: '1.5px solid #3e2723',
                display: 'flex',
                alignItems: 'center',
                gap: 5,
              }}
            >
              <Sparkles size={12} /> Sniff Mode: Glowing rings mark snacks, tiffins & clues
            </div>
          )}

          {/* Expandable Action Drawer (Tab / Button) */}
          {showActionWheel && (
            <div
              className="warm-card ui-interactive pop-in"
              style={{
                padding: '8px 12px',
                display: 'flex',
                gap: 6,
                flexWrap: 'wrap',
                justifyContent: 'center',
              }}
            >
              {(
                [
                  ['beg', '1 Beg'],
                  ['sleep', '2 Nap'],
                  ['roll', '3 Roll'],
                  ['scratch', '4 Scratch'],
                  ['shake', '5 Shake'],
                  ['dig', '6 Dig'],
                  ['sit', '7 Sit'],
                  ['play', '8 Play'],
                ] as [DogEmote, string][]
              ).map(([em, label]) => (
                <button
                  key={em}
                  className="btn-secondary"
                  onClick={() => onEmote(em)}
                  style={{ padding: '4px 9px', fontSize: 11 }}
                >
                  {label}
                </button>
              ))}
              <button className="btn-secondary" onClick={() => onAction('bark')} style={{ padding: '4px 9px', fontSize: 11 }}>
                F Bark
              </button>
              <button className="btn-secondary" onClick={() => onAction('play')} style={{ padding: '4px 9px', fontSize: 11 }}>
                V Play Bow
              </button>
              <button className="btn-secondary" onClick={() => onAction('mark')} style={{ padding: '4px 9px', fontSize: 11 }}>
                T Mark Turf
              </button>
              <button className="btn-secondary" onClick={() => onAction('howl')} style={{ padding: '4px 9px', fontSize: 11 }}>
                R Howl
              </button>
              {hud.packCount > 0 && (
                <button className="btn-secondary" onClick={() => onAction('unfollow')} style={{ padding: '4px 9px', fontSize: 11 }}>
                  {hud.followingCount > 0 ? 'U Unfollow Pack' : 'U Call Pack'}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Desktop Bottom-Right Bark & Actions + FPS */}
      {!isMobile && (
        <div
          style={{
            position: 'fixed',
            bottom: 12,
            right: 14,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <button
            className="btn-primary ui-interactive"
            onClick={() => onAction('bark')}
            title="Bark (F or Left-Click)"
            style={{ padding: '5px 12px', fontSize: 12 }}
          >
            Bark (F)
          </button>
          <button
            className="btn-secondary ui-interactive"
            onClick={onToggleWheel}
            style={{ padding: '5px 11px', fontSize: 11 }}
          >
            {showActionWheel ? 'Hide (Tab)' : 'Actions (Tab)'}
          </button>
          <span
            style={{
              fontSize: 11,
              fontWeight: 700,
              color: 'rgba(255, 246, 227, 0.85)',
              textShadow: '0 1px 3px rgba(0,0,0,0.8)',
            }}
          >
            {hud.webglWarning ? hud.webglWarning : `${hud.fps} FPS`}
          </span>
        </div>
      )}
    </div>
  );
};

const VitalBar: React.FC<{ label: string; value: number; color: string; compact?: boolean }> = ({
  label,
  value,
  color,
  compact = false,
}) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: compact ? 5 : 7 }}>
    <span style={{ fontSize: compact ? 8.5 : 10, fontWeight: 800, width: compact ? 36 : 52 }}>{label}</span>
    <div
      style={{
        flex: 1,
        height: compact ? 5 : 7,
        borderRadius: 999,
        background: '#e6d5b8',
        overflow: 'hidden',
        border: '1px solid #3e2723',
      }}
    >
      <div
        style={{
          width: `${Math.max(0, Math.min(100, value))}%`,
          height: '100%',
          background: color,
          transition: 'width 0.14s ease',
        }}
      />
    </div>
  </div>
);
