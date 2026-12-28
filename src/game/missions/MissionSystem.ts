import { ACHIEVEMENTS, COAT_OPTIONS, COLLAR_OPTIONS, getRankForRep } from '../../data/comedy';
import { MISSIONS, STORY_CHAPTERS } from '../../data/missions';
import { BannerMessage, MissionProgress, SaveData } from '../../types/game';
import { AudioManager } from '../audio/AudioManager';

export class MissionSystem {
  public save: SaveData;
  public banner: BannerMessage | null = null;
  public subtitle: string | null = null;
  private bannerCounter = 1;
  private bannerTimer = 0;
  private subtitleTimer = 0;
  private audio: AudioManager;
  public onChapterAdvanced: ((chapterNum: number) => void) | null = null;

  constructor(save: SaveData, audio: AudioManager) {
    this.save = save;
    this.audio = audio;
  }

  public showBanner(title: string, body: string, kind: BannerMessage['kind'], dur = 4.2): void {
    this.banner = { id: this.bannerCounter++, title, body, kind };
    this.bannerTimer = dur;
  }

  public showSubtitle(text: string, dur = 3.2): void {
    this.subtitle = text;
    this.subtitleTimer = dur;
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

  public addProgress(missionId: string, amount = 1): void {
    const m: MissionProgress | undefined = this.save.missions[missionId];
    const def = MISSIONS.find((d) => d.id === missionId);
    if (!m || !def || m.completed) return;

    m.progress = Math.min(m.target, m.progress + amount);
    if (m.progress >= m.target) {
      m.completed = true;
      this.save.mischiefXp += def.rewardXp;
      this.addReputation(def.rewardRep);
      this.audio.playMissionComplete();
      this.showBanner(`Mission Complete: ${def.title}`, def.completionLine, 'mission', 4.8);

      // Advance Story Chapter if this mission matches current story chapter!
      const chap = STORY_CHAPTERS.find((c) => c.missionId === missionId);
      if (chap && this.save.storyChapter <= chap.chapter) {
        this.save.storyChapter = chap.chapter + 1;
        const nextChap = STORY_CHAPTERS.find((c) => c.chapter === this.save.storyChapter);
        if (nextChap) {
          this.save.activeMissionId = nextChap.missionId;
          this.showSubtitle(`${nextChap.title}: ${nextChap.introLine}`, 5.5);
          this.onChapterAdvanced?.(nextChap.chapter);
          return;
        }
        // Completed the final Chapter 6 story mission -> Epilogue!
        if (chap.chapter === STORY_CHAPTERS[STORY_CHAPTERS.length - 1].chapter) {
          this.onChapterAdvanced?.(7);
        }
      }

      if (this.save.activeMissionId === missionId) {
        const next = MISSIONS.find((x) => !this.save.missions[x.id]?.completed);
        this.save.activeMissionId = next?.id ?? null;
      }
    }
  }

  public addReputation(rep: number): void {
    const oldRank = getRankForRep(this.save.reputation).title;
    this.save.reputation += rep;
    const newRank = getRankForRep(this.save.reputation).title;
    if (newRank !== oldRank) {
      this.showBanner(`Rank Up: ${newRank}!`, 'Chintupuram whispers your legendary name!', 'unlock', 4.2);
      if (newRank === 'King of Chintupuram') {
        this.unlockAchievement('gully_king');
      }
    }

    for (const c of [...COAT_OPTIONS, ...COLLAR_OPTIONS]) {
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
    this.addReputation(15);
    this.showBanner(`${def.icon} ${def.title}`, def.description, 'achievement', 4.0);
  }

  public checkStatsAchievements(): void {
    const s = this.save.stats;
    if (s.chickenStolen >= 1) this.unlockAchievement('chicken_criminal');
    if (s.slippersStolen >= 2) this.unlockAchievement('slipper_thief');
    if (s.trashRaided >= 3) this.unlockAchievement('trash_raider');
    if (s.bucketsKnocked >= 5) this.unlockAchievement('certified_menace');
    if (s.chasesEscaped >= 1) this.unlockAchievement('watchman_enemy');
    if (s.puppiesRaised >= 1) this.unlockAchievement('pack_leader');
    if (s.autosHonked >= 1) this.unlockAchievement('zero_bark_chaos');
  }
}
