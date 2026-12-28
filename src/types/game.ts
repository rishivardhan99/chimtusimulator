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

export type DogEmote = 'beg' | 'sleep' | 'roll' | 'scratch' | 'shake' | 'dig';

export type WeatherMode = 'sunny' | 'monsoon';
export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night';

export interface GameSettings {
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  cameraSensitivity: number;
  graphicsQuality: GraphicsQuality;
  screenShake: boolean;
  weatherMode: 'auto' | WeatherMode;
  timeMode: 'auto' | TimeOfDay;
}

export interface DogCosmetics {
  coatId: 'classic_tan' | 'biscuit_brown' | 'kaalu_patch' | 'golden_chai';
  collarId: 'none' | 'red_desi' | 'turmeric_bandana' | 'royal_crown';
}

export type ItemCategory =
  | 'chicken'
  | 'golden_platter'
  | 'biscuit'
  | 'food'
  | 'slipper'
  | 'ball'
  | 'water'
  | 'dig_spot'
  | 'bucket'
  | 'trashcan'
  | 'territory_post'
  | 'prop'
  | 'cache';

export interface MissionDef {
  id: string;
  title: string;
  area: AreaId;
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

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  icon: string;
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
  tone: 'angry' | 'friendly' | 'funny' | 'animal';
}

export interface BannerMessage {
  id: number;
  title: string;
  body: string;
  kind: 'mission' | 'achievement' | 'story' | 'unlock' | 'knockout';
}

export interface MinimapBlip {
  x: number;
  z: number;
  kind: 'mission' | 'food' | 'trash' | 'chaser' | 'mate' | 'dog' | 'biker';
  label?: string;
}

export interface RivalPipOverlay {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  screenX: number;
  screenY: number;
}

export interface StorySceneOverlay {
  chapter: number;
  title: string;
  speaker: string;
  line: string;
  canSkip: boolean;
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
  wantedStars: number; // 0..3
  wantedEscaping: boolean;
  packCount: number;
  followingCount: number;
  rankTitle: string;
  nextRankRep: number;
  animState: DogAnimState;
  carriedItemLabel: string | null;
  carriedItemCategory: ItemCategory | null;
  interactPrompt: string | null;
  secondaryPrompt: string | null;
  subtitleText: string | null;
  activeChaseCount: number;
  isWet: boolean;
  isSniffing: boolean;
  isSneaking: boolean;
  isKnockedOut: boolean;
  damageFlash: number;
  hasPuppy: boolean;
  storyChapter: number;
  timeOfDay: TimeOfDay;
  weather: WeatherMode;
  activeMissionId: string | null;
  missions: Record<string, MissionProgress>;
  unlockedAchievements: string[];
  unlockedCosmetics: string[];
  stats: {
    foodEaten: number;
    chickenStolen: number;
    slippersStolen: number;
    bucketsKnocked: number;
    trashRaided: number;
    territoriesMarked: number;
    puppiesRaised: number;
    bikersChased: number;
    gangRivalsDefeated: number;
    biscuitsCaught: number;
    barks: number;
    catsChased: number;
    dogsBefriended: number;
    chasesEscaped: number;
    objectsDiscovered: number;
    digsCompleted: number;
    autosHonked: number;
  };
  playerPos: [number, number, number];
  cameraYaw: number;
  minimapBlips: MinimapBlip[];
  rivalPips: RivalPipOverlay[];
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
  storyChapter: number;
  hasPuppy: boolean;
  missions: Record<string, MissionProgress>;
  activeMissionId: string | null;
  unlockedAchievements: string[];
  unlockedCosmetics: string[];
  cosmetics: DogCosmetics;
  stats: GameHudSnapshot['stats'];
  playerPos?: [number, number, number];
}
