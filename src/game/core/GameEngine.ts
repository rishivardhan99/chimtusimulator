import * as THREE from 'three';
import {
  AREA_DISPLAY_NAMES,
  BABU_LINES,
  COMEDY_NOTIFICATIONS,
  PAVAN_LINES,
  getRankForRep,
} from '../../data/comedy';
import { EPILOGUE_STORY, MISSIONS, STORY_CHAPTERS } from '../../data/missions';
import {
  AreaId,
  DogCosmetics,
  DogEmote,
  GameHudSnapshot,
  GameSettings,
  MinimapBlip,
  MusicMood,
  RaceStatusOverlay,
  SaveData,
  SpeechBubble,
  StorySceneOverlay,
  WeatherMode,
} from '../../types/game';
import { distXZ } from '../../utils/math';
import { AssetManager } from '../assets/AssetManager';
import { AudioManager } from '../audio/AudioManager';
import { ThirdPersonCamera } from '../camera/ThirdPersonCamera';
import { ComedyDirector } from '../director/ComedyDirector';
import { InputManager } from '../input/InputManager';
import { InteractionSystem, WorldItem } from '../interactions/InteractionSystem';
import { MissionSystem } from '../missions/MissionSystem';
import { NPCManager } from '../npcs/NPCManager';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { ChintuController } from '../player/ChintuController';
import { createInitialSave, SaveManager } from '../save/SaveManager';
import {
  AGILITY_HOOPS,
  ChintupuramWorld,
  FLOWER_GARDEN_POS,
  LAKSHMI_GATE_POS,
  MUD_PATCH_POS,
  NAP_SPOTS,
  PODIUM_POS,
  RACE_CHECKPOINTS,
  SLIPPER_STASH_SPOTS,
  getWalkableSurfaceY,
} from '../world/ChintupuramWorld';

export class GameEngine {
  private host: HTMLElement;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;

  private assets = new AssetManager();
  public audio: AudioManager;
  public input = new InputManager();
  private physics = new PhysicsWorld();
  private camRig = new ThirdPersonCamera();
  public chintu: ChintuController;
  private world!: ChintupuramWorld;
  private interactions!: InteractionSystem;
  private npcs!: NPCManager;
  public missions: MissionSystem;
  private director!: ComedyDirector;

  public settings: GameSettings;
  public save: SaveData;
  private mode: 'menu' | 'playing' | 'paused' = 'menu';
  public onToggleWheelRequest: (() => void) | null = null;

  private carriedItem: WorldItem | null = null;
  private discoveredItems = new Set<string>();
  private discoveredAreasSet = new Set<AreaId>();
  private visitedNapSpots = new Set<string>();
  private splashedPuddles = new Set<string>();
  private clearedHoops = new Set<number>();
  private hiddenSlipperStashes = new Set<number>();
  private scentFinds = new Set<string>();
  private billiardsChallengeBits = new Set<'scent' | 'hoop' | 'cat_ball'>();
  private ch3StepsDone = new Set<'tea_cup' | 'biscuit_lid' | 'beg'>();
  private ch6Distractions = 0;
  private funnyPoseCount = 0;
  private decoyTriggerDone = false;

  // Race state
  private raceActive = false;
  private raceCheckpoint = 0;
  private raceElapsed = 0;
  private raceRivalsFinished = 0;

  // Status & camera helpers
  private activeChasedBy: string | null = null;
  private hadShopkeeperChase = false;
  private vehicleBumpCd = 0;
  private hoopCheckCd = 0;
  private puddleCheckCd = 0;
  private autoHonkBubble: { pos: THREE.Vector3; text: string; timer: number } | null = null;
  private wasSleeping = false;
  private activeChainCaption: string | null = null;

  private storyScene: {
    chapter: number;
    title: string;
    speaker: string;
    line: string;
    camPos: THREE.Vector3;
    lookAt: THREE.Vector3;
    timer: number;
  } | null = null;

  private onHudUpdate: (snap: GameHudSnapshot) => void;
  private detachInput: (() => void) | null = null;
  private rafId: number | null = null;
  private lastTime = 0;
  private physicsAccum = 0;
  private hudTimer = 0;
  private autosaveTimer = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private currentFps = 60;
  private webglWarning: string | null = null;
  private disposed = false;

  constructor(host: HTMLElement, onHudUpdate: (snap: GameHudSnapshot) => void) {
    this.host = host;
    this.onHudUpdate = onHudUpdate;
    this.settings = SaveManager.loadSettings();
    this.save = SaveManager.loadSave();
    this.discoveredAreasSet = new Set(this.save.discoveredAreas);
    this.audio = new AudioManager(this.settings);
    this.chintu = new ChintuController(this.assets, this.audio);
    this.missions = new MissionSystem(this.save, this.audio);
    this.missions.onChapterAdvanced = (chapNum) => this.handleChapterTransition(chapNum);
  }

  public async init(): Promise<void> {
    this.setupRendererAndScene();
    const startPos = this.save.playerPos
      ? new THREE.Vector3(this.save.playerPos[0], this.save.playerPos[1], this.save.playerPos[2])
      : new THREE.Vector3(-4, 0.05, 8.5);
    this.chintu.position.copy(startPos);

    await this.physics.init(startPos);

    this.world = new ChintupuramWorld(
      this.scene,
      this.assets,
      this.physics,
      this.audio,
      this.sunLight,
      this.hemiLight
    );
    this.interactions = new InteractionSystem(this.scene, this.assets);

    this.director = new ComedyDirector({
      onCaption: (caption) => {
        this.activeChainCaption = caption;
      },
      onBanner: (title, body, kind) => {
        this.missions.showBanner(title, body, kind, 4.4);
      },
      onSubtitle: (cue, dur) => {
        this.missions.showSubtitle(cue, dur);
      },
      onSpawnRollingTomatoes: (origin) => {
        void this.interactions.spawnRollingTomatoes(origin, this.physics, 4);
      },
      onSpawnStreetSnack: (kind, pos, area) => {
        if (kind === 'biscuit') {
          this.interactions.spawnThrownBiscuit(pos, this.chintu.position);
        } else {
          void this.interactions.spawnLootDrop('chicken', pos.x, pos.z, area);
        }
      },
      onAwardCategory: (category, rep) => {
        this.missions.addReputation(rep, category);
      },
    });

    this.npcs = new NPCManager(this.scene, this.assets, this.audio, {
      onChaseStarted: (_id, npcName, role) => {
        this.activeChasedBy = npcName;
        if (role === 'babu' || role === 'raju') this.hadShopkeeperChase = true;
      },
      onChaseEscaped: (_id, npcName, role) => {
        this.activeChasedBy = null;
        this.save.stats.chasesEscaped += 1;
        this.missions.addReputation(12, 'challenges');
        if (role === 'watchman') {
          this.missions.recordActivityBest(
            'act_watchman_hide',
            Math.max(1, this.save.stats.chasesEscaped)
          );
          if (Math.random() < 0.45) {
            this.missions.showBanner(
              COMEDY_NOTIFICATIONS.ramuCareer.title,
              COMEDY_NOTIFICATIONS.ramuCareer.body,
              'comedy',
              4.2
            );
          }
        }
        if ((role === 'babu' || this.hadShopkeeperChase) && this.save.storyChapter === 1) {
          this.missions.addProgress('ch1_chicken_heist', 1);
          this.hadShopkeeperChase = false;
        }
        this.missions.showSubtitle(
          { speaker: npcName, text: 'Escaped cleanly! Street cred rising.', mood: 'funny', priority: 2 },
          2.6
        );
        this.missions.checkStatsAchievements();
      },
      onChaseCaught: (_id, npcName, fromPos) => {
        this.chintu.triggerStartleHop(fromPos);
        this.camRig.triggerShake(0.18, 0.22);
        if (this.carriedItem && this.carriedItem.isStealable) {
          this.missions.showSubtitle(
            {
              speaker: npcName,
              text: `"Caught you red-pawed, Chintu! Dropping the ${this.carriedItem.label}!"`,
              mood: 'angry',
              priority: 3,
            },
            3.0
          );
          this.dropCarriedItem();
        } else {
          this.missions.showSubtitle(
            { speaker: npcName, text: '"Scram, you furry tornado!"', mood: 'angry', priority: 2 },
            2.4
          );
        }
      },
      onThrowBiscuit: (fromPos, area) => {
        const thrown = this.interactions.spawnThrownBiscuit(fromPos, this.chintu.position);
        this.director.onBiscuitNegotiation(fromPos);
        if (area === 'chai_bandi') {
          this.ch3StepsDone.add('beg');
          this.syncChaiDealProgress();
        }
        // Delay check: if player ignores biscuit, dog could grab it
        setTimeout(() => {
          if (!this.disposed && !thrown.collected && thrown.carriedBy === 'none') {
            this.npcs?.onPlayerDroppedItem(thrown, this.chintu.position);
          }
        }, 4500);
      },
      onDropItem: (kind, pos) => {
        const area = this.world.getAreaAt(pos.x, pos.z);
        void this.interactions.spawnLootDrop(kind, pos.x, pos.z, area);
      },
      onBallReturnedToMunna: () => {
        if (this.carriedItem && this.carriedItem.category === 'ball') {
          this.interactions.dropItemAt(this.carriedItem, -22.5, -16.2);
          this.carriedItem = null;
          this.chintu.setCarriedItem(null);
        }
        this.chintu.triggerWag();
        this.save.stats.fetchesDone += 1;
        this.missions.recordActivityBest('act_fetch', this.save.stats.fetchesDone);
        this.missions.recordActivityBest('act_munna_toys', this.save.stats.fetchesDone);
        this.missions.addReputation(15, 'helping');
        this.missions.addProgress('ch5_missing_ball', 1);
        this.audio.playMissionComplete();
      },
      onCatInteraction: (_catId, kind) => {
        if (kind === 'chased') {
          this.save.stats.catsChased += 1;
          this.missions.addReputation(6, 'mischief');
        } else if (kind === 'calm_sit') {
          const prev = this.save.activityBests['act_cat_watch'] ?? 0;
          this.missions.recordActivityBest('act_cat_watch', prev + 1);
          this.missions.addReputation(10, 'challenges');
          if (!this.billiardsChallengeBits.has('cat_ball') && this.save.storyChapter === 4) {
            this.billiardsChallengeBits.add('cat_ball');
            this.syncBilliChallengeProgress();
          }
        }
      },
      onDogBefriended: (_id, dogName) => {
        this.save.stats.dogsBefriended += 1;
        this.missions.addReputation(15, 'friendship');
        this.missions.recordActivityBest('act_dog_friends', this.save.stats.dogsBefriended);
        this.missions.showBanner(
          COMEDY_NOTIFICATIONS.newFriendship.title,
          `${dogName}: ${COMEDY_NOTIFICATIONS.newFriendship.body}`,
          'comedy',
          4.0
        );
        this.missions.checkStatsAchievements();
      },
      onDogStoleFood: (dogName, itemLabel) => {
        this.missions.showSubtitle(
          { speaker: dogName, text: `Nabbed your ${itemLabel}! Fast paws win!`, mood: 'funny', priority: 2 },
          2.6
        );
      },
      onDogPlayInteraction: (dogName) => {
        this.missions.addReputation(8, 'friendship');
        if (this.save.storyChapter === 6) {
          this.registerCh6Distraction(`Recruited ${dogName} to make a playful decoy!`);
        }
      },
      onRivalRaceFinish: (dogName) => {
        this.raceRivalsFinished += 1;
        this.missions.showSubtitle(
          { speaker: dogName, text: 'Crossed the finish line! HURRY CHINTU!', mood: 'funny', priority: 3 },
          2.4
        );
      },
      onSubtitleCue: (cue, duration) => {
        this.missions.showSubtitle(cue, duration);
      },
      onWatchmanDistracted: () => {
        this.save.stats.trolleyDistractions += 1;
        this.registerCh6Distraction('Watchman Ramu wandered off to investigate!');
      },
      onCowMovedCalmly: () => {
        this.save.worldFlags.cowMovedCount += 1;
        this.missions.addReputation(25, 'helping');
        this.missions.addProgress('ch9_cow_opinions', 2);
      },
      onBabuSuspicionChanged: (suspicion) => {
        this.save.worldFlags.babuSuspicion = suspicion;
      },
      onRajuFriendshipChanged: (level) => {
        this.save.worldFlags.rajuFriendship = level;
      },
    });

    await Promise.all([
      this.world.build(this.settings.graphicsQuality),
      this.chintu.init(this.save.cosmetics),
      this.interactions.populateItems(this.physics),
      this.npcs.populate(this.save.worldFlags),
    ]);

    this.chintu.position.y = Math.max(
      this.chintu.position.y,
      getWalkableSurfaceY(this.chintu.position.x, this.chintu.position.z)
    );
    this.physics.teleportPlayer(this.chintu.position);
    this.chintu.root.position.copy(this.chintu.position);

    this.scene.add(this.chintu.root);
    this.camRig.snapTo(this.chintu.position);

    if (this.save.storyChapter === 9) {
      this.npcs.startParkGateCowBlock();
    } else if (this.save.storyChapter === 10) {
      this.npcs.triggerCelebrationGathering();
    }

    this.detachInput = this.input.attach(this.renderer.domElement);
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('beforeunload', this.handleBeforeUnload);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.applyGraphicsQuality(this.settings.graphicsQuality);
    this.npcs.update(0.016, this.chintu.position);
    this.syncMissionBeacon();
    this.emitHud();

    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  private setupRendererAndScene(): void {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#87ceeb');
    this.scene.fog = new THREE.Fog('#b8e2fc', 42, 125);

    const w = this.host.clientWidth || window.innerWidth;
    const h = this.host.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(60, w / h, 0.1, 180);

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: this.settings.graphicsQuality !== 'low',
        powerPreference: 'high-performance',
      });
    } catch {
      this.webglWarning = 'WebGL fallback active.';
      this.renderer = new THREE.WebGLRenderer({ antialias: false });
    }

    this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.host.innerHTML = '';
    this.host.appendChild(this.renderer.domElement);

    this.hemiLight = new THREE.HemisphereLight(0xfff4dc, 0x7b6346, 0.88);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff5e0, 1.5);
    this.sunLight.position.set(28, 42, 22);
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 120;
    const d = 46;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
  }

  private handleChapterTransition(chapNum: number): void {
    if (chapNum === 9) {
      this.npcs.startParkGateCowBlock();
    } else if (chapNum === 10) {
      this.npcs.triggerCelebrationGathering();
    }
    this.playStoryChapterScene(chapNum);
  }

  public startNewGame(): void {
    this.audio.unlock();
    this.audio.playUiClick();
    this.save = createInitialSave();
    SaveManager.writeSave(this.save);
    this.missions.save = this.save;
    this.discoveredAreasSet.clear();
    this.hiddenSlipperStashes.clear();
    this.ch3StepsDone.clear();
    this.billiardsChallengeBits.clear();
    this.ch6Distractions = 0;
    this.raceActive = false;
    this.world.setActiveRaceCheckpoint(null);
    this.chintu.applyCosmetics(this.save.cosmetics);
    this.resetPlayerPosition();
    this.setMode('playing');
    this.playStoryChapterScene(1);
    this.syncMissionBeacon();
  }

  private getStoryCameraShot(chapNum: number): { camPos: THREE.Vector3; lookAt: THREE.Vector3 } {
    switch (chapNum) {
      case 1:
        return { camPos: new THREE.Vector3(11.5, 4.0, -4.5), lookAt: new THREE.Vector3(16, 1.4, -13) };
      case 2:
        return { camPos: new THREE.Vector3(-12, 3.8, 10), lookAt: new THREE.Vector3(-22, 1.2, 18) };
      case 3:
        return { camPos: new THREE.Vector3(-4, 3.4, -6), lookAt: new THREE.Vector3(-9, 1.2, -14) };
      case 4:
        return { camPos: new THREE.Vector3(-30, 3.6, -15), lookAt: new THREE.Vector3(-35, 0.8, -20) };
      case 5:
        return { camPos: new THREE.Vector3(-18, 3.4, -12), lookAt: new THREE.Vector3(-23, 0.8, -17) };
      case 6:
        return { camPos: new THREE.Vector3(-20, 4.0, 15), lookAt: new THREE.Vector3(FLOWER_GARDEN_POS.x, 0.8, FLOWER_GARDEN_POS.z) };
      case 7:
        return { camPos: new THREE.Vector3(-18, 4.2, -10), lookAt: new THREE.Vector3(-28, 0.6, -18) };
      case 8:
        return { camPos: new THREE.Vector3(7.5, 3.4, 2.5), lookAt: new THREE.Vector3(3.2, 0.6, 6.9) };
      case 9:
        return { camPos: new THREE.Vector3(-9.5, 3.5, -5.5), lookAt: new THREE.Vector3(LAKSHMI_GATE_POS.x, 1.0, LAKSHMI_GATE_POS.z) };
      case 10:
      default:
        return { camPos: new THREE.Vector3(PODIUM_POS.x + 5, 3.5, PODIUM_POS.z + 5), lookAt: new THREE.Vector3(PODIUM_POS.x, 1.0, PODIUM_POS.z) };
    }
  }

  public playStoryChapterScene(chapterNum: number): void {
    if (chapterNum >= 11) {
      this.storyScene = {
        chapter: EPILOGUE_STORY.chapter,
        title: EPILOGUE_STORY.title,
        speaker: EPILOGUE_STORY.speaker,
        line: EPILOGUE_STORY.line,
        camPos: new THREE.Vector3(this.chintu.position.x + 3.4, 2.2, this.chintu.position.z + 3.8),
        lookAt: new THREE.Vector3(this.chintu.position.x, 0.55, this.chintu.position.z),
        timer: 6.5,
      };
      this.emitHud();
      return;
    }
    const ch = STORY_CHAPTERS.find((c) => c.chapter === chapterNum);
    if (!ch) return;
    const shot = this.getStoryCameraShot(chapterNum);
    this.storyScene = {
      chapter: ch.chapter,
      title: ch.title,
      speaker: ch.speaker,
      line: ch.introLine,
      camPos: shot.camPos,
      lookAt: shot.lookAt,
      timer: chapterNum === 1 ? 4.4 : 3.6,
    };
    this.emitHud();
  }

  public skipStoryScene(): void {
    if (!this.storyScene) return;
    this.storyScene = null;
    this.camRig.endStoryShot();
    this.emitHud();
  }

  public continueGame(): void {
    this.audio.unlock();
    this.audio.playUiClick();
    this.setMode('playing');
    this.syncMissionBeacon();
  }

  public restartGame(): void {
    this.audio.playUiClick();
    this.resetPlayerPosition();
    this.chintu.health = 100;
    this.chintu.hunger = 80;
    this.chintu.stamina = 100;
    this.raceActive = false;
    this.npcs.stopGullyRace();
    this.world.setActiveRaceCheckpoint(null);
    this.setMode('playing');
  }

  private resetPlayerPosition(): void {
    const start = new THREE.Vector3(-4, 0.05, 8.5);
    this.chintu.position.copy(start);
    this.chintu.health = 100;
    this.chintu.hunger = 82;
    this.chintu.stamina = 100;
    this.chintu.isKnockedOut = false;
    this.chintu.setDirty(false, this.save.cosmetics);
    this.physics.teleportPlayer(start);
    this.camRig.snapTo(start);
    if (this.carriedItem) {
      this.interactions.dropItemAt(this.carriedItem, start.x + 1, start.z);
      this.carriedItem = null;
      this.chintu.setCarriedItem(null);
    }
  }

  public setMode(mode: 'menu' | 'playing' | 'paused'): void {
    this.mode = mode;
    this.input.setActive(mode === 'playing');
    if (mode !== 'playing') {
      this.storyScene = null;
      this.camRig.endStoryShot();
    }
    if (mode === 'paused') {
      this.saveProgress();
    }
    this.emitHud();
  }

  public applySettings(next: GameSettings): void {
    this.settings = { ...next };
    SaveManager.writeSettings(this.settings);
    this.audio.updateSettings(this.settings);
    this.applyGraphicsQuality(this.settings.graphicsQuality);
    this.emitHud();
  }

  public applyCosmetics(cosmetics: DogCosmetics): void {
    this.save.cosmetics = { ...cosmetics };
    this.chintu.applyCosmetics(cosmetics);
    this.saveProgress();
    this.emitHud();
  }

  public setWeatherOverride(mode: 'auto' | WeatherMode): void {
    this.settings.weatherMode = mode;
    SaveManager.writeSettings(this.settings);
    this.emitHud();
  }

  public resetAllProgress(): void {
    SaveManager.clearSave();
    this.save = createInitialSave();
    this.missions.save = this.save;
    this.discoveredAreasSet.clear();
    this.hiddenSlipperStashes.clear();
    this.ch3StepsDone.clear();
    this.billiardsChallengeBits.clear();
    this.ch6Distractions = 0;
    this.chintu.applyCosmetics(this.save.cosmetics);
    this.resetPlayerPosition();
    this.syncMissionBeacon();
    this.emitHud();
  }

  private lastBeaconMissionId: string | null | undefined = undefined;
  private isMobilePerf = false;

  private syncMissionBeacon(): void {
    if (this.lastBeaconMissionId === this.save.activeMissionId) return;
    this.lastBeaconMissionId = this.save.activeMissionId;
    const active = MISSIONS.find((m) => m.id === this.save.activeMissionId);
    this.interactions?.setMissionBeacon(active?.markerPos);
  }

  private applyGraphicsQuality(q: GameSettings['graphicsQuality']): void {
    if (!this.renderer) return;
    const touch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const isMobile =
      touch &&
      (Math.min(window.innerWidth, window.innerHeight) <= 760 ||
        /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent));
    this.isMobilePerf = isMobile;

    if (q === 'low') {
      this.renderer.setPixelRatio(isMobile ? 0.88 : 1);
      this.renderer.shadowMap.enabled = false;
      this.sunLight.castShadow = false;
    } else if (q === 'medium') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.05 : 1.5));
      this.renderer.shadowMap.enabled = !isMobile;
      if (!isMobile) {
        this.renderer.shadowMap.type = THREE.PCFShadowMap;
      }
      this.sunLight.castShadow = !isMobile;
    } else {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.25 : 2.0));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.sunLight.castShadow = true;
      const targetRes = isMobile ? 512 : 1024;
      if (this.sunLight.shadow.mapSize.x !== targetRes) {
        this.sunLight.shadow.mapSize.set(targetRes, targetRes);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
    }
  }

  private handleResize = (): void => {
    if (!this.renderer || !this.camera) return;
    const w = this.host.clientWidth || window.innerWidth;
    const h = this.host.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.applyGraphicsQuality(this.settings.graphicsQuality);
  };

  private handleBeforeUnload = (): void => {
    this.saveProgress();
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden && this.mode === 'playing') {
      this.setMode('paused');
    }
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.webglWarning = 'Graphics context paused — restoring...';
    if (this.mode === 'playing') this.setMode('paused');
    else this.emitHud();
  };

  private handleContextRestored = (): void => {
    this.webglWarning = null;
    this.emitHud();
  };

  private saveProgress(): void {
    this.save.playerPos = [
      Number(this.chintu.position.x.toFixed(2)),
      Number(this.chintu.position.y.toFixed(2)),
      Number(this.chintu.position.z.toFixed(2)),
    ];
    SaveManager.writeSave(this.save);
  }

  private loop = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    this.fpsAccum += rawDt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.6) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    if (this.mode === 'menu') {
      this.chintu.updateMenu(dt);
      this.npcs.update(dt * 0.4, this.chintu.position);
      this.camRig.updateMenuOrbit(this.camera, this.chintu.position, dt);
      this.world.update(
        dt * 0.4,
        this.chintu.position,
        this.settings.weatherMode,
        () => {},
        () => {},
        null,
        this.settings.timeMode
      );
      this.renderer.render(this.scene, this.camera);
      return;
    }

    const inputSnap = this.input.consume();
    if (this.storyScene) {
      this.storyScene.timer -= dt;
      if (inputSnap.jumpPressed || inputSnap.interactPressed || inputSnap.pausePressed || this.storyScene.timer <= 0) {
        this.skipStoryScene();
      } else {
        this.missions.updateTimers(dt);
        this.npcs.update(dt * 0.5, this.chintu.position);
        this.world.update(
          dt * 0.5,
          this.chintu.position,
          this.settings.weatherMode,
          () => {},
          () => {},
          this.npcs.getActiveCowRoadPos(),
          this.settings.timeMode
        );
        this.camRig.updateStoryShot(this.camera, this.storyScene.camPos, this.storyScene.lookAt, dt);
        this.renderer.render(this.scene, this.camera);
        this.hudTimer += dt;
        if (this.hudTimer >= 0.1) {
          this.hudTimer = 0;
          this.emitHud();
        }
        return;
      }
    }

    if (inputSnap.pausePressed) {
      this.setMode(this.mode === 'playing' ? 'paused' : 'playing');
      return;
    }

    if (this.mode === 'paused') {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (inputSnap.toggleWheelPressed) {
      this.onToggleWheelRequest?.();
    }

    this.missions.updateTimers(dt);
    this.vehicleBumpCd = Math.max(0, this.vehicleBumpCd - dt);
    this.hoopCheckCd = Math.max(0, this.hoopCheckCd - dt);
    this.puddleCheckCd = Math.max(0, this.puddleCheckCd - dt);

    const { speed } = this.chintu.update(dt, inputSnap, this.camRig.yaw, this.physics);
    const curArea = this.world.getAreaAt(this.chintu.position.x, this.chintu.position.z);

    // Track exploration discovery of all 6 districts
    if (!this.discoveredAreasSet.has(curArea)) {
      this.discoveredAreasSet.add(curArea);
      this.save.discoveredAreas = Array.from(this.discoveredAreasSet);
      this.missions.recordActivityBest('act_secret_shortcuts', this.discoveredAreasSet.size);
      this.missions.addReputation(10, 'exploration');
    }

    // Update music mood & subtle environment ambience mix!
    const rainLevel = this.world.weather === 'monsoon' ? 1 : 0;
    this.audio.updateEnvironmentMix(curArea, this.world.timeOfDay, rainLevel);
    const activeChases = this.npcs.getActiveChaseCount();
    const isNearHeist = curArea === 'chicken_centre' || curArea === 'chai_bandi';
    const nextMood: MusicMood =
      activeChases > 0 || this.raceActive
        ? 'chase'
        : this.chintu.animState === 'sleep' || curArea === 'park'
        ? 'peaceful'
        : this.chintu.isSneaking || (this.carriedItem && this.carriedItem.isStealable) || isNearHeist
        ? 'mischief'
        : 'neighbourhood';
    this.audio.updateMusicMood(nextMood);

    // Sleeping, sitting, mud rolling, & puddle splash mechanics
    if (this.chintu.animState === 'sleep') {
      if (!this.wasSleeping) {
        this.wasSleeping = true;
        this.handleSleepTriggered(curArea);
      }
    } else {
      this.wasSleeping = false;
    }

    if (inputSnap.emotePressed === 'roll' && distXZ(this.chintu.position.x, this.chintu.position.z, MUD_PATCH_POS.x, MUD_PATCH_POS.z) < 2.6) {
      this.chintu.setDirty(true, this.save.cosmetics);
      this.missions.showSubtitle(
        { speaker: 'Chintu', text: 'Glourious Gully Mud Bath! Find water & Shake (5)!', mood: 'funny', priority: 2 },
        2.8
      );
    }

    if (inputSnap.emotePressed === 'shake' && this.chintu.isDirty) {
      this.chintu.setDirty(false, this.save.cosmetics);
      this.missions.showSubtitle(
        { speaker: 'Chintu', text: 'Dry and fluffy once again!', mood: 'friendly', priority: 2 },
        2.4
      );
    }

    if (inputSnap.emotePressed === 'sit') {
      this.npcs.onPlayerSitOrSleepNear(this.chintu.position, 'sit');
      this.recordFunnyPoseIfHumansNear();
    } else if (inputSnap.emotePressed === 'beg' || inputSnap.emotePressed === 'roll') {
      if (inputSnap.emotePressed === 'beg') {
        const res = this.npcs.onPlayerBeg(this.chintu.position);
        if (res.gotTreat) {
          this.save.stats.biscuitsCaught += 1;
          this.missions.recordActivityBest('act_biscuit_catch', this.save.stats.biscuitsCaught);
          this.missions.addProgress('side_biscuit_catcher', 1);
          this.missions.addReputation(10, 'friendship');
        }
      }
      this.recordFunnyPoseIfHumansNear();
    }

    // Agility hoops & Park obstacle course!
    if (this.hoopCheckCd <= 0 && (speed > 2.2 || !this.chintu.grounded)) {
      for (let i = 0; i < AGILITY_HOOPS.length; i++) {
        const h = AGILITY_HOOPS[i];
        if (distXZ(this.chintu.position.x, this.chintu.position.z, h.x, h.z) < 1.35) {
          this.hoopCheckCd = 1.2;
          this.clearedHoops.add(i);
          this.missions.recordActivityBest('act_park_obstacles', this.clearedHoops.size);
          this.audio.playPickup();
          this.missions.addReputation(8, 'challenges');
          if (!this.billiardsChallengeBits.has('hoop') && this.save.storyChapter === 4) {
            this.billiardsChallengeBits.add('hoop');
            this.syncBilliChallengeProgress();
            this.missions.showSubtitle(
              { speaker: 'Billi Rani', text: 'Hmph. One hoop cleared. Shocking agility.', mood: 'funny', priority: 3 },
              2.8
            );
          }
          break;
        }
      }
    }

    // Puddle splashing check
    if (this.puddleCheckCd <= 0 && speed > 3.2) {
      for (const it of this.interactions.items) {
        if (it.category === 'water' && distXZ(this.chintu.position.x, this.chintu.position.z, it.position.x, it.position.z) < 1.35) {
          this.puddleCheckCd = 1.6;
          this.chintu.setWet();
          this.audio.playSplash();
          if (!this.splashedPuddles.has(it.id)) {
            this.splashedPuddles.add(it.id);
            this.save.stats.puddlesSplashed += 1;
            this.missions.addProgress('side_park_splash', 1);
            this.missions.recordActivityBest('act_puddle_splash', this.save.stats.puddlesSplashed);
          }
          break;
        }
      }
    }

    // Great Gully Race Checkpoints Update
    if (this.raceActive) {
      this.raceElapsed += dt;
      const cp = RACE_CHECKPOINTS[this.raceCheckpoint];
      if (cp && distXZ(this.chintu.position.x, this.chintu.position.z, cp.x, cp.z) < 2.8) {
        this.raceCheckpoint++;
        this.audio.playPickup();
        this.chintu.triggerRaceBoost();
        if (this.raceCheckpoint >= RACE_CHECKPOINTS.length) {
          const won = this.raceRivalsFinished === 0;
          this.raceActive = false;
          this.npcs.stopGullyRace();
          this.world.setActiveRaceCheckpoint(null);
          if (won) {
            this.save.stats.racesWon += 1;
            this.missions.recordActivityBest('act_gully_race', this.save.stats.racesWon);
            this.missions.addProgress('ch7_gully_race', 1);
            this.missions.addReputation(35, 'challenges');
          } else {
            this.missions.addReputation(15, 'challenges');
            this.missions.showBanner(
              'Great Gully Finish!',
              `Finished in ${this.raceElapsed.toFixed(1)}s! Bark at Sheru in Gully Park for a rematch!`,
              'comedy',
              4.2
            );
          }
        } else {
          this.world.setActiveRaceCheckpoint(this.raceCheckpoint);
        }
      }
    }

    // Player Actions
    if (inputSnap.barkPressed) {
      this.chintu.triggerBark(speed > 5.2 || activeChases > 0);
      this.save.stats.barks += 1;
      this.physics.pushNearbyProps(this.chintu.position, 2.3, 2.2, 1.4, (prop) =>
        this.handlePropKnock(prop.kind, prop.mesh.position)
      );
      this.npcs.onPlayerBark(this.chintu.position, false);

      // Start Great Gully Race if barking at Sheru in Gully Park!
      const sheru = this.npcs.dogs.find((d) => d.id === 'sheru');
      if (
        !this.raceActive &&
        sheru &&
        distXZ(sheru.position.x, sheru.position.z, this.chintu.position.x, this.chintu.position.z) < 4.0
      ) {
        this.startGullyRace();
      }

      if (this.save.storyChapter === 6 && curArea === 'colony') {
        const ramu = this.npcs.humans.find((h) => h.id === 'ramu');
        if (ramu && distXZ(ramu.position.x, ramu.position.z, this.chintu.position.x, this.chintu.position.z) > 5.0) {
          this.registerCh6Distraction('Lured Ramu across the courtyard with strategic barking!');
        }
      }

      const bikerPos = this.world.barkAtNearbyBiker(this.chintu.position);
      if (bikerPos) {
        this.missions.addReputation(6, 'mischief');
        this.autoHonkBubble = {
          pos: bikerPos,
          text: 'Arrey! Side-stand up and zooming!',
          timer: 2.2,
        };
      }
      this.camRig.triggerShake(0.06, 0.12);
    }

    if (inputSnap.playPressed) {
      this.chintu.triggerPlay();
      const res = this.npcs.onPlayerPlayBow(this.chintu.position);
      if (res.playedWithDog || res.nudgedHuman) {
        this.recordFunnyPoseIfHumansNear();
      }
      const nearBall = this.interactions.items.find(
        (it) =>
          it.category === 'ball' &&
          distXZ(it.position.x, it.position.z, this.chintu.position.x, this.chintu.position.z) < 3.0
      );
      if (nearBall) {
        this.director.onParkBallDisaster(nearBall.position, this.npcs);
      }
    }

    if (inputSnap.markPressed) {
      const nearPole = this.world.territoryPoles.some(
        (p) => distXZ(p.x, p.z, this.chintu.position.x, this.chintu.position.z) < 2.5
      );
      this.chintu.triggerMark();
      this.save.stats.territoriesMarked += 1;
      this.missions.addReputation(nearPole ? 8 : 3, 'exploration');
    }

    if (inputSnap.howlPressed) {
      this.chintu.triggerHowl();
      this.npcs.onPlayerBark(this.chintu.position, true);
      const packFollowers = this.npcs.dogs.filter((d) => d.befriended).length;
      if (packFollowers > 0) {
        this.missions.recordActivityBest('act_pack_howl', packFollowers);
      }
      // Chapter 10 Chief Happiness Officer Podium Howl!
      if (
        this.save.storyChapter >= 10 &&
        distXZ(this.chintu.position.x, this.chintu.position.z, PODIUM_POS.x, PODIUM_POS.z) < 3.4
      ) {
        this.missions.addProgress('ch10_king_celebration', 1);
      }
    }

    if (inputSnap.sniffPressed) {
      this.chintu.triggerSniff();
      // Reveal nearby scent clues for Ch4 & hidden treats!
      for (const it of this.interactions.items) {
        if (
          !it.collected &&
          (it.isFood || it.category === 'cache' || it.category === 'dig_spot' || it.category === 'tiffin' || it.category === 'ball') &&
          distXZ(it.position.x, it.position.z, this.chintu.position.x, this.chintu.position.z) < 6.5
        ) {
          this.scentFinds.add(it.id);
          this.missions.recordActivityBest('act_scent_trail', this.scentFinds.size);
          this.missions.recordActivityBest('act_food_hunt', this.scentFinds.size);
          if (it.id === 'park_clue_biscuit' && this.save.storyChapter === 4 && !this.billiardsChallengeBits.has('scent')) {
            this.billiardsChallengeBits.add('scent');
            this.syncBilliChallengeProgress();
            this.missions.showSubtitle(
              { speaker: 'Billi Rani', text: 'Found my hidden biscuit! Fine, nose works.', mood: 'curious', priority: 3 },
              3.0
            );
          }
        }
      }
    }

    if (inputSnap.unfollowPressed) {
      const res = this.npcs.togglePackFollow(this.chintu.position);
      if (res.mode === 'unfollow') {
        this.audio.playBark(0.95, 0.35);
        this.missions.showSubtitle(
          { speaker: res.name, text: 'Staying right here! Press U anytime to roll again.', mood: 'friendly', priority: 2 },
          2.6
        );
      } else if (res.mode === 'follow') {
        this.audio.playPlayfulYip();
        this.missions.showSubtitle(
          { speaker: res.name, text: 'Pack squad back on four legs!', mood: 'friendly', priority: 2 },
          2.4
        );
      }
      this.emitHud();
    }

    if (inputSnap.dropPressed && this.carriedItem) {
      this.dropCarriedItem();
    }

    const nearItem = this.interactions.findNearestInteractable(this.chintu.position, 2.35);
    if (nearItem && !this.discoveredItems.has(nearItem.id)) {
      this.discoveredItems.add(nearItem.id);
      this.save.stats.objectsDiscovered = this.discoveredItems.size;
    }

    if (inputSnap.interactPressed) {
      void this.handleInteract(nearItem);
    }

    if (this.carriedItem?.category === 'ball') {
      this.npcs.checkMunnaBallReturn(this.chintu.position, 'ball');
    }

    if (this.world.weather === 'monsoon' && Math.random() < dt * 0.12) {
      this.chintu.setWet();
    }

    this.physicsAccum += dt;
    while (this.physicsAccum >= 1 / 60) {
      this.physics.step(this.chintu.position, speed, (prop) =>
        this.handlePropKnock(prop.kind, prop.mesh.position)
      );
      this.physicsAccum -= 1 / 60;
    }

    this.interactions.update(dt, this.chintu.sniffTimer > 0, now * 0.001);
    this.npcs.update(dt, this.chintu.position);
    this.director.update(
      dt,
      curArea,
      activeChases,
      this.chintu.animState === 'sleep',
      this.chintu.position,
      this.npcs
    );

    this.world.update(
      dt,
      this.chintu.position,
      this.settings.weatherMode,
      (vPos) => {
        this.autoHonkBubble = {
          pos: vPos,
          text: PAVAN_LINES.cowBlock,
          timer: 2.2,
        };
      },
      (vPos) => {
        if (this.vehicleBumpCd <= 0) {
          this.vehicleBumpCd = 2.4;
          this.chintu.triggerStartleHop(vPos);
          this.camRig.triggerShake(0.16, 0.2);
          this.missions.showSubtitle(
            { speaker: 'Auto Pavan', text: PAVAN_LINES.suddenRun, mood: 'funny', priority: 2 },
            2.4
          );
        }
      },
      this.npcs.getActiveCowRoadPos(),
      this.settings.timeMode
    );

    if (this.autoHonkBubble) {
      this.autoHonkBubble.timer -= dt;
      if (this.autoHonkBubble.timer <= 0) this.autoHonkBubble = null;
    }

    this.camRig.updateGameplay(
      this.camera,
      this.chintu.position,
      inputSnap.lookDeltaX,
      inputSnap.lookDeltaY,
      inputSnap.zoomDelta,
      this.settings.cameraSensitivity,
      speed,
      dt,
      this.physics.staticBounds,
      this.settings.screenShake
    );

    this.renderer.render(this.scene, this.camera);

    this.hudTimer += dt;
    if (this.hudTimer >= (this.isMobilePerf ? 0.14 : 0.1)) {
      this.hudTimer = 0;
      this.syncMissionBeacon();
      this.emitHud();
    }

    this.autosaveTimer += dt;
    if (this.autosaveTimer >= 10) {
      this.autosaveTimer = 0;
      this.saveProgress();
    }
  };

  private handleSleepTriggered(area: AreaId): void {
    this.save.stats.napsTaken += 1;
    this.missions.addReputation(8, 'exploration');
    this.npcs.onPlayerSitOrSleepNear(this.chintu.position, 'sleep');
    this.director.onSleepingInPublic(area);

    for (const nap of NAP_SPOTS) {
      if (distXZ(this.chintu.position.x, this.chintu.position.z, nap.pos.x, nap.pos.z) < 3.4) {
        if (!this.visitedNapSpots.has(nap.id)) {
          this.visitedNapSpots.add(nap.id);
          this.missions.addProgress('side_best_napper', 1);
          this.missions.recordActivityBest('act_best_nap', this.visitedNapSpots.size);
        }
        if (nap.id === 'nap_garden' && this.save.storyChapter === 6 && this.ch6Distractions >= 2) {
          this.missions.addProgress('ch6_watchman_distraction', 2);
        }
      }
    }
    this.missions.checkStatsAchievements();
  }

  private registerCh6Distraction(msg: string): void {
    if (this.save.storyChapter !== 6 || this.ch6Distractions >= 2) return;
    this.ch6Distractions += 1;
    this.missions.addProgress('ch6_watchman_distraction', 1);
    this.missions.showSubtitle(
      { speaker: 'Distraction!', text: `${msg} Now go Sleep (2) on the Colony Flower Garden Mat!`, mood: 'funny', priority: 3 },
      3.5
    );
  }

  private recordFunnyPoseIfHumansNear(): void {
    const nearHuman = this.npcs.humans.some(
      (h) => h.state !== 'chase' && distXZ(h.position.x, h.position.z, this.chintu.position.x, this.chintu.position.z) < 6.5
    );
    if (!nearHuman) return;
    this.funnyPoseCount += 1;
    this.missions.recordActivityBest('act_funny_poses', this.funnyPoseCount);
    this.missions.addReputation(6, 'friendship');
  }

  private syncChaiDealProgress(): void {
    const m = this.save.missions['ch3_chai_deal'];
    if (!m || m.completed) return;
    const needed = Math.max(0, this.ch3StepsDone.size - m.progress);
    if (needed > 0) this.missions.addProgress('ch3_chai_deal', needed);
  }

  private syncBilliChallengeProgress(): void {
    const m = this.save.missions['ch4_billi_challenge'];
    if (!m || m.completed) return;
    const needed = Math.max(0, this.billiardsChallengeBits.size - m.progress);
    if (needed > 0) {
      this.missions.addProgress('ch4_billi_challenge', needed);
      if (this.billiardsChallengeBits.size >= 3) {
        this.save.catBefriended = true;
        this.npcs.unlockBilliFriendship();
        this.missions.checkStatsAchievements();
      }
    }
  }

  private startGullyRace(): void {
    if (this.raceActive) return;
    this.raceActive = true;
    this.raceCheckpoint = 0;
    this.raceElapsed = 0;
    this.raceRivalsFinished = 0;
    this.world.setActiveRaceCheckpoint(0);
    this.npcs.startGullyRace();
    this.chintu.triggerRaceBoost();
    this.missions.showBanner(
      '🏁 THE GREAT GULLY RACE!',
      'Follow the glowing green park checkpoints! Sprint (Shift)!',
      'story',
      3.8
    );
  }

  private handlePropKnock(kind: string, pos: THREE.Vector3): void {
    this.audio.playImpact(kind === 'bucket' ? 'bucket' : kind === 'chair' ? 'wood' : 'thud', 0.7);
    this.camRig.triggerShake(0.08, 0.14);
    if (kind === 'basket') {
      this.save.stats.basketsScattered += 1;
      this.missions.addProgress('side_tomato_chaos', 1);
      this.missions.recordActivityBest('act_basket_chaos', this.save.stats.basketsScattered);
      this.missions.addReputation(10, 'mischief');
      this.director.onMarketBasketBumped(pos, this.npcs);
    } else {
      this.save.stats.bucketsKnocked += 1;
      this.missions.addReputation(5, 'mischief');
      const area = this.world.getAreaAt(this.chintu.position.x, this.chintu.position.z);
      if (area === 'colony' && this.save.storyChapter === 6) {
        this.registerCh6Distraction('Knocked over a noisy Colony bucket!');
      }
    }
    this.missions.checkStatsAchievements();
  }

  private async handleInteract(nearItem: WorldItem | null): Promise<void> {
    // 1. Check Sheru race trigger
    const sheru = this.npcs.dogs.find((d) => d.id === 'sheru');
    if (
      !this.raceActive &&
      sheru &&
      this.save.storyChapter === 7 &&
      distXZ(sheru.position.x, sheru.position.z, this.chintu.position.x, this.chintu.position.z) < 3.2 &&
      !this.carriedItem
    ) {
      this.startGullyRace();
      return;
    }

    // 2. Check Friendly Dog connection
    const dogTarget = this.npcs.getNearestConnectableDog(this.chintu.position);
    if (dogTarget && (!this.carriedItem || !this.carriedItem.isFood)) {
      this.npcs.befriendDog(dogTarget);
      return;
    }

    // 3. Slipper Stashing at Colony Stash Spots (Ch2)
    if (this.carriedItem && this.carriedItem.category === 'slipper') {
      const stashIdx = this.interactions.findNearestSlipperStash(this.chintu.position, this.hiddenSlipperStashes.size);
      if (stashIdx !== -1 && !this.hiddenSlipperStashes.has(stashIdx)) {
        const spot = SLIPPER_STASH_SPOTS[stashIdx];
        this.hiddenSlipperStashes.add(stashIdx);
        this.interactions.dropItemAt(this.carriedItem, spot.x, spot.z);
        this.carriedItem.collected = true;
        this.carriedItem.mesh.visible = false;
        this.carriedItem = null;
        this.chintu.setCarriedItem(null);
        this.save.stats.slippersHidden += 1;
        this.missions.recordActivityBest('act_slipper_stash', this.save.stats.slippersHidden);
        this.missions.addProgress('ch2_chappal_syndicate', 1);
        this.missions.addReputation(15, 'collecting');
        this.audio.playPickup();
        this.missions.showSubtitle(
          { speaker: 'Chintu', text: `Chappal safely archived in bush #${this.hiddenSlipperStashes.size}!`, mood: 'funny', priority: 3 },
          2.6
        );
        return;
      }
    }

    // 4. Eating carried food (NOT Lost Tiffin—that's for Pavan!)
    if (this.carriedItem && this.carriedItem.isFood) {
      const eaten = this.carriedItem;
      this.chintu.feed(eaten.nutrition, eaten.healthBonus);
      this.save.stats.foodEaten += 1;
      this.missions.addReputation(8, 'mischief');
      if (eaten.category === 'chicken' || eaten.category === 'golden_platter') {
        this.missions.addProgress('ch1_chicken_heist', 1);
      } else if (eaten.category === 'biscuit' && eaten.id.startsWith('thrown_biscuit')) {
        this.save.stats.biscuitsCaught += 1;
        this.missions.recordActivityBest('act_biscuit_catch', this.save.stats.biscuitsCaught);
        this.missions.addProgress('side_biscuit_catcher', 1);
      }
      this.interactions.consumeItem(eaten);
      this.carriedItem = null;
      this.chintu.setCarriedItem(null);
      this.missions.checkStatsAchievements();
      return;
    }

    // 5. Dropping Lost Tiffin / Chai items / Market greens right next to recipient on E!
    if (this.carriedItem) {
      this.dropCarriedItem();
      return;
    }

    if (!nearItem) return;

    // 6. Babu's Decoy Empty Plate Prank!
    if (nearItem.category === 'decoy_plate') {
      this.save.worldFlags.decoySprung = true;
      this.decoyTriggerDone = true;
      this.chintu.triggerWag();
      this.npcs.triggerDecoyPlateReaction(this.chintu.position);
      this.missions.addReputation(12, 'mischief');
      this.missions.showBanner(
        'DECOY CHICKEN PLATE!',
        BABU_LINES.decoySpring,
        'comedy',
        4.2
      );
      return;
    }

    // 7. Trash can raid!
    if (nearItem.category === 'trashcan') {
      if (nearItem.raided) return;
      this.audio.playImpact('bucket', 0.85);
      this.camRig.triggerShake(0.12, 0.18);
      this.chintu.triggerEmote('dig');
      await this.interactions.raidTrashCan(nearItem);
      this.save.stats.trashRaided += 1;
      this.missions.addProgress('side_trash_king', 1);
      this.missions.addReputation(8, 'exploration');
      this.missions.showSubtitle(
        { speaker: 'Chintu', text: 'Gourmet street buffet unlocked! Sniff the tasty scraps!', mood: 'funny', priority: 2 },
        2.5
      );
      this.missions.checkStatsAchievements();
      return;
    }

    if (nearItem.category === 'water') {
      this.chintu.feed(12, 12);
      this.chintu.setWet();
      this.audio.playSplash();
      this.missions.showSubtitle(
        { speaker: 'Chintu', text: 'Cool refreshment! Press 5 to shake wet fur!', mood: 'friendly', priority: 2 },
        2.2
      );
      return;
    }

    if (nearItem.category === 'cache' || nearItem.category === 'dig_spot') {
      if (nearItem.dugUp) return;
      nearItem.dugUp = true;
      nearItem.mesh.visible = false;
      this.chintu.triggerEmote('dig');
      this.save.stats.digsCompleted += 1;
      this.missions.recordActivityBest('act_treasure_dig', this.save.stats.digsCompleted);
      this.chintu.feed(nearItem.nutrition, nearItem.healthBonus);
      this.missions.addReputation(16, 'collecting');
      this.missions.showSubtitle(
        { speaker: 'Chintu', text: `Unearthed ${nearItem.label}! Freshly buried treasure!`, mood: 'friendly', priority: 2 },
        2.6
      );
      return;
    }

    // 8. Pick up item into Chintu's mouth!
    nearItem.carriedBy = 'chintu';
    nearItem.mesh.visible = false;
    this.carriedItem = nearItem;
    const visualClone = this.interactions.createCarriedMeshClone(nearItem);
    this.chintu.setCarriedItem(nearItem.label, visualClone);
    this.audio.playPickup();

    if (nearItem.category === 'chicken' || nearItem.category === 'golden_platter') {
      this.save.stats.chickenStolen += 1;
      this.missions.addReputation(12, 'mischief');
      this.director.onChickenStolen(this.chintu.position, this.npcs);
    } else if (nearItem.category === 'slipper') {
      this.save.stats.slippersStolen += 1;
      this.missions.addReputation(10, 'collecting');
      this.npcs.onSlipperStolen(this.chintu.position);
      this.director.onSlipperStolen();
    } else if (nearItem.category === 'tiffin') {
      this.missions.showSubtitle(
        {
          speaker: 'Chintu',
          text: 'Sizzling paneer omelette inside... MUST NOT EAT! Carry to Auto Pavan (drop near his auto)!',
          mood: 'funny',
          priority: 3,
        },
        4.2
      );
    }

    if (nearItem.isStealable && nearItem.ownerNpcId) {
      this.npcs.onPlayerStealFrom(nearItem.ownerNpcId, nearItem.label, this.chintu.position);
    }
    this.missions.checkStatsAchievements();
  }

  private dropCarriedItem(): void {
    if (!this.carriedItem) return;
    const item = this.carriedItem;
    const dropX = this.chintu.position.x + Math.sin(this.chintu.facingYaw) * 0.7;
    const dropZ = this.chintu.position.z + Math.cos(this.chintu.facingYaw) * 0.7;
    this.interactions.dropItemAt(item, dropX, dropZ);
    this.carriedItem = null;
    this.chintu.setCarriedItem(null);

    const dropRes = this.npcs.onPlayerDroppedItem(item, this.chintu.position);

    if (dropRes.deliveredTiffin) {
      this.interactions.consumeItem(item);
      this.missions.addProgress('ch8_lost_tiffin', 1);
      this.missions.unlockAchievement('good_boy_verified');
      return;
    }

    if (dropRes.deliveredChaiItem) {
      this.interactions.consumeItem(item);
      this.ch3StepsDone.add(dropRes.deliveredChaiItem);
      this.syncChaiDealProgress();
      return;
    }

    if (dropRes.movedCow) {
      this.interactions.consumeItem(item);
      return;
    }

    // Ch4 Billi Challenge ball drop near Billi Rani
    const billi = this.npcs.cats.find((c) => c.id === 'cat_billi');
    if (
      item.category === 'ball' &&
      billi &&
      this.save.storyChapter === 4 &&
      distXZ(dropX, dropZ, billi.position.x, billi.position.z) < 4.5
    ) {
      this.billiardsChallengeBits.add('cat_ball');
      this.syncBilliChallengeProgress();
    }

    // Ch2 Slipper Stash check if dropped inside stash zone
    if (item.category === 'slipper') {
      const stashIdx = this.interactions.findNearestSlipperStash(this.chintu.position, this.hiddenSlipperStashes.size);
      if (stashIdx !== -1 && !this.hiddenSlipperStashes.has(stashIdx)) {
        this.hiddenSlipperStashes.add(stashIdx);
        item.collected = true;
        item.mesh.visible = false;
        this.save.stats.slippersHidden += 1;
        this.missions.recordActivityBest('act_slipper_stash', this.save.stats.slippersHidden);
        this.missions.addProgress('ch2_chappal_syndicate', 1);
        this.missions.addReputation(15, 'collecting');
      }
    }
  }

  public triggerMobileEmote(emote: DogEmote): void {
    this.input.triggerEmote(emote);
  }

  public emitHud(): void {
    const area = this.world.getAreaAt(this.chintu.position.x, this.chintu.position.z);
    const rank = getRankForRep(this.save.reputation);
    const near = this.interactions?.findNearestInteractable(this.chintu.position, 2.35) ?? null;
    const nearDog = this.npcs?.getNearestConnectableDog(this.chintu.position) ?? null;
    const chaseInfo = this.npcs ? this.npcs.getActiveChaseInfo() : { count: 0, chaserName: null };

    const nearStash =
      this.carriedItem?.category === 'slipper' &&
      this.interactions.findNearestSlipperStash(this.chintu.position, this.hiddenSlipperStashes.size) !== -1;

    let interactPrompt: string | null = null;
    let secondaryPrompt: string | null = null;

    if (this.carriedItem) {
      if (this.carriedItem.category === 'slipper' && nearStash) {
        interactPrompt = '[E] Hide Chappal in Colony Stash';
      } else if (this.carriedItem.isFood) {
        interactPrompt = `[E] Eat ${this.carriedItem.label}`;
      }
      secondaryPrompt = `[X] Drop ${this.carriedItem.label}`;
    }

    const sheru = this.npcs?.dogs.find((d) => d.id === 'sheru');
    if (
      !interactPrompt &&
      !this.raceActive &&
      sheru &&
      this.save.storyChapter === 7 &&
      distXZ(sheru.position.x, sheru.position.z, this.chintu.position.x, this.chintu.position.z) < 3.4
    ) {
      interactPrompt = '[E] / [F] Start The Great Gully Race!';
    }

    if (!interactPrompt && nearDog) {
      interactPrompt = `[E] Befriend ${nearDog.name} (Pack Buddy)`;
    }

    if (!interactPrompt && near) {
      if (near.category === 'chicken' || near.category === 'golden_platter') {
        interactPrompt = `[E] Steal ${near.label}!`;
      } else if (near.category === 'decoy_plate') {
        interactPrompt = this.decoyTriggerDone ? '[E] Inspect Empty Plate' : "[E] Grab Babu's 'Special' Dish!";
      } else if (near.category === 'biscuit') {
        interactPrompt = `[E] ${near.isStealable ? 'Snatch' : 'Pick up'} ${near.label}`;
      } else if (near.category === 'trashcan') {
        interactPrompt = '[E] Raid Street Trash Can';
      } else if (near.category === 'slipper') {
        interactPrompt = `[E] Confiscate ${near.label}`;
      } else if (near.category === 'water') {
        interactPrompt = `[E] Drink ${near.label}`;
      } else if (near.category === 'cache' || near.category === 'dig_spot') {
        interactPrompt = `[E] Dig ${near.label}`;
      } else {
        interactPrompt = `[E] Pick up ${near.label}`;
      }
    }

    const followingCount = this.npcs ? this.npcs.dogs.filter((d) => d.befriended && d.following).length : 0;
    if (!secondaryPrompt) {
      const packDog = this.npcs?.findToggleablePackDogNearby(this.chintu.position) ?? null;
      if (packDog) {
        secondaryPrompt = packDog.following
          ? `[U] Tell ${packDog.name} to Stay`
          : `[U] Call ${packDog.name} to Follow`;
      }
    }

    const nearHuman =
      this.npcs?.humans.some((h) => distXZ(h.position.x, h.position.z, this.chintu.position.x, this.chintu.position.z) < 4.5) ??
      false;
    const nearCat =
      this.npcs?.cats.some((c) => distXZ(c.position.x, c.position.z, this.chintu.position.x, this.chintu.position.z) < 5.0) ??
      false;
    const contextActions = this.interactions
      ? this.interactions.getContextualActions({
          pos: this.chintu.position,
          nearestItem: near,
          carriedItem: this.carriedItem,
          isWet: this.chintu.isWet,
          nearHuman,
          nearDog: Boolean(nearDog),
          nearCat,
          nearSlipperStash: nearStash,
        })
      : [];

    const bubbles: SpeechBubble[] = [];
    if (this.mode === 'playing' && this.npcs) {
      const w = this.host.clientWidth || window.innerWidth;
      const h = this.host.clientHeight || window.innerHeight;
      const npcBubbles = this.npcs.getSpeechBubbles(this.camera, w, h);
      for (const b of npcBubbles) {
        if (!b.visible) continue;
        if (distXZ(b.worldX, b.worldZ, this.chintu.position.x, this.chintu.position.z) > 17) continue;
        bubbles.push(b);
        if (bubbles.length >= 2) break;
      }
      if (this.autoHonkBubble && bubbles.length < 2) {
        const proj = this.autoHonkBubble.pos.clone().setY(1.2).project(this.camera);
        if (proj.z <= 1) {
          bubbles.push({
            id: 'auto_honk',
            speaker: 'Road Traffic',
            text: this.autoHonkBubble.text,
            worldX: this.autoHonkBubble.pos.x,
            worldY: this.autoHonkBubble.pos.y,
            worldZ: this.autoHonkBubble.pos.z,
            screenX: (proj.x * 0.5 + 0.5) * w,
            screenY: (-proj.y * 0.5 + 0.5) * h,
            visible: true,
            tone: 'funny',
          });
        }
      }
    }

    const blips: MinimapBlip[] = [];
    const activeMission = MISSIONS.find((m) => m.id === this.save.activeMissionId);
    if (activeMission?.markerPos) {
      blips.push({
        x: activeMission.markerPos[0],
        z: activeMission.markerPos[1],
        kind: 'mission',
      });
    }
    if (this.raceActive && RACE_CHECKPOINTS[this.raceCheckpoint]) {
      blips.push({
        x: RACE_CHECKPOINTS[this.raceCheckpoint].x,
        z: RACE_CHECKPOINTS[this.raceCheckpoint].z,
        kind: 'activity',
      });
    }
    if (this.npcs) {
      for (const h of this.npcs.humans) {
        if (h.state === 'chase') blips.push({ x: h.position.x, z: h.position.z, kind: 'chaser' });
      }
      for (const d of this.npcs.dogs) {
        blips.push({ x: d.position.x, z: d.position.z, kind: d.befriended ? 'friend' : 'dog' });
      }
    }
    if (this.interactions) {
      for (const it of this.interactions.items) {
        if (it.collected || it.carriedBy !== 'none') continue;
        if (it.category === 'trashcan' && !it.raided) {
          blips.push({ x: it.position.x, z: it.position.z, kind: 'trash' });
        } else if (it.isFood) {
          blips.push({ x: it.position.x, z: it.position.z, kind: 'food' });
        }
      }
    }

    const packCount = this.npcs ? this.npcs.dogs.filter((d) => d.befriended).length : 0;
    const storyOverlay: StorySceneOverlay | null = this.storyScene
      ? {
          chapter: this.storyScene.chapter,
          title: this.storyScene.title,
          speaker: this.storyScene.speaker,
          line: this.storyScene.line,
          canSkip: true,
        }
      : null;

    const raceStatus: RaceStatusOverlay | null = this.raceActive
      ? {
          active: true,
          checkpoint: this.raceCheckpoint + 1,
          totalCheckpoints: RACE_CHECKPOINTS.length,
          elapsedSec: this.raceElapsed,
          rivalPlaceText: this.raceRivalsFinished === 0 ? '1st Place!' : `${this.raceRivalsFinished + 1}th Place`,
        }
      : null;

    const snap: GameHudSnapshot = {
      mode: this.mode,
      area,
      areaName: AREA_DISPLAY_NAMES[area],
      health: Math.round(this.chintu.health),
      hunger: Math.round(this.chintu.hunger),
      stamina: Math.round(this.chintu.stamina),
      reputation: this.save.reputation,
      mischiefXp: this.save.mischiefXp,
      categories: { ...this.save.categories },
      packCount,
      followingCount,
      catBefriended: this.save.catBefriended,
      rankTitle: rank.title,
      nextRankRep: rank.nextRep,
      animState: this.chintu.animState,
      carriedItemLabel: this.carriedItem?.label ?? null,
      carriedItemCategory: this.carriedItem?.category ?? null,
      interactPrompt,
      secondaryPrompt,
      contextActions,
      subtitle: this.missions.subtitle,
      activeChaseCount: chaseInfo.count,
      chasedByName: this.activeChasedBy,
      isWet: this.chintu.isWet,
      isDirty: this.chintu.isDirty,
      isSniffing: this.chintu.sniffTimer > 0,
      isSneaking: this.chintu.isSneaking,
      isKnockedOut: this.chintu.isKnockedOut,
      damageFlash: this.chintu.damageFlash,
      storyChapter: this.save.storyChapter,
      timeOfDay: this.world?.timeOfDay ?? 'afternoon',
      weather: this.world?.weather ?? 'sunny',
      activeMissionId: this.save.activeMissionId,
      missions: this.save.missions,
      activityBests: { ...this.save.activityBests },
      discoveredAreas: [...this.save.discoveredAreas],
      unlockedAchievements: this.save.unlockedAchievements,
      unlockedCosmetics: this.save.unlockedCosmetics,
      raceStatus,
      activeChainCaption: this.activeChainCaption,
      stats: { ...this.save.stats },
      playerPos: [this.chintu.position.x, this.chintu.position.y, this.chintu.position.z],
      cameraYaw: this.camRig.yaw,
      minimapBlips: blips,
      speechBubbles: bubbles,
      storyScene: storyOverlay,
      banner: this.missions.banner,
      fps: this.currentFps,
      webglWarning: this.webglWarning,
    };

    this.onHudUpdate(snap);
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.detachInput?.();
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('beforeunload', this.handleBeforeUnload);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.renderer?.domElement?.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer?.domElement?.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.saveProgress();
    this.audio.dispose();
    this.renderer?.dispose();
  }
}
