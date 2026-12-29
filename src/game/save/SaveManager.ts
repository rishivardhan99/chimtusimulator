import { MISSIONS } from '../../data/missions';
import {
  AreaId,
  DogCosmetics,
  GameSettings,
  MissionProgress,
  ProgressionCategories,
  SaveData,
} from '../../types/game';

const SAVE_KEY = 'chintu_save_v2';
const SETTINGS_KEY = 'chintu_settings_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  masterVolume: 0.78,
  musicVolume: 0.24,
  sfxVolume: 0.8,
  ambientVolume: 0.42,
  dialogueVolume: 0.65,
  musicEnabled: true,
  cameraSensitivity: 1.0,
  graphicsQuality: 'medium',
  screenShake: true,
  weatherMode: 'auto',
  timeMode: 'auto',
};

export function createInitialMissions(): Record<string, MissionProgress> {
  const targets: Record<string, number> = {
    ch1_chicken_heist: 1,
    ch2_chappal_syndicate: 3,
    ch3_chai_deal: 3,
    ch4_billi_challenge: 3,
    ch5_missing_ball: 1,
    ch6_watchman_distraction: 2,
    ch7_gully_race: 1,
    ch8_lost_tiffin: 1,
    ch9_cow_opinions: 2,
    ch10_king_celebration: 1,
    side_trash_king: 3,
    side_biscuit_catcher: 3,
    side_tomato_chaos: 2,
    side_best_napper: 3,
    side_park_splash: 3,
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

export function createInitialCategories(): ProgressionCategories {
  return {
    mischief: 0,
    friendship: 0,
    exploration: 0,
    helping: 0,
    collecting: 0,
    challenges: 0,
  };
}

export function createInitialSave(): SaveData {
  return {
    version: 3,
    reputation: 0,
    mischiefXp: 0,
    categories: createInitialCategories(),
    storyChapter: 1,
    catBefriended: false,
    missions: createInitialMissions(),
    activeMissionId: MISSIONS[0].id,
    activityBests: {},
    discoveredAreas: [],
    unlockedAchievements: [],
    unlockedCosmetics: ['classic_tan', 'none', 'curl'],
    cosmetics: {
      coatId: 'classic_tan',
      collarId: 'none',
      hatId: 'none',
      sleepPoseId: 'curl',
    },
    stats: {
      foodEaten: 0,
      chickenStolen: 0,
      slippersStolen: 0,
      slippersHidden: 0,
      bucketsKnocked: 0,
      basketsScattered: 0,
      trashRaided: 0,
      territoriesMarked: 0,
      biscuitsCaught: 0,
      barks: 0,
      catsChased: 0,
      dogsBefriended: 0,
      chasesEscaped: 0,
      objectsDiscovered: 0,
      digsCompleted: 0,
      napsTaken: 0,
      puddlesSplashed: 0,
      fetchesDone: 0,
      racesWon: 0,
      trolleyDistractions: 0,
    },
    worldFlags: {
      rajuFriendship: 0,
      babuSuspicion: 0,
      ramuPatience: 3,
      pavanMood: 1,
      cowMovedCount: 0,
      decoySprung: false,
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
      if (!parsed || typeof parsed !== 'object' || (parsed.version !== 2 && parsed.version !== 3)) {
        return fallback;
      }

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

      // Migrate v2 legacy story completions smoothly into v3 reputation/story if applicable
      const savedChap =
        typeof parsed.storyChapter === 'number'
          ? Math.max(1, Math.min(11, parsed.storyChapter))
          : 1;

      const validCoat =
        parsed.cosmetics?.coatId === 'classic_tan' ||
        parsed.cosmetics?.coatId === 'biscuit_brown' ||
        parsed.cosmetics?.coatId === 'kaalu_patch' ||
        parsed.cosmetics?.coatId === 'golden_chai' ||
        parsed.cosmetics?.coatId === 'monsoon_ash'
          ? parsed.cosmetics.coatId
          : 'classic_tan';

      const validCollar =
        parsed.cosmetics?.collarId === 'none' ||
        parsed.cosmetics?.collarId === 'red_desi' ||
        parsed.cosmetics?.collarId === 'turmeric_bandana' ||
        parsed.cosmetics?.collarId === 'chai_tag' ||
        parsed.cosmetics?.collarId === 'royal_crown'
          ? parsed.cosmetics.collarId
          : 'none';

      const validHat =
        parsed.cosmetics?.hatId === 'none' ||
        parsed.cosmetics?.hatId === 'topi_cap' ||
        parsed.cosmetics?.hatId === 'flower_garland' ||
        parsed.cosmetics?.hatId === 'officer_hat'
          ? parsed.cosmetics.hatId
          : 'none';

      const validSleep =
        parsed.cosmetics?.sleepPoseId === 'curl' ||
        parsed.cosmetics?.sleepPoseId === 'belly_up' ||
        parsed.cosmetics?.sleepPoseId === 'king_stretch'
          ? parsed.cosmetics.sleepPoseId
          : 'curl';

      const cosmetics: DogCosmetics = {
        coatId: validCoat,
        collarId: validCollar,
        hatId: validHat,
        sleepPoseId: validSleep,
      };

      const rawCats = parsed.categories;
      const categories: ProgressionCategories = {
        mischief: typeof rawCats?.mischief === 'number' ? rawCats.mischief : 0,
        friendship: typeof rawCats?.friendship === 'number' ? rawCats.friendship : 0,
        exploration: typeof rawCats?.exploration === 'number' ? rawCats.exploration : 0,
        helping: typeof rawCats?.helping === 'number' ? rawCats.helping : 0,
        collecting: typeof rawCats?.collecting === 'number' ? rawCats.collecting : 0,
        challenges: typeof rawCats?.challenges === 'number' ? rawCats.challenges : 0,
      };

      return {
        version: 3,
        reputation: typeof parsed.reputation === 'number' ? Math.max(0, parsed.reputation) : 0,
        mischiefXp: typeof parsed.mischiefXp === 'number' ? Math.max(0, parsed.mischiefXp) : 0,
        categories,
        storyChapter: savedChap,
        catBefriended: Boolean(parsed.catBefriended),
        missions,
        activeMissionId:
          typeof parsed.activeMissionId === 'string' && missions[parsed.activeMissionId]
            ? parsed.activeMissionId
            : MISSIONS.find((m) => !missions[m.id].completed)?.id ?? null,
        activityBests:
          parsed.activityBests && typeof parsed.activityBests === 'object'
            ? { ...parsed.activityBests }
            : {},
        discoveredAreas: Array.isArray(parsed.discoveredAreas)
          ? parsed.discoveredAreas.filter((a): a is AreaId => typeof a === 'string')
          : [],
        unlockedAchievements: Array.isArray(parsed.unlockedAchievements)
          ? parsed.unlockedAchievements.filter((x): x is string => typeof x === 'string')
          : [],
        unlockedCosmetics: Array.isArray(parsed.unlockedCosmetics)
          ? Array.from(new Set(['classic_tan', 'none', 'curl', ...parsed.unlockedCosmetics.filter((x): x is string => typeof x === 'string')]))
          : ['classic_tan', 'none', 'curl'],
        cosmetics,
        stats: {
          ...fallback.stats,
          ...(parsed.stats && typeof parsed.stats === 'object' ? parsed.stats : {}),
        },
        playerPos:
          Array.isArray(parsed.playerPos) && parsed.playerPos.length === 3
            ? [
                Number(parsed.playerPos[0]) || -4,
                Number(parsed.playerPos[1]) || 0.05,
                Number(parsed.playerPos[2]) || 8.5,
              ]
            : undefined,
        worldFlags: {
          ...fallback.worldFlags,
          ...(parsed.worldFlags && typeof parsed.worldFlags === 'object' ? parsed.worldFlags : {}),
        },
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
