import {
  ACHIEVEMENTS,
  COAT_OPTIONS,
  COLLAR_OPTIONS,
  HAT_OPTIONS,
  SLEEP_POSE_OPTIONS,
  getRankForRep,
} from '../../data/comedy';
import { MISSIONS, STORY_CHAPTERS } from '../../data/missions';
import {
  BannerMessage,
  MissionProgress,
  ProgressionCategory,
  SaveData,
  SubtitleCue,
} from '../../types/game';
import { AudioManager } from '../audio/AudioManager';

export class MissionSystem {
  public save: SaveData;
  public banner: BannerMessage | null = null;
  public subtitle: SubtitleCue | null = null;
  private bannerCounter = 1;
  private bannerTimer = 0;
  private subtitleTimer = 0;
  private audio: AudioManager;
  public onChapterAdvanced: ((chapterNum: number) => void) | null = null;

  constructor(save: SaveData, audio: AudioManager) {
    this.save = save;
    this.audio = audio;
  }

  public showBanner(
    title: string,
    body: string,
    kind: BannerMessage['kind'],
    dur = 4.2,
  ): void {
    this.banner = { id: this.bannerCounter++, title, body, kind };
    this.bannerTimer = dur;
  }

  public showSubtitle(
    cue: SubtitleCue | string,
    dur = 3.4,
  ): void {
    const normalized: SubtitleCue =
      typeof cue === 'string'
        ? { speaker: 'Chintupuram', text: cue, mood: 'funny', priority: 1 }
        : cue;

    if (
      this.subtitle &&
      this.subtitleTimer > 0.25 &&
      normalized.priority < this.subtitle.priority
    ) {
      return;
    }

    this.subtitle = normalized;
    this.subtitleTimer = dur;
    if (normalized.priority >= 2) {
      this.audio.duckMusic(Math.min(2.6, dur * 0.7));
    }
  }

  public updateTimers(dt: number): void {
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.banner = null;
    }
    if (this.subtitleTimer > 0) {
      this.subtitleTimer -= dt;
      if (this.subtitleTimer <= 0) this.subtitle = null;
    }
  }

  public setActiveMission(missionId: string): void {
    if (this.save.missions[missionId]) {
      this.save.activeMissionId = missionId;
    }
  }

  public addCategoryPoints(category: ProgressionCategory, points: number): void {
    this.save.categories[category] = Math.max(0, (this.save.categories[category] ?? 0) + points);
  }

  public recordActivityBest(activityId: string, value: number): void {
    const prev = this.save.activityBests[activityId] ?? 0;
    if (value > prev) {
      this.save.activityBests[activityId] = value;
    }
  }

  public addProgress(missionId: string, amount = 1): void {
    const m: MissionProgress | undefined = this.save.missions[missionId];
    const def = MISSIONS.find((d) => d.id === missionId);
    if (!m || !def || m.completed) return;

    m.progress = Math.min(m.target, m.progress + amount);
    if (m.progress >= m.target) {
      m.completed = true;
      this.save.mischiefXp += def.rewardXp;
      this.addCategoryPoints(def.category, def.rewardRep);
      this.addReputation(def.rewardRep);
      this.audio.playMissionComplete();
      this.audio.triggerCelebrationMusic(6.5);
      this.showBanner(`Mission Complete: ${def.title}`, def.completionLine, 'mission', 4.8);

      const chap = STORY_CHAPTERS.find((c) => c.missionId === missionId);
      if (chap && this.save.storyChapter <= chap.chapter) {
        this.save.storyChapter = chap.chapter + 1;
        const nextChap = STORY_CHAPTERS.find((c) => c.chapter === this.save.storyChapter);
        if (nextChap) {
          this.save.activeMissionId = nextChap.missionId;
          this.showSubtitle(
            {
              speaker: nextChap.speaker,
              text: `${nextChap.title}: ${nextChap.introLine}`,
              mood: 'funny',
              priority: 4,
            },
            5.2,
          );
          this.onChapterAdvanced?.(nextChap.chapter);
          return;
        }
        // Completed Chapter 10 -> Epilogue Chief Happiness Officer!
        if (chap.chapter === STORY_CHAPTERS[STORY_CHAPTERS.length - 1].chapter) {
          this.unlockAchievement('gully_king');
          this.onChapterAdvanced?.(11);
        }
      }

      if (this.save.activeMissionId === missionId) {
        const next = MISSIONS.find((x) => !this.save.missions[x.id]?.completed);
        this.save.activeMissionId = next?.id ?? null;
      }
    }
  }

  public addReputation(rep: number, category?: ProgressionCategory): void {
    const oldRank = getRankForRep(this.save.reputation).title;
    this.save.reputation += rep;
    if (category) {
      this.addCategoryPoints(category, Math.max(4, Math.round(rep * 0.8)));
    }
    const newRank = getRankForRep(this.save.reputation).title;
    if (newRank !== oldRank) {
      this.showBanner(`Rank Up: ${newRank}!`, 'Chintupuram whispers your legendary name!', 'unlock', 4.2);
      if (newRank === 'King of Chintupuram') {
        this.unlockAchievement('gully_king');
      }
    }

    for (const c of [
      ...COAT_OPTIONS,
      ...COLLAR_OPTIONS,
      ...HAT_OPTIONS,
      ...SLEEP_POSE_OPTIONS,
    ]) {
      if (this.save.reputation >= c.unlockRep && !this.save.unlockedCosmetics.includes(c.id)) {
        this.save.unlockedCosmetics.push(c.id);
      }
    }
  }

  public unlockAchievement(id: string): void {
    if (this.save.unlockedAchievements.includes(id)) return;
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (!def) return;
    this.save.unlockedAchievements.push(id);
    this.addCategoryPoints(def.category, 25);
    this.addReputation(15);
    this.showBanner(`${def.icon} ${def.title}`, def.description, 'achievement', 4.0);
  }

  public checkStatsAchievements(): void {
    const s = this.save.stats;
    if (s.chickenStolen >= 1) this.unlockAchievement('chicken_criminal');
    if (s.slippersStolen >= 2) this.unlockAchievement('slipper_thief');
    if (s.trashRaided >= 3) this.unlockAchievement('trash_raider');
    if (s.bucketsKnocked + s.basketsScattered >= 4) this.unlockAchievement('certified_menace');
    if (s.chasesEscaped >= 1) this.unlockAchievement('watchman_enemy');
    if (s.dogsBefriended >= 2) this.unlockAchievement('pack_diplomat');
    if (s.napsTaken >= 3) this.unlockAchievement('unbothered_napper');
    if (s.basketsScattered >= 2) this.unlockAchievement('tomato_ipl');
    if (s.racesWon >= 1) this.unlockAchievement('gully_champion');
    if (this.save.catBefriended) this.unlockAchievement('cat_approved');
  }
}
