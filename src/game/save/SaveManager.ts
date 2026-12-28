import { MISSIONS } from '../../data/missions';
import { DogCosmetics, GameSettings, MissionProgress, SaveData } from '../../types/game';

const SAVE_KEY = 'chintu_save_v2';
const SETTINGS_KEY = 'chintu_settings_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  masterVolume: 0.8,
  musicVolume: 0.16,
  sfxVolume: 0.88,
  cameraSensitivity: 1.0,
  graphicsQuality: 'medium',
  screenShake: true,
  weatherMode: 'auto',
  timeMode: 'auto',
};

export function createInitialMissions(): Record<string, MissionProgress> {
  const targets: Record<string, number> = {
    great_chicken_heist: 1,
    babu_alley_platter: 1,
    escape_shopkeeper: 1,
    stolen_slippers: 2,
    gully_romance: 1,
    bark_at_bikers: 2,
    gully_gang_war: 2,
    biscuit_catcher: 2,
    trash_king: 3,
    cat_vs_chintu: 2,
    watchman_problem: 2,
    missing_ball: 1,
    chai_favourite: 1,
    steal_biscuit: 1,
    hidden_food_cache: 1,
  };
  const map: Record<string, MissionProgress> = {};
  for (const m of MISSIONS) {
    map[m.id] = {
      id: m.id,
      completed: false,
      progress: 0,
      target: targets[m.id] ?? 1,
    };
  }
  return map;
}

export function createInitialSave(): SaveData {
  return {
    version: 2,
    reputation: 0,
    mischiefXp: 0,
    storyChapter: 1,
    hasPuppy: false,
    missions: createInitialMissions(),
    activeMissionId: MISSIONS[0].id,
    unlockedAchievements: [],
    unlockedCosmetics: ['classic_tan', 'none'],
    cosmetics: {
      coatId: 'classic_tan',
      collarId: 'none',
    },
    stats: {
      foodEaten: 0,
      chickenStolen: 0,
      slippersStolen: 0,
      bucketsKnocked: 0,
      trashRaided: 0,
      territoriesMarked: 0,
      puppiesRaised: 0,
      bikersChased: 0,
      gangRivalsDefeated: 0,
      biscuitsCaught: 0,
      barks: 0,
      catsChased: 0,
      dogsBefriended: 0,
      chasesEscaped: 0,
      objectsDiscovered: 0,
      digsCompleted: 0,
      autosHonked: 0,
    },
  };
}

export class SaveManager {
  static hasSave(): boolean {
    try {
      return localStorage.getItem(SAVE_KEY) !== null;
    } catch {
      return false;
    }
  }

  static loadSave(): SaveData {
    const fallback = createInitialSave();
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      if (!parsed || typeof parsed !== 'object' || parsed.version !== 2) return fallback;

      const missions = createInitialMissions();
      if (parsed.missions && typeof parsed.missions === 'object') {
        for (const key of Object.keys(missions)) {
          const saved = parsed.missions[key];
          if (saved && typeof saved.progress === 'number') {
            missions[key].progress = Math.min(missions[key].target, Math.max(0, saved.progress));
            missions[key].completed = Boolean(saved.completed);
          }
        }
      }

      const validCoat =
        parsed.cosmetics?.coatId === 'classic_tan' ||
        parsed.cosmetics?.coatId === 'biscuit_brown' ||
        parsed.cosmetics?.coatId === 'kaalu_patch' ||
        parsed.cosmetics?.coatId === 'golden_chai'
          ? parsed.cosmetics.coatId
          : 'classic_tan';

      const validCollar =
        parsed.cosmetics?.collarId === 'none' ||
        parsed.cosmetics?.collarId === 'red_desi' ||
        parsed.cosmetics?.collarId === 'turmeric_bandana' ||
        parsed.cosmetics?.collarId === 'royal_crown'
          ? parsed.cosmetics.collarId
          : 'none';

      const cosmetics: DogCosmetics = { coatId: validCoat, collarId: validCollar };

      return {
        version: 2,
        reputation: typeof parsed.reputation === 'number' ? Math.max(0, parsed.reputation) : 0,
        mischiefXp: typeof parsed.mischiefXp === 'number' ? Math.max(0, parsed.mischiefXp) : 0,
        storyChapter: typeof parsed.storyChapter === 'number' ? Math.max(1, parsed.storyChapter) : 1,
        hasPuppy: Boolean(parsed.hasPuppy),
        missions,
        activeMissionId:
          typeof parsed.activeMissionId === 'string' && missions[parsed.activeMissionId]
            ? parsed.activeMissionId
            : MISSIONS.find((m) => !missions[m.id].completed)?.id ?? null,
        unlockedAchievements: Array.isArray(parsed.unlockedAchievements)
          ? parsed.unlockedAchievements.filter((x): x is string => typeof x === 'string')
          : [],
        unlockedCosmetics: Array.isArray(parsed.unlockedCosmetics)
          ? parsed.unlockedCosmetics.filter((x): x is string => typeof x === 'string')
          : ['classic_tan', 'none'],
        cosmetics,
        stats: {
          ...fallback.stats,
          ...(parsed.stats && typeof parsed.stats === 'object' ? parsed.stats : {}),
        },
        playerPos:
          Array.isArray(parsed.playerPos) && parsed.playerPos.length === 3
            ? [Number(parsed.playerPos[0]) || 0, Number(parsed.playerPos[1]) || 0.5, Number(parsed.playerPos[2]) || 0]
            : undefined,
      };
    } catch {
      return fallback;
    }
  }

  static writeSave(data: SaveData): void {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch {
      // Ignore quota errors
    }
  }

  static clearSave(): void {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      // Ignore
    }
  }

  static loadSettings(): GameSettings {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      const parsed = JSON.parse(raw) as Partial<GameSettings>;
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
      };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  static writeSettings(settings: GameSettings): void {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore
    }
  }
}
