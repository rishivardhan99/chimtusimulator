import { CheckCircle2, Compass, Lock, MapPin, Shirt, Trophy, X } from 'lucide-react';
import React, { useState } from 'react';
import {
  ACHIEVEMENTS,
  AREA_DISPLAY_NAMES,
  COAT_OPTIONS,
  COLLAR_OPTIONS,
  HAT_OPTIONS,
  PROGRESSION_CATEGORY_LABELS,
  SLEEP_POSE_OPTIONS,
} from '../../data/comedy';
import { ACTIVITIES, EPILOGUE_STORY, MISSIONS, STORY_CHAPTERS } from '../../data/missions';
import { DogCosmetics, GameHudSnapshot, ProgressionCategory } from '../../types/game';

interface MissionsModalProps {
  hud: GameHudSnapshot;
  cosmetics: DogCosmetics;
  initialTab?: 'missions' | 'activities' | 'achievements' | 'wardrobe';
  onSelectMission: (id: string) => void;
  onChangeCosmetics: (next: DogCosmetics) => void;
  onClose: () => void;
}

export const MissionsModal: React.FC<MissionsModalProps> = ({
  hud,
  cosmetics,
  initialTab = 'missions',
  onSelectMission,
  onChangeCosmetics,
  onClose,
}) => {
  const [tab, setTab] = useState<'missions' | 'activities' | 'achievements' | 'wardrobe'>(initialTab);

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
      <div
        className="warm-card pop-in"
        style={{
          width: '100%',
          maxWidth: 680,
          maxHeight: '88vh',
          display: 'flex',
          flexDirection: 'column',
          padding: 20,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <div>
            <h2 className="display-font" style={{ margin: 0, fontSize: 26 }}>Chintu’s Street Log</h2>
            <div style={{ fontSize: 12, fontWeight: 800, color: '#6d4c41' }}>
              {hud.rankTitle} • {hud.reputation} REP • {hud.mischiefXp} Mischief XP • {hud.discoveredAreas.length}/6 Areas
            </div>
          </div>
          <button className="btn-secondary" onClick={onClose} style={{ padding: '6px 10px' }}>
            <X size={18} />
          </button>
        </div>

        {/* 6 Progression Category Pills */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, marginBottom: 12 }}>
          {(Object.keys(PROGRESSION_CATEGORY_LABELS) as ProgressionCategory[]).map((cat) => {
            const meta = PROGRESSION_CATEGORY_LABELS[cat];
            return (
              <div
                key={cat}
                style={{
                  background: 'rgba(255,255,255,0.65)',
                  border: '1px solid rgba(62,39,35,0.16)',
                  borderRadius: 9,
                  padding: '4px 8px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: 11,
                  fontWeight: 800,
                }}
              >
                <span>{meta.emoji} {meta.label}</span>
                <span style={{ color: meta.color }}>{hud.categories[cat] ?? 0}</span>
              </div>
            );
          })}
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
          <button
            className={tab === 'missions' ? 'btn-primary' : 'btn-secondary'}
            onClick={() => setTab('missions')}
            style={{ flex: 1, padding: '7px 8px', fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
          >
            <MapPin size={14} /> Story ({Object.values(hud.missions).filter((m) => m.completed).length}/{MISSIONS.length})
          </button>
          <button
            className={tab === 'activities' ? 'btn-primary' : 'btn-secondary'}
            onClick={() => setTab('activities')}
            style={{ flex: 1, padding: '7px 8px', fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
          >
            <Compass size={14} /> Activities ({ACTIVITIES.length})
          </button>
          <button
            className={tab === 'achievements' ? 'btn-primary' : 'btn-secondary'}
            onClick={() => setTab('achievements')}
            style={{ flex: 1, padding: '7px 8px', fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
          >
            <Trophy size={14} /> Trophies ({hud.unlockedAchievements.length}/{ACHIEVEMENTS.length})
          </button>
          <button
            className={tab === 'wardrobe' ? 'btn-primary' : 'btn-secondary'}
            onClick={() => setTab('wardrobe')}
            style={{ flex: 1, padding: '7px 8px', fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
          >
            <Shirt size={14} /> Wardrobe
          </button>
        </div>

        {/* Tab Body */}
        <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10, paddingRight: 4 }}>
          {tab === 'missions' && (
            <div
              style={{
                padding: '10px 14px',
                borderRadius: 14,
                background: 'linear-gradient(135deg, rgba(255,200,44,0.22), rgba(216,67,21,0.12))',
                border: '2px solid #f2a900',
              }}
            >
              {(() => {
                const isDone = hud.storyChapter > STORY_CHAPTERS.length;
                const curr = STORY_CHAPTERS.find((c) => c.chapter === hud.storyChapter);
                return (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 11, fontWeight: 800, color: '#bf360c', textTransform: 'uppercase' }}>
                        {isDone ? 'Chintupuram Saga Complete!' : `Story Progress: Chapter ${hud.storyChapter} of ${STORY_CHAPTERS.length}`}
                      </span>
                      <span style={{ fontSize: 11, fontWeight: 800, color: '#3e2723' }}>
                        {Math.min(STORY_CHAPTERS.length, hud.storyChapter - (isDone ? 0 : 1))}/{STORY_CHAPTERS.length} Chapters
                      </span>
                    </div>
                    <div className="display-font" style={{ fontSize: 16, fontWeight: 800, color: '#231712', marginTop: 2 }}>
                      {isDone ? EPILOGUE_STORY.title : curr?.title}
                    </div>
                    <div style={{ fontSize: 12, color: '#5d4037', lineHeight: 1.35 }}>
                      {isDone ? EPILOGUE_STORY.line : curr?.introLine}
                    </div>
                  </>
                );
              })()}
            </div>
          )}

          {tab === 'missions' &&
            MISSIONS.map((m) => {
              const prog = hud.missions[m.id];
              const isActive = hud.activeMissionId === m.id;
              return (
                <div
                  key={m.id}
                  onClick={() => onSelectMission(m.id)}
                  style={{
                    padding: '12px 14px',
                    borderRadius: 14,
                    cursor: 'pointer',
                    background: prog?.completed
                      ? 'rgba(232, 245, 233, 0.9)'
                      : isActive
                      ? 'rgba(255, 243, 205, 0.95)'
                      : 'rgba(255, 255, 255, 0.72)',
                    border: `2px solid ${isActive ? '#f2a900' : 'rgba(62,39,35,0.2)'}`,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div className="display-font" style={{ fontSize: 16, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
                      {prog?.completed && <CheckCircle2 size={17} color="#2e7d32" />}
                      {m.title}
                    </div>
                    <span style={{ fontSize: 11, fontWeight: 800, color: '#bf360c' }}>
                      {AREA_DISPLAY_NAMES[m.area]} • {prog?.progress ?? 0}/{prog?.target ?? 1}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: '#6d4c41', margin: '3px 0' }}>{m.intro}</div>
                  <div style={{ fontSize: 13, fontWeight: 800, color: '#231712' }}>{m.objectiveText}</div>
                </div>
              );
            })}

          {tab === 'activities' &&
            ACTIVITIES.map((act) => {
              const best = hud.activityBests[act.id] ?? 0;
              return (
                <div
                  key={act.id}
                  style={{
                    padding: '11px 14px',
                    borderRadius: 14,
                    background: best > 0 ? 'rgba(255, 248, 225, 0.9)' : 'rgba(255,255,255,0.68)',
                    border: `1.5px solid ${best > 0 ? '#f2a900' : 'rgba(62,39,35,0.18)'}`,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                  }}
                >
                  <div>
                    <div className="display-font" style={{ fontSize: 15, fontWeight: 800 }}>
                      {act.title}
                    </div>
                    <div style={{ fontSize: 11.5, color: '#5d4037', fontWeight: 700 }}>
                      {AREA_DISPLAY_NAMES[act.area]} • {act.hint}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', minWidth: 86 }}>
                    <div style={{ fontSize: 10, fontWeight: 800, color: '#bf360c' }}>BEST</div>
                    <div className="display-font" style={{ fontSize: 16, fontWeight: 800 }}>
                      {best} <span style={{ fontSize: 10 }}>{act.unit}</span>
                    </div>
                  </div>
                </div>
              );
            })}

          {tab === 'achievements' &&
            ACHIEVEMENTS.map((a) => {
              const unlocked = hud.unlockedAchievements.includes(a.id);
              return (
                <div
                  key={a.id}
                  style={{
                    padding: '11px 14px',
                    borderRadius: 14,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    opacity: unlocked ? 1 : 0.65,
                    background: unlocked ? 'rgba(255, 248, 225, 0.95)' : 'rgba(255,255,255,0.55)',
                    border: `2px solid ${unlocked ? '#f2a900' : 'rgba(62,39,35,0.16)'}`,
                  }}
                >
                  <div style={{ fontSize: 26 }}>{a.icon}</div>
                  <div>
                    <div className="display-font" style={{ fontSize: 16, fontWeight: 800 }}>{a.title}</div>
                    <div style={{ fontSize: 12, color: '#5d4037' }}>{a.description}</div>
                  </div>
                </div>
              );
            })}

          {tab === 'wardrobe' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <div className="display-font" style={{ fontSize: 16, marginBottom: 8 }}>Coat Colours</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  {COAT_OPTIONS.map((c) => {
                    const unlocked = hud.reputation >= c.unlockRep || hud.unlockedCosmetics.includes(c.id);
                    const selected = cosmetics.coatId === c.id;
                    return (
                      <button
                        key={c.id}
                        disabled={!unlocked}
                        className={selected ? 'btn-primary' : 'btn-secondary'}
                        onClick={() => onChangeCosmetics({ ...cosmetics, coatId: c.id })}
                        style={{
                          padding: '10px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          opacity: unlocked ? 1 : 0.55,
                          fontSize: 12.5,
                        }}
                      >
                        <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span
                            style={{
                              width: 16,
                              height: 16,
                              borderRadius: '50%',
                              background: c.bodyHex,
                              border: '1.5px solid #231712',
                            }}
                          />
                          {c.label}
                        </span>
                        {!unlocked && (
                          <span style={{ fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                            <Lock size={12} /> {c.unlockRep} REP
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="display-font" style={{ fontSize: 16, marginBottom: 8 }}>Collars & Neckwear</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  {COLLAR_OPTIONS.map((c) => {
                    const unlocked = hud.reputation >= c.unlockRep || hud.unlockedCosmetics.includes(c.id);
                    const selected = cosmetics.collarId === c.id;
                    return (
                      <button
                        key={c.id}
                        disabled={!unlocked}
                        className={selected ? 'btn-primary' : 'btn-secondary'}
                        onClick={() => onChangeCosmetics({ ...cosmetics, collarId: c.id })}
                        style={{
                          padding: '10px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          opacity: unlocked ? 1 : 0.55,
                          fontSize: 12.5,
                        }}
                      >
                        <span>{c.label}</span>
                        {!unlocked && (
                          <span style={{ fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                            <Lock size={12} /> {c.unlockRep} REP
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="display-font" style={{ fontSize: 16, marginBottom: 8 }}>Funny Hats & Crowns</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  {HAT_OPTIONS.map((h) => {
                    const unlocked = hud.reputation >= h.unlockRep || hud.unlockedCosmetics.includes(h.id);
                    const selected = cosmetics.hatId === h.id;
                    return (
                      <button
                        key={h.id}
                        disabled={!unlocked}
                        className={selected ? 'btn-primary' : 'btn-secondary'}
                        onClick={() => onChangeCosmetics({ ...cosmetics, hatId: h.id })}
                        style={{
                          padding: '10px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          opacity: unlocked ? 1 : 0.55,
                          fontSize: 12.5,
                        }}
                      >
                        <span>{h.label}</span>
                        {!unlocked && (
                          <span style={{ fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                            <Lock size={12} /> {h.unlockRep} REP
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="display-font" style={{ fontSize: 16, marginBottom: 8 }}>Signature Sleep Poses</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  {SLEEP_POSE_OPTIONS.map((p) => {
                    const unlocked = hud.reputation >= p.unlockRep || hud.unlockedCosmetics.includes(p.id);
                    const selected = cosmetics.sleepPoseId === p.id;
                    return (
                      <button
                        key={p.id}
                        disabled={!unlocked}
                        className={selected ? 'btn-primary' : 'btn-secondary'}
                        onClick={() => onChangeCosmetics({ ...cosmetics, sleepPoseId: p.id })}
                        style={{
                          padding: '10px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          opacity: unlocked ? 1 : 0.55,
                          fontSize: 12.5,
                        }}
                      >
                        <span>{p.label}</span>
                        {!unlocked && (
                          <span style={{ fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                            <Lock size={12} /> {p.unlockRep} REP
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
