export type AreaId =
  | 'colony'
  | 'chai_bandi'
  | 'chicken_centre'
  | 'market'
  | 'main_road'
  | 'park';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type DogAnimState =
  | 'idle'
  | 'sit'
  | 'play'
  | 'walk'
  | 'trot'
  | 'run'
  | 'sprint'
  | 'jump'
  | 'land'
  | 'bark'
  | 'howl'
  | 'sniff'
  | 'beg'
  | 'wag'
  | 'scratch'
  | 'sleep'
  | 'roll'
  | 'shake'
  | 'carry'
  | 'dig'
  | 'sneak'
  | 'startled';

export type DogEmote = 'beg' | 'sleep' | 'roll' | 'scratch' | 'shake' | 'dig' | 'sit' | 'play';

export type WeatherMode = 'sunny' | 'monsoon';
export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night';
export type MusicMood = 'neighbourhood' | 'mischief' | 'chase' | 'peaceful' | 'celebration';

export interface GameSettings {
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  ambientVolume: number;
  dialogueVolume: number;
  musicEnabled: boolean;
  cameraSensitivity: number;
  graphicsQuality: GraphicsQuality;
  screenShake: boolean;
  weatherMode: 'auto' | WeatherMode;
  timeMode: 'auto' | TimeOfDay;
}

export interface DogCosmetics {
  coatId: 'classic_tan' | 'biscuit_brown' | 'kaalu_patch' | 'golden_chai' | 'monsoon_ash';
  collarId: 'none' | 'red_desi' | 'turmeric_bandana' | 'chai_tag' | 'royal_crown';
  hatId: 'none' | 'topi_cap' | 'flower_garland' | 'officer_hat';
  sleepPoseId: 'curl' | 'belly_up' | 'king_stretch';
}

export type ItemCategory =
  | 'chicken'
  | 'decoy_plate'
  | 'golden_platter'
  | 'biscuit'
  | 'biscuit_lid'
  | 'tea_cup'
  | 'tiffin'
  | 'fish'
  | 'coconut'
  | 'tomato'
  | 'food'
  | 'slipper'
  | 'ball'
  | 'water'
  | 'mud'
  | 'nap_spot'
  | 'dig_spot'
  | 'bucket'
  | 'trashcan'
  | 'basket'
  | 'territory_post'
  | 'prop'
  | 'cache';

export type ProgressionCategory =
  | 'mischief'
  | 'friendship'
  | 'exploration'
  | 'helping'
  | 'collecting'
  | 'challenges';

export interface ProgressionCategories {
  mischief: number;
  friendship: number;
  exploration: number;
  helping: number;
  collecting: number;
  challenges: number;
}

export interface MissionDef {
  id: string;
  title: string;
  area: AreaId;
  category: ProgressionCategory;
  intro: string;
  objectiveText: string;
  rewardXp: number;
  rewardRep: number;
  completionLine: string;
  markerPos?: [number, number];
}

export interface MissionProgress {
  id: string;
  completed: boolean;
  progress: number;
  target: number;
}

export interface ActivityDef {
  id: string;
  title: string;
  area: AreaId;
  category: ProgressionCategory;
  unit: string;
  hint: string;
  markerPos: [number, number];
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  icon: string;
  category: ProgressionCategory;
}

export interface SpeechBubble {
  id: string;
  speaker: string;
  text: string;
  worldX: number;
  worldY: number;
  worldZ: number;
  screenX: number;
  screenY: number;
  visible: boolean;
  tone: 'angry' | 'friendly' | 'funny' | 'animal' | 'curious';
}

export interface SubtitleCue {
  speaker: string;
  text: string;
  mood: 'angry' | 'friendly' | 'funny' | 'curious' | 'calm';
  priority: number;
}

export interface BannerMessage {
  id: number;
  title: string;
  body: string;
  kind: 'mission' | 'achievement' | 'story' | 'unlock' | 'comedy' | 'knockout';
}

export interface MinimapBlip {
  x: number;
  z: number;
  kind: 'mission' | 'food' | 'trash' | 'chaser' | 'friend' | 'dog' | 'activity';
  label?: string;
}

export interface StorySceneOverlay {
  chapter: number;
  title: string;
  speaker: string;
  line: string;
  canSkip: boolean;
}

export interface RaceStatusOverlay {
  active: boolean;
  checkpoint: number;
  totalCheckpoints: number;
  elapsedSec: number;
  rivalPlaceText: string;
}

export interface GameHudSnapshot {
  mode: 'menu' | 'playing' | 'paused';
  area: AreaId;
  areaName: string;
  health: number; // 0..100
  hunger: number; // 0..100
  stamina: number; // 0..100
  reputation: number;
  mischiefXp: number;
  categories: ProgressionCategories;
  packCount: number;
  followingCount: number;
  catBefriended: boolean;
  rankTitle: string;
  nextRankRep: number;
  animState: DogAnimState;
  carriedItemLabel: string | null;
  carriedItemCategory: ItemCategory | null;
  interactPrompt: string | null;
  secondaryPrompt: string | null;
  contextActions: { label: string; action: string }[];
  subtitle: SubtitleCue | null;
  activeChaseCount: number;
  chasedByName: string | null;
  isWet: boolean;
  isDirty: boolean;
  isSniffing: boolean;
  isSneaking: boolean;
  isKnockedOut: boolean;
  damageFlash: number;
  storyChapter: number;
  timeOfDay: TimeOfDay;
  weather: WeatherMode;
  activeMissionId: string | null;
  missions: Record<string, MissionProgress>;
  activityBests: Record<string, number>;
  discoveredAreas: AreaId[];
  unlockedAchievements: string[];
  unlockedCosmetics: string[];
  raceStatus: RaceStatusOverlay | null;
  activeChainCaption: string | null;
  stats: {
    foodEaten: number;
    chickenStolen: number;
    slippersStolen: number;
    slippersHidden: number;
    bucketsKnocked: number;
    basketsScattered: number;
    trashRaided: number;
    territoriesMarked: number;
    biscuitsCaught: number;
    barks: number;
    catsChased: number;
    dogsBefriended: number;
    chasesEscaped: number;
    objectsDiscovered: number;
    digsCompleted: number;
    napsTaken: number;
    puddlesSplashed: number;
    fetchesDone: number;
    racesWon: number;
    trolleyDistractions: number;
  };
  playerPos: [number, number, number];
  cameraYaw: number;
  minimapBlips: MinimapBlip[];
  speechBubbles: SpeechBubble[];
  storyScene: StorySceneOverlay | null;
  banner: BannerMessage | null;
  fps: number;
  webglWarning: string | null;
}

export interface SaveData {
  version: number;
  reputation: number;
  mischiefXp: number;
  categories: ProgressionCategories;
  storyChapter: number;
  catBefriended: boolean;
  missions: Record<string, MissionProgress>;
  activeMissionId: string | null;
  activityBests: Record<string, number>;
  discoveredAreas: AreaId[];
  unlockedAchievements: string[];
  unlockedCosmetics: string[];
  cosmetics: DogCosmetics;
  stats: GameHudSnapshot['stats'];
  playerPos?: [number, number, number];
  worldFlags: {
    rajuFriendship: number;
    babuSuspicion: number;
    ramuPatience: number;
    pavanMood: number;
    cowMovedCount: number;
    decoySprung: boolean;
  };
}
