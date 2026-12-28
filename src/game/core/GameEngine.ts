import * as THREE from 'three';
import { AREA_NAMES, EPILOGUE_STORY, MISSIONS, STORY_CHAPTERS } from '../../data/missions';
import { getRankForRep, SHOPKEEPER_LINES, STREET_SCENE_LINES } from '../../data/comedy';
import {
  DogCosmetics,
  DogEmote,
  GameHudSnapshot,
  GameSettings,
  MinimapBlip,
  RivalPipOverlay,
  SaveData,
  SpeechBubble,
  StorySceneOverlay,
  WeatherMode,
} from '../../types/game';
import { distXZ, pickRandom } from '../../utils/math';
import { AssetManager } from '../assets/AssetManager';
import { AudioManager } from '../audio/AudioManager';
import { ThirdPersonCamera } from '../camera/ThirdPersonCamera';
import { InputManager } from '../input/InputManager';
import { InteractionSystem, WorldItem } from '../interactions/InteractionSystem';
import { MissionSystem } from '../missions/MissionSystem';
import { NPCManager } from '../npcs/NPCManager';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { ChintuController } from '../player/ChintuController';
import { createInitialSave, SaveManager } from '../save/SaveManager';
import { ChintupuramWorld, getWalkableSurfaceY } from '../world/ChintupuramWorld';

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

  public settings: GameSettings;
  public save: SaveData;
  private mode: 'menu' | 'playing' | 'paused' = 'menu';
  public onToggleWheelRequest: (() => void) | null = null;

  private carriedItem: WorldItem | null = null;
  private deliveredSlippers = new Set<string>();
  private discoveredItems = new Set<string>();
  private hadShopkeeperChase = false;
  private wantedHeat = 0;
  private wantedStars = 0;
  private wantedEscapeTimer = 0;
  private catcherSummoned = false;
  private knockoutTimer = 0;
  private vehicleBumpCd = 0;
  private autoHonkBubble: { pos: THREE.Vector3; text: string; timer: number } | null = null;
  private storyScene: {
    chapter: number;
    title: string;
    speaker: string;
    line: string;
    camPos: THREE.Vector3;
    lookAt: THREE.Vector3;
    timer: number;
  } | null = null;
  private comedyEventTimer = 18;
  private comedyIndex = 0;
  private wasSleeping = false;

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
    this.audio = new AudioManager(this.settings);
    this.chintu = new ChintuController(this.assets, this.audio);
    this.missions = new MissionSystem(this.save, this.audio);
    this.missions.onChapterAdvanced = (chapNum) => this.playStoryChapterScene(chapNum);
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

    this.npcs = new NPCManager(this.scene, this.assets, this.audio, {
      onChaseStarted: (_id, role) => {
        if (role === 'babu' || role === 'raju') this.hadShopkeeperChase = true;
        this.raiseWantedHeat(role === 'catcher' ? 3 : role === 'babu' || role === 'raju' ? 1.4 : 1.0);
      },
      onChaseEscaped: (_id, role) => {
        this.save.stats.chasesEscaped += 1;
        this.missions.addReputation(12);
        if (role === 'watchman') {
          this.missions.addProgress('watchman_problem', 1);
        }
        if (role === 'babu' || role === 'raju' || this.hadShopkeeperChase) {
          this.missions.addProgress('escape_shopkeeper', 1);
          this.hadShopkeeperChase = false;
        }
        this.missions.checkStatsAchievements();
      },
      onPlayerSwatted: (dmg, fromPos, attackerName) => {
        const ko = this.chintu.takeDamage(dmg, fromPos);
        this.camRig.triggerShake(0.24, 0.25);
        this.missions.showSubtitle(`${attackerName} hit Chintu! Press V / R-Click to bite back or Sprint away!`, 2.8);
        if (ko) this.triggerKnockout();
      },
      onThrowBiscuit: (fromPos) => {
        this.interactions.spawnThrownBiscuit(fromPos, this.chintu.position);
        this.missions.addProgress('chai_favourite', 1);
        this.missions.addReputation(8);
      },
      onPanicLootDrop: (pos) => {
        const area = this.world.getAreaAt(pos.x, pos.z);
        const kind = Math.random() < 0.72 ? 'biscuit' : 'slipper';
        void this.interactions.spawnLootDrop(kind, pos.x, pos.z, area);
        this.missions.addReputation(6);
        this.missions.showSubtitle(
          kind === 'biscuit'
            ? 'Pedestrian dropped a Parle biscuit in panic!'
            : 'Pedestrian lost a hawai slipper while fleeing!',
          2.4
        );
      },
      onBallReturnedToMunna: () => {
        if (this.carriedItem && this.carriedItem.category === 'ball') {
          this.interactions.dropItemAt(this.carriedItem, -24.5, -20.5);
          this.carriedItem = null;
          this.chintu.setCarriedItem(null);
        }
        this.chintu.health = 100;
        this.chintu.triggerWag();
        this.missions.addProgress('missing_ball', 1);
        this.audio.playMissionComplete();
      },
      onCatChased: () => {
        this.save.stats.catsChased += 1;
        this.missions.addProgress('cat_vs_chintu', 1);
        this.missions.addReputation(8);
      },
      onDogBefriended: (_id, dogName) => {
        this.save.stats.dogsBefriended += 1;
        this.missions.addReputation(15);
        this.missions.showSubtitle(`${dogName} joined Chintu's Street Pack!`, 2.5);
      },
      onGangRivalDefeated: (dogName, pos) => {
        const area = this.world.getAreaAt(pos.x, pos.z);
        void this.interactions.spawnLootDrop('bone', pos.x, pos.z, area);
        this.save.stats.gangRivalsDefeated += 1;
        this.missions.addProgress('gully_gang_war', 1);
        this.missions.addReputation(22);
        this.missions.showSubtitle(
          `Defeated ${dogName} in the Gully Gang War! Dropped a bone trophy!`,
          2.7
        );
      },
      onDogStoleFood: (dogName, itemLabel) => {
        this.missions.showSubtitle(`${dogName} nabbed your dropped ${itemLabel}!`, 2.5);
      },
      onCourtshipStep: (mateName, stepText) => {
        this.missions.showSubtitle(`${mateName}: ${stepText}`, 3.0);
      },
      onRomanceComplete: (mateName) => {
        this.save.hasPuppy = true;
        this.save.stats.puppiesRaised += 1;
        this.chintu.health = 100;
        this.chintu.stamina = 100;
        this.missions.addProgress('gully_romance', 1);
        this.missions.showBanner(
          'Street Pack Formed! ♥',
          `Chintu & ${mateName} welcomed little pup Chotu!`,
          'story',
          4.8
        );
        this.missions.checkStatsAchievements();
      },
    });

    await Promise.all([
      this.world.build(this.settings.graphicsQuality),
      this.chintu.init(this.save.cosmetics),
      this.interactions.populateItems(this.physics),
      this.npcs.populate(this.save.hasPuppy),
    ]);

    // Ensure saved player position is never trapped inside any building collider or below footpaths!
    this.chintu.position.y = Math.max(
      this.chintu.position.y,
      getWalkableSurfaceY(this.chintu.position.x, this.chintu.position.z)
    );
    this.physics.teleportPlayer(this.chintu.position);
    this.chintu.root.position.copy(this.chintu.position);

    this.scene.add(this.chintu.root);
    this.camRig.snapTo(this.chintu.position);

    this.detachInput = this.input.attach(this.renderer.domElement);
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('beforeunload', this.handleBeforeUnload);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.applyGraphicsQuality(this.settings.graphicsQuality);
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

  private raiseWantedHeat(delta: number): void {
    this.wantedHeat = Math.min(3.5, this.wantedHeat + delta);
    const nextStars = this.wantedHeat >= 2.6 ? 3 : this.wantedHeat >= 1.7 ? 2 : 1;
    if (nextStars > this.wantedStars) {
      this.wantedStars = nextStars;
      if (this.wantedStars === 3 && !this.catcherSummoned) {
        this.catcherSummoned = true;
        this.npcs.summonThreeStarCatcher();
        this.missions.showBanner(
          '★★★ WANTED: LEVEL 3',
          'Municipal Dog Catcher Vikram is hunting Chintu!',
          'knockout',
          3.4
        );
      }
    }
    this.wantedEscapeTimer = 4.6;
  }

  private updateWantedState(dt: number): void {
    if (this.wantedStars <= 0) return;
    const chases = this.npcs.getActiveChaseCount();
    if (chases > 0) {
      const floorStars = chases >= 2 ? 3 : 1;
      if (floorStars > this.wantedStars) {
        this.wantedStars = floorStars;
        this.wantedHeat = Math.max(this.wantedHeat, floorStars);
      }
      if (this.wantedStars === 3 && !this.catcherSummoned) {
        this.catcherSummoned = true;
        this.npcs.summonThreeStarCatcher();
      }
      this.wantedEscapeTimer = 4.6;
    } else {
      this.wantedEscapeTimer -= dt;
      if (this.wantedEscapeTimer <= 0) {
        const reward = 14 * this.wantedStars;
        this.missions.addReputation(reward);
        this.missions.showSubtitle(`Wanted Stars cleared! +${reward} REP clean getaway!`, 2.5);
        this.wantedStars = 0;
        this.wantedHeat = 0;
        this.wantedEscapeTimer = 0;
        this.catcherSummoned = false;
        this.hadShopkeeperChase = false;
      }
    }
  }

  private triggerKnockout(): void {
    this.knockoutTimer = 2.6;
    this.wantedStars = 0;
    this.wantedHeat = 0;
    this.wantedEscapeTimer = 0;
    this.catcherSummoned = false;
    this.hadShopkeeperChase = false;
    this.missions.showBanner(
      'CHINTU KNOCKED OUT!',
      'Waking up outside Raju Bhai Chai Bandi...',
      'knockout',
      2.6
    );
  }

  public startNewGame(): void {
    this.audio.unlock();
    this.audio.playUiClick();
    this.save = createInitialSave();
    SaveManager.writeSave(this.save);
    this.missions.save = this.save;
    this.wantedStars = 0;
    this.wantedHeat = 0;
    this.wantedEscapeTimer = 0;
    this.catcherSummoned = false;
    this.hadShopkeeperChase = false;
    this.comedyEventTimer = 18;
    this.chintu.applyCosmetics(this.save.cosmetics);
    this.resetPlayerPosition();
    this.setMode('playing');
    this.playStoryChapterScene(1);
    this.syncMissionBeacon();
  }

  public playStoryChapterScene(chapterNum: number): void {
    if (chapterNum >= 7) {
      this.storyScene = {
        chapter: EPILOGUE_STORY.chapter,
        title: EPILOGUE_STORY.title,
        speaker: EPILOGUE_STORY.speaker,
        line: EPILOGUE_STORY.line,
        camPos: new THREE.Vector3(this.chintu.position.x + 3.4, 2.2, this.chintu.position.z + 3.8),
        lookAt: new THREE.Vector3(this.chintu.position.x, 0.55, this.chintu.position.z),
        timer: 5.5,
      };
      this.emitHud();
      return;
    }
    const ch = STORY_CHAPTERS.find((c) => c.chapter === chapterNum);
    if (!ch) return;
    this.storyScene = {
      chapter: ch.chapter,
      title: ch.title,
      speaker: ch.speaker,
      line: ch.introLine,
      camPos: new THREE.Vector3(...ch.cameraPos),
      lookAt: new THREE.Vector3(...ch.lookAt),
      timer: chapterNum === 1 ? 4.4 : 3.4,
    };
    this.emitHud();
  }

  public skipStoryScene(): void {
    if (!this.storyScene) return;
    this.storyScene = null;
    this.camRig.endStoryShot();
    this.emitHud();
  }

  private triggerRandomComedyScene(): void {
    const slot = this.comedyIndex % 5;
    this.comedyIndex += 1;

    if (slot === 0 && this.npcs.triggerCowRoadblock()) {
      this.missions.showSubtitle(pickRandom(STREET_SCENE_LINES.cowRoadblock), 4.0);
      return;
    }

    if (slot === 1) {
      const roadPos = this.world.getScooterRoadDropPos();
      if (roadPos) {
        void this.interactions
          .spawnLootDrop('chicken', roadPos.x, roadPos.z, 'main_road')
          .then((item) => this.npcs.onPlayerDroppedItem(item));
        this.missions.showSubtitle(pickRandom(STREET_SCENE_LINES.droppedOrder), 3.6);
        return;
      }
    }

    if (slot === 2) {
      const giverPos = this.npcs.triggerFriendlyBiscuitShower(this.chintu.position);
      if (giverPos) {
        this.interactions.spawnThrownBiscuit(giverPos, this.chintu.position);
        const offset = new THREE.Vector3(this.chintu.position.x + 1.2, 0, this.chintu.position.z - 0.8);
        this.interactions.spawnThrownBiscuit(giverPos, offset);
        this.missions.showSubtitle(pickRandom(STREET_SCENE_LINES.biscuitRain), 3.6);
        return;
      }
    }

    if (slot === 3 && this.npcs.triggerCatRoast(this.chintu.position)) {
      this.missions.showSubtitle(pickRandom(STREET_SCENE_LINES.catRoast), 3.4);
      return;
    }

    if (this.npcs.triggerBabuComedyMonologue()) {
      this.missions.showSubtitle('Check Babu Broiler—he is losing his mind at the grill!', 3.2);
    } else if (this.npcs.triggerCowRoadblock()) {
      this.missions.showSubtitle(pickRandom(STREET_SCENE_LINES.cowRoadblock), 3.8);
    }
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
    this.setMode('playing');
  }

  private resetPlayerPosition(): void {
    const start = new THREE.Vector3(-4, 0.05, 8.5);
    this.chintu.position.copy(start);
    this.chintu.health = 100;
    this.chintu.hunger = 82;
    this.chintu.stamina = 100;
    this.chintu.isKnockedOut = false;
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
    this.deliveredSlippers.clear();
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
      // On mobile GPUs, use crisp ground contact shadows in Medium so frame rate stays silky 50-60 FPS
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
        this.npcs.update(dt * 0.5, this.chintu.position, 0);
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
    this.updateWantedState(dt);

    // Handle knockout recovery (wake safely on open sidewalk in front of Chai Bandi!)
    if (this.chintu.isKnockedOut) {
      this.knockoutTimer -= dt;
      if (this.knockoutTimer <= 0) {
        const wakePos = new THREE.Vector3(-9, 0.05, -9.8);
        this.chintu.isKnockedOut = false;
        this.chintu.health = 65;
        this.chintu.hunger = Math.max(50, this.chintu.hunger);
        this.chintu.stamina = 100;
        this.chintu.position.copy(wakePos);
        this.physics.teleportPlayer(wakePos);
        this.camRig.snapTo(wakePos);
      }
      this.chintu.update(dt, inputSnap, this.camRig.yaw, this.physics);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    const { speed } = this.chintu.update(dt, inputSnap, this.camRig.yaw, this.physics);

    if (this.chintu.animState === 'sleep') {
      this.missions.unlockAchievement('unbothered_dog');
      if (!this.wasSleeping) {
        this.wasSleeping = true;
        this.missions.showSubtitle(pickRandom(STREET_SCENE_LINES.napRoast), 3.4);
      }
    } else {
      this.wasSleeping = false;
    }

    if (this.npcs.getActiveChaseCount() === 0 && !this.chintu.isKnockedOut) {
      this.comedyEventTimer -= dt;
      if (this.comedyEventTimer <= 0) {
        this.comedyEventTimer = 28 + Math.random() * 10;
        this.triggerRandomComedyScene();
      }
    }

    if (inputSnap.barkPressed) {
      const inAction =
        this.npcs.getActiveChaseCount() > 0 ||
        this.npcs.dogs.some((d) => d.state === 'rival_challenge');
      this.chintu.triggerBark(speed > 5.2 || inAction);
      this.save.stats.barks += 1;
      this.physics.pushNearbyProps(this.chintu.position, 2.3, 2.2, 1.4, (prop) =>
        this.handlePropKnock(prop.kind)
      );
      this.npcs.onPlayerBark(this.chintu.position, false);
      const bikerPos = this.world.barkAtNearbyBiker(this.chintu.position);
      if (bikerPos) {
        this.save.stats.bikersChased += 1;
        this.missions.addProgress('bark_at_bikers', 1);
        this.missions.addReputation(14);
        this.raiseWantedHeat(0.6);
        this.autoHonkBubble = {
          pos: bikerPos,
          text: pickRandom(SHOPKEEPER_LINES.bikerPanic),
          timer: 2.3,
        };
      } else {
        const vehiclePos = this.world.barkAtNearbyVehicleHonk(this.chintu.position);
        if (vehiclePos) {
          this.save.stats.autosHonked += 1;
          this.autoHonkBubble = {
            pos: vehiclePos,
            text: pickRandom(SHOPKEEPER_LINES.autoHonk),
            timer: 2.0,
          };
        }
      }
      this.camRig.triggerShake(0.08, 0.14);
    }

    if (inputSnap.bitePressed) {
      this.chintu.triggerBite();
      const res = this.npcs.onPlayerBite(this.chintu.position);
      if (res.stunnedHuman || res.hitRival) {
        this.missions.addReputation(10);
        if (res.stunnedHuman) this.raiseWantedHeat(1.0);
        this.camRig.triggerShake(0.14, 0.18);
      }
    }

    if (inputSnap.markPressed) {
      const nearPole = this.world.territoryPoles.some(
        (p) => distXZ(p.x, p.z, this.chintu.position.x, this.chintu.position.z) < 2.5
      );
      this.chintu.triggerMark();
      this.save.stats.territoriesMarked += 1;
      this.missions.addReputation(nearPole ? 8 : 3);
      this.npcs.triggerTerritoryReaction(this.chintu.position);
      this.missions.showSubtitle(
        nearPole ? 'Marked street pole! Chintupuram knows who runs this block!' : 'Marked territory!',
        2.4
      );
    }

    if (inputSnap.howlPressed) {
      this.chintu.triggerHowl();
      this.npcs.onPlayerBark(this.chintu.position, true);
    }

    if (inputSnap.sniffPressed) {
      this.chintu.triggerSniff();
    }

    if (inputSnap.unfollowPressed) {
      const res = this.npcs.togglePackFollowNearby(this.chintu.position);
      if (res.mode === 'unfollow') {
        this.audio.playBark(0.95, 0.35);
        this.missions.showSubtitle(`Told ${res.name} to unfollow & chill here! (Press U anytime to call back)`, 2.8);
      } else if (res.mode === 'follow') {
        this.audio.playBark(1.05, 0.42);
        this.missions.showSubtitle(`Recalled ${res.name} back to Chintu's Street Pack!`, 2.5);
      }
      this.emitHud();
    }

    if (inputSnap.emotePressed === 'beg' || inputSnap.emotePressed === 'roll') {
      this.npcs.onPlayerTrick(this.chintu.position, inputSnap.emotePressed);
    }

    if (inputSnap.dropPressed && this.carriedItem) {
      this.dropCarriedItem();
    }

    const nearItem = this.interactions.findNearestInteractable(this.chintu.position, 2.3);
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

    if (this.world.weather === 'monsoon' && Math.random() < dt * 0.15) {
      this.chintu.setWet();
    }

    this.physicsAccum += dt;
    while (this.physicsAccum >= 1 / 60) {
      this.physics.step(this.chintu.position, speed, (prop) => this.handlePropKnock(prop.kind));
      this.physicsAccum -= 1 / 60;
    }

    this.interactions.update(dt, this.chintu.sniffTimer > 0, now * 0.001);
    this.npcs.update(dt, this.chintu.position, speed);

    this.world.update(
      dt,
      this.chintu.position,
      this.settings.weatherMode,
      (vPos) => {
        this.save.stats.autosHonked += 1;
        this.camRig.triggerShake(0.12, 0.2);
        this.autoHonkBubble = {
          pos: vPos,
          text: pickRandom(SHOPKEEPER_LINES.autoHonk),
          timer: 2.0,
        };
        this.missions.checkStatsAchievements();
      },
      (vPos) => {
        if (this.vehicleBumpCd <= 0) {
          this.vehicleBumpCd = 2.0;
          const ko = this.chintu.takeDamage(18, vPos);
          this.camRig.triggerShake(0.22, 0.25);
          this.missions.showSubtitle('Watch out for MG Bazaar traffic!', 2.4);
          if (ko) this.triggerKnockout();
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

  private handlePropKnock(kind: string): void {
    this.audio.playImpact(kind === 'bucket' ? 'bucket' : kind === 'chair' ? 'wood' : 'thud', 0.7);
    this.camRig.triggerShake(0.09, 0.16);
    this.save.stats.bucketsKnocked += 1;
    this.missions.addReputation(5);
    const area = this.world.getAreaAt(this.chintu.position.x, this.chintu.position.z);
    if (kind === 'bucket' && area === 'colony') {
      this.missions.addProgress('watchman_problem', 1);
      this.npcs.triggerBucketChaos(area);
    }
    this.missions.checkStatsAchievements();
  }

  private async handleInteract(nearItem: WorldItem | null): Promise<void> {
    // 1. Check connectable / mateable dog nearby first (when not holding food to eat)
    const dogTarget = this.npcs.findConnectableDogNearby(this.chintu.position);
    if (dogTarget && (!this.carriedItem || !this.carriedItem.isFood)) {
      const res = await this.npcs.connectOrCourtDog(dogTarget, this.chintu.position);
      if (res === 'need_tasks') {
        this.missions.showSubtitle(
          `${dogTarget.name}: ${this.npcs.getCourtshipStatusText(dogTarget)}`,
          3.8
        );
      }
      return;
    }

    // 2. If carrying food, pressing E eats it!
    if (this.carriedItem && this.carriedItem.isFood) {
      const eaten = this.carriedItem;
      this.chintu.feed(eaten.nutrition, eaten.healthBonus);
      this.save.stats.foodEaten += 1;
      this.missions.addReputation(8);
      if (eaten.category === 'chicken') {
        this.missions.addProgress('great_chicken_heist', 1);
      } else if (eaten.category === 'golden_platter') {
        this.missions.addProgress('babu_alley_platter', 1);
      } else if (eaten.category === 'biscuit') {
        if (eaten.id.startsWith('thrown_biscuit')) {
          this.save.stats.biscuitsCaught += 1;
          this.missions.addProgress('biscuit_catcher', 1);
        } else {
          this.missions.addProgress('steal_biscuit', 1);
        }
      }
      this.interactions.consumeItem(eaten);
      this.carriedItem = null;
      this.chintu.setCarriedItem(null);
      this.missions.checkStatsAchievements();
      return;
    }

    if (!nearItem) return;

    // 3. Trash can raid!
    if (nearItem.category === 'trashcan') {
      if (nearItem.raided) return;
      this.audio.playImpact('bucket', 0.85);
      this.camRig.triggerShake(0.14, 0.2);
      this.chintu.triggerEmote('dig');
      await this.interactions.raidTrashCan(nearItem);
      this.save.stats.trashRaided += 1;
      this.missions.addProgress('trash_king', 1);
      this.missions.addReputation(8);
      this.missions.showSubtitle('Raided Trash Can! Sniff/eat the spilled scraps!', 2.6);
      if (Math.random() < 0.3) this.audio.playCatMeow(true);
      this.missions.checkStatsAchievements();
      return;
    }

    if (nearItem.category === 'water') {
      this.chintu.feed(12, 12);
      this.chintu.setWet();
      this.audio.playSplash();
      this.missions.showSubtitle('Refreshing drink! Press 5 to shake water off.', 2.4);
      return;
    }

    if (nearItem.category === 'cache' || nearItem.category === 'dig_spot') {
      if (nearItem.dugUp) return;
      nearItem.dugUp = true;
      nearItem.mesh.visible = false;
      this.chintu.triggerEmote('dig');
      this.save.stats.digsCompleted += 1;
      this.chintu.feed(nearItem.nutrition, nearItem.healthBonus);
      this.missions.addReputation(18);
      if (nearItem.id === 'hidden_food_cache') {
        this.missions.addProgress('hidden_food_cache', 1);
      } else {
        this.missions.showSubtitle('Found a buried bone treat!', 2.5);
      }
      return;
    }

    if (this.carriedItem) {
      this.dropCarriedItem();
    }

    nearItem.carriedBy = 'chintu';
    nearItem.mesh.visible = false;
    this.carriedItem = nearItem;
    const visualClone = this.interactions.createCarriedMeshClone(nearItem);
    this.chintu.setCarriedItem(nearItem.label, visualClone);
    this.audio.playPickup();

    if (nearItem.category === 'chicken' || nearItem.category === 'golden_platter') {
      this.save.stats.chickenStolen += 1;
      this.missions.addReputation(12);
    } else if (nearItem.category === 'slipper') {
      this.save.stats.slippersStolen += 1;
      this.missions.addReputation(10);
    }

    if (nearItem.isStealable) {
      const area = this.world.getAreaAt(this.chintu.position.x, this.chintu.position.z);
      this.npcs.triggerTheftReaction(
        nearItem.ownerNpcId,
        this.chintu.isSneaking,
        area,
        nearItem.category === 'golden_platter'
      );
      if (!this.chintu.isSneaking || nearItem.category === 'golden_platter') {
        this.raiseWantedHeat(nearItem.category === 'golden_platter' ? 1.5 : 0.85);
      }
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

    if (item.isFood || item.category === 'slipper') {
      this.npcs.onPlayerDroppedItem(item);
    }

    const dropArea = this.world.getAreaAt(dropX, dropZ);
    if (item.category === 'slipper' && dropArea === 'park' && !this.deliveredSlippers.has(item.id)) {
      this.deliveredSlippers.add(item.id);
      this.missions.addProgress('stolen_slippers', 1);
      this.missions.showSubtitle('Dropped chappal in Gully Park!', 2.5);
    }
  }

  public triggerMobileEmote(emote: DogEmote): void {
    this.input.triggerEmote(emote);
    if (emote === 'beg' || emote === 'roll') {
      this.npcs.onPlayerTrick(this.chintu.position, emote);
    }
  }

  public emitHud(): void {
    const area = this.world.getAreaAt(this.chintu.position.x, this.chintu.position.z);
    const rank = getRankForRep(this.save.reputation);
    const near = this.interactions?.findNearestInteractable(this.chintu.position, 2.3) ?? null;
    const nearDog = this.npcs?.findConnectableDogNearby(this.chintu.position) ?? null;
    const chases = this.npcs?.getActiveChaseCount() ?? 0;

    let interactPrompt: string | null = null;
    let secondaryPrompt: string | null = null;

    if (this.carriedItem) {
      if (this.carriedItem.isFood) {
        interactPrompt = `[E] Eat ${this.carriedItem.label}`;
      }
      secondaryPrompt = `[X] Drop ${this.carriedItem.label}`;
    }

    if (!interactPrompt && nearDog) {
      if (nearDog.isMateable) {
        interactPrompt =
          nearDog.affection >= 100
            ? `[E] Mate with ${nearDog.name} ♥`
            : `${nearDog.name} (${this.npcs.getCourtshipStatusText(nearDog)})`;
      } else {
        interactPrompt = `[E] Connect with ${nearDog.name} (Pack Ally)`;
      }
    }

      if (!interactPrompt && near) {
      if (near.category === 'chicken' || near.category === 'golden_platter') {
        interactPrompt = `[E] Steal ${near.label}!`;
      } else if (near.category === 'biscuit') {
        interactPrompt = `[E] Snatch ${near.label}!`;
      } else if (near.category === 'trashcan') {
        interactPrompt = `[E] Raid Street Trash Can`;
      } else if (near.category === 'slipper') {
        interactPrompt = `[E] Steal ${near.label}`;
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
      if (nearDog?.isMateable && !nearDog.mated && followingCount > 0) {
        secondaryPrompt = '[U] Dismiss Pack for Privacy';
      } else if (packDog) {
        secondaryPrompt = packDog.following
          ? `[U] Unfollow ${packDog.name}`
          : `[U] Call ${packDog.name} to Follow`;
      }
    }

    // Crisp speech bubbles & rival HP pips ONLY for close, active interactions
    const bubbles: SpeechBubble[] = [];
    const rivalPips: RivalPipOverlay[] = [];
    if (this.mode === 'playing') {
      const w = this.host.clientWidth || window.innerWidth;
      const h = this.host.clientHeight || window.innerHeight;
      const proj = new THREE.Vector3();

      const pushBubble = (
        id: string,
        speaker: string,
        text: string | null,
        pos: THREE.Vector3,
        yOff: number,
        tone: SpeechBubble['tone']
      ) => {
        if (!text || bubbles.length >= 2) return;
        if (distXZ(pos.x, pos.z, this.chintu.position.x, this.chintu.position.z) > 15) return;
        proj.set(pos.x, pos.y + yOff, pos.z).project(this.camera);
        if (proj.z > 1) return;
        bubbles.push({
          id,
          speaker,
          text,
          worldX: pos.x,
          worldY: pos.y + yOff,
          worldZ: pos.z,
          screenX: (proj.x * 0.5 + 0.5) * w,
          screenY: (-proj.y * 0.5 + 0.5) * h,
          visible: true,
          tone,
        });
      };

      for (const npc of this.npcs.humans) {
        pushBubble(npc.id, npc.name, npc.speechText, npc.position, 2.05, npc.speechTone);
      }
      for (const dog of this.npcs.dogs) {
        pushBubble(dog.id, dog.name, dog.speechText, dog.position, 1.05, 'animal');
        if (
          dog.state === 'rival_challenge' &&
          distXZ(dog.position.x, dog.position.z, this.chintu.position.x, this.chintu.position.z) <= 20
        ) {
          proj.set(dog.position.x, dog.position.y + 1.08, dog.position.z).project(this.camera);
          if (proj.z <= 1) {
            rivalPips.push({
              id: dog.id,
              name: dog.name,
              hp: dog.rivalHp,
              maxHp: dog.maxHp,
              screenX: (proj.x * 0.5 + 0.5) * w,
              screenY: (-proj.y * 0.5 + 0.5) * h,
            });
          }
        }
      }
      for (const cat of this.npcs.cats) {
        pushBubble(cat.id, cat.name, cat.speechText, cat.position, 0.85, 'animal');
      }
      if (this.npcs.cow?.speechText) {
        pushBubble('cow_lakshmi', 'Lakshmi the Cow', this.npcs.cow.speechText, this.npcs.cow.pos, 1.55, 'funny');
      }
      if (this.autoHonkBubble) {
        pushBubble(
          'auto_honk',
          'Auto Driver',
          this.autoHonkBubble.text,
          this.autoHonkBubble.pos,
          0.9,
          'angry'
        );
      }
    }

    // Minimap blips for GTA-style radar
    const blips: MinimapBlip[] = [];
    const activeMission = MISSIONS.find((m) => m.id === this.save.activeMissionId);
    if (activeMission?.markerPos) {
      blips.push({
        x: activeMission.markerPos[0],
        z: activeMission.markerPos[1],
        kind: 'mission',
      });
    }
    if (this.npcs) {
      for (const h of this.npcs.humans) {
        if (h.state === 'chase') blips.push({ x: h.position.x, z: h.position.z, kind: 'chaser' });
      }
      for (const d of this.npcs.dogs) {
        if (d.isMateable && !d.mated) blips.push({ x: d.position.x, z: d.position.z, kind: 'mate' });
        else if (d.state === 'rival_challenge') blips.push({ x: d.position.x, z: d.position.z, kind: 'chaser' });
      }
    }
    if (this.world) {
      for (const v of this.world.vehicles) {
        if (v.kind === 'scooter') {
          const vx = v.axis === 'x' ? v.pos : v.lanePos;
          const vz = v.axis === 'z' ? v.pos : v.lanePos;
          blips.push({ x: vx, z: vz, kind: 'biker' });
        }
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

    const wantedStars = this.wantedStars;
    const wantedEscaping = this.wantedStars > 0 && chases === 0;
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

    const snap: GameHudSnapshot = {
      mode: this.mode,
      area,
      areaName: AREA_NAMES[area],
      health: Math.round(this.chintu.health),
      hunger: Math.round(this.chintu.hunger),
      stamina: Math.round(this.chintu.stamina),
      reputation: this.save.reputation,
      mischiefXp: this.save.mischiefXp,
      wantedStars,
      wantedEscaping,
      packCount,
      followingCount,
      rankTitle: rank.title,
      nextRankRep: rank.nextRep,
      animState: this.chintu.animState,
      carriedItemLabel: this.carriedItem?.label ?? null,
      carriedItemCategory: this.carriedItem?.category ?? null,
      interactPrompt,
      secondaryPrompt,
      subtitleText: this.missions.subtitle,
      activeChaseCount: chases,
      isWet: this.chintu.isWet,
      isSniffing: this.chintu.sniffTimer > 0,
      isSneaking: this.chintu.isSneaking,
      isKnockedOut: this.chintu.isKnockedOut,
      damageFlash: this.chintu.damageFlash,
      hasPuppy: this.save.hasPuppy,
      storyChapter: this.save.storyChapter,
      timeOfDay: this.world?.timeOfDay ?? 'afternoon',
      weather: this.world?.weather ?? 'sunny',
      activeMissionId: this.save.activeMissionId,
      missions: this.save.missions,
      unlockedAchievements: this.save.unlockedAchievements,
      unlockedCosmetics: this.save.unlockedCosmetics,
      stats: { ...this.save.stats },
      playerPos: [this.chintu.position.x, this.chintu.position.y, this.chintu.position.z],
      cameraYaw: this.camRig.yaw,
      minimapBlips: blips,
      speechBubbles: bubbles,
      rivalPips,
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
