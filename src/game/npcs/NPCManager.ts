import * as THREE from 'three';
import {
  AUNTY_BANTER_PAIRS,
  AUNTY_CUTE_LINE,
  AUNTY_SLIPPER_LINE,
  BABU_LINES,
  BILLI_LINES,
  LAKSHMI_LINES,
  MUNNA_LINES,
  PAVAN_LINES,
  PEDESTRIAN_ANNOYED_LINES,
  PEDESTRIAN_FRIENDLY_LINES,
  PICKUP_QUIPS,
  RAJU_LINES,
  RAMU_LINES,
  VENDOR_LINES,
} from '../../data/comedy';
import { AreaId, SpeechBubble, SubtitleCue } from '../../types/game';
import { clamp, distXZ, lerpAngle, pickRandom } from '../../utils/math';
import { AssetManager } from '../assets/AssetManager';
import { AudioManager } from '../audio/AudioManager';
import { WorldItem } from '../interactions/InteractionSystem';
import {
  LAKSHMI_GATE_POS,
  LAKSHMI_SNACK_TARGET,
  PARKED_AUTO_POS,
  PODIUM_POS,
  RACE_CHECKPOINTS,
  getWalkableSurfaceY,
} from '../world/ChintupuramWorld';
import { TextureFactory } from '../world/TextureFactory';

export type HumanRole =
  | 'babu'
  | 'raju'
  | 'watchman'
  | 'pavan'
  | 'child'
  | 'aunty'
  | 'customer'
  | 'vendor'
  | 'helper'
  | 'pedestrian';

export type HumanTemperament = 'feeder' | 'grumpy' | 'kid' | 'enforcer' | 'gossip';

export type HumanState =
  | 'idle'
  | 'walking'
  | 'working'
  | 'talking'
  | 'curious'
  | 'startled'
  | 'annoyed'
  | 'suspicious'
  | 'angry'
  | 'chase'
  | 'tired'
  | 'friendly'
  | 'recovering'
  | 'celebrate';

interface BoneRest {
  obj: THREE.Object3D;
  rest: THREE.Quaternion;
}

interface HumanBones {
  armL?: BoneRest;
  armR?: BoneRest;
  lowerArmL?: BoneRest;
  lowerArmR?: BoneRest;
  handR?: THREE.Object3D;
  legL?: BoneRest;
  legR?: BoneRest;
  head?: BoneRest;
  torso?: BoneRest;
}

export interface HumanMemory {
  metPlayer: boolean;
  visits: number;
  theftsWitnessed: number;
  escapesCount: number;
  timesFedPlayer: number;
  lastPrankType: string | null;
}

export interface HumanNpc {
  id: string;
  name: string;
  role: HumanRole;
  temperament: HumanTemperament;
  mood: 'calm' | 'happy' | 'irritated' | 'alarmed' | 'exhausted';
  voicePitch: number;
  mesh: THREE.Object3D;
  bones: HumanBones;
  position: THREE.Vector3;
  homePos: THREE.Vector3;
  lookTarget: THREE.Vector3 | null;
  distractTarget: THREE.Vector3 | null;
  knockVel: THREE.Vector2;
  waypoints: THREE.Vector3[];
  wpIndex: number;
  yaw: number;
  state: HumanState;
  stateTimer: number;
  chaseTimer: number;
  chaseCooldown: number;
  tagCooldown: number;
  biscuitCd: number;
  blockReactCd: number;
  dialogueCd: number;
  barkAnnoyance: number;
  annoyDecay: number;
  droppedPanicLoot: boolean;
  animTime: number;
  memory: HumanMemory;
  partnerId?: string;
  speechText: string | null;
  speechTimer: number;
  speechTone: 'angry' | 'friendly' | 'funny' | 'curious';
}

export interface DogNpc {
  id: string;
  name: string;
  personality: 'playful' | 'dramatic' | 'sleepy' | 'competitive' | 'chill';
  mesh: THREE.Object3D;
  bandanaMesh?: THREE.Mesh;
  mixer: THREE.AnimationMixer | null;
  actions: Map<string, THREE.AnimationAction>;
  currentClip: string;
  position: THREE.Vector3;
  homePos: THREE.Vector3;
  knockVel: THREE.Vector2;
  yaw: number;
  pitch: number;
  state:
    | 'roam'
    | 'sleep'
    | 'yield_stop'
    | 'friend_follow'
    | 'play'
    | 'steal_food'
    | 'race'
    | 'celebrate';
  raceCpIndex: number;
  raceSpeed: number;
  raceFinished: boolean;
  stateTimer: number;
  stopCd: number;
  playCd: number;
  befriended: boolean;
  following: boolean;
  targetFood: WorldItem | null;
  speechText: string | null;
  speechTimer: number;
}

export interface CatNpc {
  id: string;
  name: string;
  mesh: THREE.Group;
  tail: THREE.Object3D;
  legs: THREE.Group[];
  position: THREE.Vector3;
  homePos: THREE.Vector3;
  perchPos: THREE.Vector3;
  yaw: number;
  state: 'wander' | 'flee' | 'perched' | 'steal_fish' | 'friendly_sit';
  stateTimer: number;
  chasedCounted: boolean;
  roastCd: number;
  targetPos: THREE.Vector3 | null;
  speechText: string | null;
  speechTimer: number;
}

export interface PigeonNpc {
  mesh: THREE.Group;
  wingL: THREE.Mesh;
  wingR: THREE.Mesh;
  homePos: THREE.Vector3;
  position: THREE.Vector3;
  vel: THREE.Vector3;
  flying: boolean;
  flyTimer: number;
  phase: number;
}

interface FloatingParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  spin: number;
}

export interface NpcEventCallbacks {
  onChaseStarted: (npcId: string, npcName: string, role: HumanRole) => void;
  onChaseEscaped: (npcId: string, npcName: string, role: HumanRole) => void;
  onChaseCaught: (npcId: string, npcName: string, fromPos: THREE.Vector3) => void;
  onThrowBiscuit: (fromPos: THREE.Vector3, area: AreaId) => void;
  onDropItem: (kind: 'biscuit' | 'slipper' | 'chicken' | 'bone', pos: THREE.Vector3) => void;
  onBallReturnedToMunna: () => void;
  onCatInteraction: (catId: string, kind: 'chased' | 'calm_sit' | 'fish_stolen') => void;
  onDogBefriended: (dogId: string, dogName: string) => void;
  onDogStoleFood: (dogName: string, itemLabel: string) => void;
  onDogPlayInteraction: (dogName: string) => void;
  onRivalRaceFinish: (dogName: string) => void;
  onSubtitleCue: (cue: SubtitleCue, duration?: number) => void;
  onWatchmanDistracted: () => void;
  onCowMovedCalmly: () => void;
  onBabuSuspicionChanged: (suspicion: number) => void;
  onRajuFriendshipChanged: (level: number) => void;
}

export class NPCManager {
  public humans: HumanNpc[] = [];
  public dogs: DogNpc[] = [];
  public cats: CatNpc[] = [];
  public pigeons: PigeonNpc[] = [];
  public cow: {
    mesh: THREE.Object3D;
    mixer: THREE.AnimationMixer | null;
    walkAction: THREE.AnimationAction | null;
    idleAction: THREE.AnimationAction | null;
    pos: THREE.Vector3;
    homePos: THREE.Vector3;
    gatePos: THREE.Vector3;
    roadPos: THREE.Vector3;
    snackPos: THREE.Vector3;
    state: 'graze' | 'gate_block' | 'roadblock' | 'move_to_snack' | 'return';
    stateTimer: number;
    yaw: number;
    mooCd: number;
    dialogueCd: number;
    speechText: string | null;
    speechTimer: number;
  } | null = null;

  private particles: FloatingParticle[] = [];
  private shadowTex = TextureFactory.createContactShadowTexture();
  private scene: THREE.Scene;
  private assets: AssetManager;
  private audio: AudioManager;
  private callbacks: NpcEventCallbacks;
  private qTmp = new THREE.Quaternion();
  private eTmp = new THREE.Euler();
  private banterTimer = 8;
  private raceActive = false;

  constructor(
    scene: THREE.Scene,
    assets: AssetManager,
    audio: AudioManager,
    callbacks: NpcEventCallbacks
  ) {
    this.scene = scene;
    this.assets = assets;
    this.audio = audio;
    this.callbacks = callbacks;
  }

  private addContactShadow(parent: THREE.Object3D, width: number, depth: number): void {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(width, depth),
      new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, depthWrite: false })
    );
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.025;
    parent.add(m);
  }

  public async populate(worldFlags?: {
    rajuFriendship?: number;
    babuSuspicion?: number;
    ramuPatience?: number;
  }): Promise<void> {
    // 1. Key Named Humans + Neighbourhood Cast
    await this.spawnHuman({
      id: 'babu',
      name: 'Babu Bhai',
      role: 'babu',
      temperament: 'enforcer',
      voicePitch: 0.85,
      model: '/assets/models/characters/Man_Shopkeeper.glb',
      height: 1.72,
      home: new THREE.Vector3(16, 0, -11.4),
      waypoints: [new THREE.Vector3(14.8, 0, -11.4), new THREE.Vector3(17.5, 0, -11.4)],
      initialThefts: worldFlags?.babuSuspicion ?? 0,
    });

    await this.spawnHuman({
      id: 'babu_helper',
      name: 'Srinu (Helper)',
      role: 'helper',
      temperament: 'feeder',
      voicePitch: 1.05,
      model: '/assets/models/characters/Man_Worker.glb',
      height: 1.64,
      home: new THREE.Vector3(19.2, 0, -13.5),
      waypoints: [new THREE.Vector3(19.2, 0, -13.5), new THREE.Vector3(18.6, 0, -15.2)],
    });

    await this.spawnHuman({
      id: 'raju',
      name: 'Raju Bhai',
      role: 'raju',
      temperament: 'feeder',
      voicePitch: 0.96,
      model: '/assets/models/characters/Man_Worker.glb',
      height: 1.7,
      home: new THREE.Vector3(-9, 0, -11.4),
      waypoints: [new THREE.Vector3(-10.2, 0, -11.4), new THREE.Vector3(-7.8, 0, -11.4)],
      initialFriend: worldFlags?.rajuFriendship ?? 0,
    });

    await this.spawnHuman({
      id: 'chai_cust_1',
      name: 'Gopal (Tea Regular)',
      role: 'customer',
      temperament: 'gossip',
      voicePitch: 0.92,
      model: '/assets/models/characters/Man_Casual2.glb',
      height: 1.71,
      home: new THREE.Vector3(-12.2, 0, -10.4),
      waypoints: [new THREE.Vector3(-12.2, 0, -10.4)],
      partnerId: 'raju',
    });

    await this.spawnHuman({
      id: 'ramu',
      name: 'Watchman Ramu',
      role: 'watchman',
      temperament: 'enforcer',
      voicePitch: 0.82,
      model: '/assets/models/characters/Man_Watchman.glb',
      height: 1.78,
      home: new THREE.Vector3(-21, 0, 16),
      waypoints: [
        new THREE.Vector3(-15, 0, 13.5),
        new THREE.Vector3(-27, 0, 13.5),
        new THREE.Vector3(-26, 0, 19.5),
        new THREE.Vector3(-18, 0, 19.5),
      ],
    });

    await this.spawnHuman({
      id: 'pavan',
      name: 'Auto Pavan',
      role: 'pavan',
      temperament: 'feeder',
      voicePitch: 0.94,
      model: '/assets/models/characters/Man_Casual.glb',
      height: 1.71,
      home: new THREE.Vector3(PARKED_AUTO_POS.x - 1.9, 0, PARKED_AUTO_POS.z - 0.5),
      waypoints: [
        new THREE.Vector3(PARKED_AUTO_POS.x - 1.9, 0, PARKED_AUTO_POS.z - 0.5),
        new THREE.Vector3(PARKED_AUTO_POS.x - 0.5, 0, PARKED_AUTO_POS.z - 1.3),
      ],
    });

    await this.spawnHuman({
      id: 'munna',
      name: 'Little Munna',
      role: 'child',
      temperament: 'kid',
      voicePitch: 1.38,
      model: '/assets/models/characters/Man_Casual.glb',
      height: 1.24,
      home: new THREE.Vector3(-22.5, 0, -16.5),
      waypoints: [
        new THREE.Vector3(-22.5, 0, -16.5),
        new THREE.Vector3(-26.5, 0, -18.5),
        new THREE.Vector3(-24.5, 0, -14.2),
      ],
    });

    await this.spawnHuman({
      id: 'aunty_rama',
      name: 'Rama Aunty',
      role: 'aunty',
      temperament: 'gossip',
      voicePitch: 1.24,
      model: '/assets/models/characters/Woman_Casual.glb',
      height: 1.63,
      home: new THREE.Vector3(-20.2, 0, 19.0),
      waypoints: [new THREE.Vector3(-20.2, 0, 19.0)],
      partnerId: 'aunty_kamala',
    });

    await this.spawnHuman({
      id: 'aunty_kamala',
      name: 'Kamala Aunty',
      role: 'aunty',
      temperament: 'gossip',
      voicePitch: 1.18,
      model: '/assets/models/characters/Woman_Formal.glb',
      height: 1.64,
      home: new THREE.Vector3(-21.9, 0, 19.0),
      waypoints: [new THREE.Vector3(-21.9, 0, 19.0)],
      partnerId: 'aunty_rama',
    });

    await this.spawnHuman({
      id: 'vendor_subbu',
      name: 'Sabzi Subbarao',
      role: 'vendor',
      temperament: 'grumpy',
      voicePitch: 0.9,
      model: '/assets/models/characters/Man_Shopkeeper.glb',
      height: 1.68,
      home: new THREE.Vector3(17.5, 0, 15.6),
      waypoints: [new THREE.Vector3(17.5, 0, 15.6), new THREE.Vector3(24.5, 0, 15.6)],
    });

    await this.spawnHuman({
      id: 'ped_lakshmi_aunty',
      name: 'Sita Aunty',
      role: 'pedestrian',
      temperament: 'feeder',
      voicePitch: 1.22,
      model: '/assets/models/characters/Woman_Casual.glb',
      height: 1.65,
      home: new THREE.Vector3(13, 0, 11.5),
      waypoints: [
        new THREE.Vector3(13, 0, 11.5),
        new THREE.Vector3(24, 0, 11.5),
        new THREE.Vector3(24, 0, 20),
        new THREE.Vector3(13, 0, 20),
      ],
    });

    await this.spawnHuman({
      id: 'ped_suresh',
      name: 'Suresh Uncle',
      role: 'pedestrian',
      temperament: 'grumpy',
      voicePitch: 0.88,
      model: '/assets/models/characters/Man_Casual2.glb',
      height: 1.73,
      home: new THREE.Vector3(-10, 0, 7.2),
      waypoints: [
        new THREE.Vector3(-10, 0, 7.2),
        new THREE.Vector3(12, 0, 7.2),
        new THREE.Vector3(12, 0, -7.2),
        new THREE.Vector3(-10, 0, -7.2),
      ],
    });

    // 2. Friendly Neighbourhood Street Dogs (Pack Allies & Race Buddies — No combat or breeding!)
    await this.spawnDog('sheru', 'Sheru', 'competitive', '/assets/models/animals/Husky.glb', new THREE.Vector3(-25, 0, -16), 'roam', 0.88, '#c68a4d');
    await this.spawnDog('bruno', 'Bruno', 'playful', '/assets/models/animals/Fox.glb', new THREE.Vector3(-31, 0, -19), 'roam', 0.96, '#5d4037');
    await this.spawnDog('kaalu', 'Kaalu', 'dramatic', '/assets/models/animals/Fox.glb', new THREE.Vector3(21, 0, -15.5), 'roam', 0.82, '#3b3330');
    await this.spawnDog('rocky', 'Rocky', 'competitive', '/assets/models/animals/Husky.glb', new THREE.Vector3(22, 0, 14), 'roam', 0.85, '#6d4c41');
    await this.spawnDog('moti', 'Moti', 'sleepy', '/assets/models/animals/ShibaInu.glb', new THREE.Vector3(-19, 0, 17), 'sleep', 0.98, '#b57b45');
    await this.spawnDog('pinky', 'Pinky', 'playful', '/assets/models/animals/ShibaInu.glb', new THREE.Vector3(-23, 0, -20), 'roam', 1.22, '#e8b478');

    // 3. Cats: Billi Rani (Mandiville / Park roving queen) & Ginger Paws (Park bench observer)
    this.spawnCat('cat_billi', 'Billi Rani', new THREE.Vector3(-34, 0, -19.5), new THREE.Vector3(32.5, 1.4, 20.0));
    this.spawnCat('cat_ginger', 'Ginger Paws', new THREE.Vector3(25, 0, 18), new THREE.Vector3(-33.88, 0.575, -22.0));

    // 4. Lakshmi the Cow (Philosophical Meditation Queen)
    const cowAsset = await this.assets.instantiate('/assets/models/animals/Cow.glb', 1.42);
    cowAsset.scene.position.set(10.5, 0, 12.5);
    cowAsset.scene.rotation.y = -0.7;
    this.addContactShadow(cowAsset.scene, 1.4, 2.0);
    this.scene.add(cowAsset.scene);
    let cowMixer: THREE.AnimationMixer | null = null;
    let cowWalk: THREE.AnimationAction | null = null;
    let cowIdle: THREE.AnimationAction | null = null;
    if (cowAsset.animations.length > 0) {
      cowMixer = new THREE.AnimationMixer(cowAsset.scene);
      const idleClip =
        cowAsset.animations.find((a) => a.name.includes('Eating')) ?? cowAsset.animations[0];
      const walkClip = cowAsset.animations.find((a) => a.name.includes('Walk')) ?? idleClip;
      cowIdle = cowMixer.clipAction(idleClip);
      cowWalk = cowMixer.clipAction(walkClip);
      cowIdle.play();
    }
    this.cow = {
      mesh: cowAsset.scene,
      mixer: cowMixer,
      walkAction: cowWalk,
      idleAction: cowIdle,
      pos: new THREE.Vector3(10.5, 0, 12.5),
      homePos: new THREE.Vector3(10.5, 0, 12.5),
      gatePos: LAKSHMI_GATE_POS.clone(),
      roadPos: new THREE.Vector3(7.5, 0, 1.8),
      snackPos: LAKSHMI_SNACK_TARGET.clone(),
      state: 'graze',
      stateTimer: 0,
      yaw: -0.7,
      mooCd: 0,
      dialogueCd: 0,
      speechText: null,
      speechTimer: 0,
    };

    // 5. Pigeons
    const pigeonSpots: [number, number][] = [
      [-18, -15],
      [-19, -14.2],
      [-17.4, -14.4],
      [-7.5, -9.2],
      [-6.8, -9.6],
      [-8.1, -9.9],
    ];
    for (const [px, pz] of pigeonSpots) {
      this.spawnPigeon(px, pz);
    }
  }

  private async spawnHuman(cfg: {
    id: string;
    name: string;
    role: HumanRole;
    temperament: HumanTemperament;
    voicePitch: number;
    model: string;
    height: number;
    home: THREE.Vector3;
    waypoints: THREE.Vector3[];
    partnerId?: string;
    initialThefts?: number;
    initialFriend?: number;
  }): Promise<void> {
    const asset = await this.assets.instantiate(cfg.model, cfg.height);
    const y0 = getWalkableSurfaceY(cfg.home.x, cfg.home.z);
    asset.scene.position.set(cfg.home.x, y0, cfg.home.z);
    this.addContactShadow(asset.scene, 0.85, 0.85);
    this.scene.add(asset.scene);

    const bones: HumanBones = {};
    asset.scene.traverse((o) => {
      if (o.name === 'UpperArmL') bones.armL = { obj: o, rest: o.quaternion.clone() };
      else if (o.name === 'UpperArmR') bones.armR = { obj: o, rest: o.quaternion.clone() };
      else if (o.name === 'LowerArmL') bones.lowerArmL = { obj: o, rest: o.quaternion.clone() };
      else if (o.name === 'LowerArmR') bones.lowerArmR = { obj: o, rest: o.quaternion.clone() };
      else if (o.name === 'HandR') bones.handR = o;
      else if (o.name === 'UpperLegL') bones.legL = { obj: o, rest: o.quaternion.clone() };
      else if (o.name === 'UpperLegR') bones.legR = { obj: o, rest: o.quaternion.clone() };
      else if (o.name === 'Head') bones.head = { obj: o, rest: o.quaternion.clone() };
      else if (o.name === 'Torso') bones.torso = { obj: o, rest: o.quaternion.clone() };
    });

    const isFixed = cfg.waypoints.length <= 1;
    const npc: HumanNpc = {
      id: cfg.id,
      name: cfg.name,
      role: cfg.role,
      temperament: cfg.temperament,
      mood: 'calm',
      voicePitch: cfg.voicePitch,
      mesh: asset.scene,
      bones,
      position: new THREE.Vector3(cfg.home.x, y0, cfg.home.z),
      homePos: cfg.home.clone(),
      lookTarget: null,
      distractTarget: null,
      knockVel: new THREE.Vector2(),
      waypoints: cfg.waypoints,
      wpIndex: 0,
      yaw: 0,
      state: isFixed ? (cfg.role === 'aunty' ? 'talking' : 'working') : 'walking',
      stateTimer: 3 + Math.random() * 4,
      chaseTimer: 0,
      chaseCooldown: 0,
      tagCooldown: 0,
      biscuitCd: 0,
      blockReactCd: 0,
      dialogueCd: 0,
      barkAnnoyance: 0,
      annoyDecay: 0,
      droppedPanicLoot: false,
      animTime: Math.random() * 6.28,
      partnerId: cfg.partnerId,
      memory: {
        metPlayer: false,
        visits: 0,
        theftsWitnessed: cfg.initialThefts ?? 0,
        escapesCount: 0,
        timesFedPlayer: cfg.initialFriend ?? 0,
        lastPrankType: null,
      },
      speechText: null,
      speechTimer: 0,
      speechTone: 'friendly',
    };
    this.humans.push(npc);
  }

  private async spawnDog(
    id: string,
    name: string,
    personality: DogNpc['personality'],
    modelUrl: string,
    home: THREE.Vector3,
    initialState: DogNpc['state'],
    pitch: number,
    coatTintHex?: string
  ): Promise<DogNpc> {
    const asset = await this.assets.instantiate(modelUrl, 0.56);
    const y0 = getWalkableSurfaceY(home.x, home.z);
    asset.scene.position.set(home.x, y0, home.z);
    this.addContactShadow(asset.scene, 0.72, 0.9);

    if (coatTintHex) {
      const col = new THREE.Color(coatTintHex);
      asset.scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          if (!Array.isArray(m.material) && (m.material as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
            const std = m.material.clone() as THREE.MeshStandardMaterial;
            const hsl = { h: 0, s: 0, l: 0 };
            std.color.getHSL(hsl);
            if (hsl.l > 0.25 && hsl.l < 0.78) std.color.copy(col);
            m.material = std;
          }
        }
      });
    }

    const bandana = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.022, 8, 16),
      new THREE.MeshStandardMaterial({
        color: personality === 'competitive' ? 0xf2a900 : personality === 'playful' ? 0x26a69a : 0x8d6e63,
        roughness: 0.45,
      })
    );
    bandana.rotation.x = Math.PI * 0.42;
    bandana.position.set(0, modelUrl.includes('Fox.glb') ? 0.4 : 0.43, modelUrl.includes('Fox.glb') ? 0.25 : 0.16);
    asset.scene.add(bandana);
    this.scene.add(asset.scene);

    let mixer: THREE.AnimationMixer | null = null;
    const actions = new Map<string, THREE.AnimationAction>();
    if (asset.animations.length > 0) {
      mixer = new THREE.AnimationMixer(asset.scene);
      for (const clip of asset.animations) {
        const short = clip.name.includes('|') ? clip.name.split('|')[1] : clip.name;
        actions.set(short, mixer.clipAction(clip));
      }
    }

    const dog: DogNpc = {
      id,
      name,
      personality,
      mesh: asset.scene,
      bandanaMesh: bandana,
      mixer,
      actions,
      currentClip: '',
      position: new THREE.Vector3(home.x, y0, home.z),
      homePos: home.clone(),
      knockVel: new THREE.Vector2(),
      yaw: Math.random() * Math.PI * 2,
      pitch,
      state: initialState,
      raceCpIndex: 0,
      raceSpeed: personality === 'competitive' ? 8.15 : 7.55,
      raceFinished: false,
      stateTimer: 4 + Math.random() * 5,
      stopCd: 0,
      playCd: 0,
      befriended: false,
      following: false,
      targetFood: null,
      speechText: null,
      speechTimer: 0,
    };
    this.playDogClip(dog, initialState === 'sleep' ? 'Death' : 'Idle', 1);
    this.dogs.push(dog);
    return dog;
  }

  private spawnCat(id: string, name: string, home: THREE.Vector3, perch: THREE.Vector3): void {
    const g = new THREE.Group();
    const furMat = new THREE.MeshStandardMaterial({
      color: id === 'cat_billi' ? 0xf57c00 : 0x37474f,
      roughness: 0.72,
    });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xfff8e1, roughness: 0.8 });
    const earInnerMat = new THREE.MeshStandardMaterial({ color: 0xf48fb1, roughness: 0.7 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: id === 'cat_billi' ? 0x76ff03 : 0xffd54f });
    const darkMat = new THREE.MeshBasicMaterial({ color: 0x111111 });

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.28, 4, 10), furMat);
    body.rotation.x = Math.PI / 2;
    body.scale.set(0.95, 1.0, 1.02);
    body.position.y = 0.25;
    body.castShadow = true;

    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 8), creamMat);
    chest.position.set(0, 0.23, 0.14);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), furMat);
    head.scale.set(1.06, 0.92, 0.96);
    head.position.set(0, 0.39, 0.23);
    head.castShadow = true;

    const earL = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.1, 4), furMat);
    earL.position.set(-0.072, 0.5, 0.22);
    earL.rotation.z = 0.22;
    const earR = earL.clone();
    earR.position.x = 0.072;
    earR.rotation.z = -0.22;

    const innerEarL = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.055, 3), earInnerMat);
    innerEarL.position.set(-0.072, 0.495, 0.24);
    innerEarL.rotation.z = 0.22;
    const innerEarR = innerEarL.clone();
    innerEarR.position.x = 0.072;
    innerEarR.rotation.z = -0.22;

    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), creamMat);
    muzzle.scale.set(1.2, 0.75, 0.9);
    muzzle.position.set(0, 0.36, 0.32);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), earInnerMat);
    nose.position.set(0, 0.378, 0.362);

    for (const ex of [-0.046, 0.046]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), eyeMat);
      eye.position.set(ex, 0.41, 0.325);
      const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.024, 0.012), darkMat);
      pupil.position.set(ex, 0.41, 0.343);
      g.add(eye, pupil);
    }

    const tail = new THREE.Group();
    const tailBar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.028, 0.38, 6), furMat);
    tailBar.position.set(0, 0.16, -0.08);
    tailBar.rotation.x = -0.58;
    const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), creamMat);
    tailTip.position.set(0, 0.32, -0.18);
    tail.position.set(0, 0.31, -0.2);
    tail.add(tailBar, tailTip);

    const legs: THREE.Group[] = [];
    const legGeo = new THREE.CylinderGeometry(0.03, 0.024, 0.17, 6);
    const pawGeo = new THREE.SphereGeometry(0.028, 6, 6);
    for (const [lx, lz] of [
      [-0.072, 0.14],
      [0.072, 0.14],
      [-0.072, -0.14],
      [0.072, -0.14],
    ]) {
      const pivot = new THREE.Group();
      pivot.position.set(lx, 0.19, lz);
      const limb = new THREE.Mesh(legGeo, furMat);
      limb.position.y = -0.085;
      const paw = new THREE.Mesh(pawGeo, creamMat);
      paw.scale.set(1.0, 0.72, 1.2);
      paw.position.set(0, -0.17, 0.015);
      pivot.add(limb, paw);
      g.add(pivot);
      legs.push(pivot);
    }

    this.addContactShadow(g, 0.42, 0.56);
    g.add(body, chest, head, earL, earR, innerEarL, innerEarR, muzzle, nose, tail);
    g.position.copy(home);
    this.scene.add(g);

    this.cats.push({
      id,
      name,
      mesh: g,
      tail,
      legs,
      position: home.clone(),
      homePos: home.clone(),
      perchPos: perch.clone(),
      yaw: 0,
      state: 'wander',
      stateTimer: 3,
      chasedCounted: false,
      roastCd: 0,
      targetPos: null,
      speechText: null,
      speechTimer: 0,
    });
  }

  private spawnPigeon(x: number, z: number): void {
    const g = new THREE.Group();
    const grey = new THREE.MeshStandardMaterial({ color: 0x90a4ae, roughness: 0.75 });
    const neck = new THREE.MeshStandardMaterial({ color: 0x4db6ac, roughness: 0.6 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), grey);
    body.scale.set(0.85, 0.85, 1.3);
    body.position.y = 0.12;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), neck);
    head.position.set(0, 0.21, 0.12);
    const wingGeo = new THREE.BoxGeometry(0.22, 0.02, 0.12);
    const wingL = new THREE.Mesh(wingGeo, grey);
    wingL.position.set(-0.12, 0.14, 0);
    const wingR = new THREE.Mesh(wingGeo, grey);
    wingR.position.set(0.12, 0.14, 0);
    g.add(body, head, wingL, wingR);
    g.position.set(x, 0, z);
    this.scene.add(g);

    this.pigeons.push({
      mesh: g,
      wingL,
      wingR,
      homePos: new THREE.Vector3(x, 0, z),
      position: new THREE.Vector3(x, 0, z),
      vel: new THREE.Vector3(),
      flying: false,
      flyTimer: 0,
      phase: Math.random() * 6.28,
    });
  }

  private spawnHearts(pos: THREE.Vector3, count = 6): void {
    const mat = new THREE.MeshBasicMaterial({ color: 0xff4081 });
    const geo = new THREE.OctahedronGeometry(0.12, 0);
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(
        pos.x + (Math.random() - 0.5) * 0.9,
        pos.y + 0.8 + Math.random() * 0.4,
        pos.z + (Math.random() - 0.5) * 0.9
      );
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3(0, 0.9 + Math.random() * 0.5, 0),
        life: 1.5,
        spin: 3,
      });
    }
  }

  private playDogClip(dog: DogNpc, clipName: string, timeScale = 1): void {
    if (!dog.mixer) return;
    if (dog.currentClip === clipName) {
      const cur = dog.actions.get(clipName);
      if (cur) cur.timeScale = timeScale;
      return;
    }
    const next = dog.actions.get(clipName) ?? dog.actions.get('Idle');
    if (!next) return;
    const prev = dog.actions.get(dog.currentClip);
    if (prev) prev.fadeOut(0.18);
    next.reset();
    next.timeScale = timeScale;
    next.fadeIn(0.18).play();
    dog.currentClip = clipName;
  }

  public getNearestConnectableDog(pos: THREE.Vector3, maxDist = 2.8): DogNpc | null {
    let best: DogNpc | null = null;
    let bestDist = maxDist;
    for (const d of this.dogs) {
      if (d.state === 'sleep' || d.befriended || d.state === 'race') continue;
      const dist = distXZ(pos.x, pos.z, d.position.x, d.position.z);
      if (dist < bestDist) {
        bestDist = dist;
        best = d;
      }
    }
    return best;
  }

  public findToggleablePackDogNearby(pos: THREE.Vector3, maxDist = 3.6): DogNpc | null {
    let best: DogNpc | null = null;
    let bestDist = maxDist;
    for (const d of this.dogs) {
      if (!d.befriended || d.state === 'race') continue;
      const dist = distXZ(pos.x, pos.z, d.position.x, d.position.z);
      if (dist < bestDist) {
        bestDist = dist;
        best = d;
      }
    }
    return best;
  }

  public togglePackFollow(playerPos: THREE.Vector3): { mode: 'follow' | 'unfollow' | 'none'; name: string } {
    const followers = this.dogs.filter((d) => d.befriended && d.following);
    const nearPack = this.findToggleablePackDogNearby(playerPos);
    if (nearPack) {
      nearPack.following = !nearPack.following;
      if (!nearPack.following) {
        nearPack.state = 'roam';
        nearPack.targetFood = null;
        nearPack.homePos.copy(nearPack.position);
        this.sayDog(nearPack, 'Chilling on this block, Boss!', 2.3);
        return { mode: 'unfollow', name: nearPack.name };
      }
      nearPack.state = 'friend_follow';
      this.sayDog(nearPack, 'On patrol with you, Chief!', 2.3);
      return { mode: 'follow', name: nearPack.name };
    }

    if (followers.length > 0) {
      for (const d of followers) {
        d.following = false;
        d.state = 'roam';
        d.targetFood = null;
        d.homePos.copy(d.position);
        this.sayDog(d, 'Holding the gully!', 2.3);
      }
      return {
        mode: 'unfollow',
        name: followers.length === 1 ? followers[0].name : `${followers.length} pack dogs`,
      };
    }

    const allBefriended = this.dogs.filter((d) => d.befriended);
    if (allBefriended.length > 0) {
      for (const d of allBefriended) {
        d.following = true;
        d.state = 'friend_follow';
        this.sayDog(d, 'Pack squad rolling out!', 2.2);
      }
      return {
        mode: 'follow',
        name: allBefriended.length === 1 ? allBefriended[0].name : `${allBefriended.length} pack dogs`,
      };
    }

    return { mode: 'none', name: '' };
  }

  public befriendDog(dog: DogNpc, silent = false): boolean {
    if (dog.befriended) return false;
    dog.befriended = true;
    dog.following = true;
    dog.state = 'friend_follow';
    this.spawnHearts(dog.position, 6);
    if (!silent) {
      this.audio.playPlayfulYip();
      this.sayDog(dog, 'Official Walking Buddy! (Press U anytime to Stay)', 2.8);
    }
    this.callbacks.onDogBefriended(dog.id, dog.name);
    return true;
  }

  public onPlayerPlayBow(playerPos: THREE.Vector3): { playedWithDog: boolean; nudgedHuman: boolean } {
    let playedWithDog = false;
    let nudgedHuman = false;

    for (const dog of this.dogs) {
      if (dog.state === 'race') continue;
      const d = distXZ(dog.position.x, dog.position.z, playerPos.x, playerPos.z);
      if (d < 3.4) {
        playedWithDog = true;
        dog.state = 'play';
        dog.stateTimer = 2.6;
        this.spawnHearts(dog.position, 5);
        this.audio.playPlayfulYip();
        if (!dog.befriended) {
          this.befriendDog(dog, true);
          this.sayDog(dog, 'Play bow accepted! Friends forever!!', 2.8);
        } else {
          this.sayDog(dog, 'Zoomies!! Catch me if you can!', 2.2);
        }
        this.callbacks.onDogPlayInteraction(dog.name);
      }
    }

    for (const h of this.humans) {
      const d = distXZ(h.position.x, h.position.z, playerPos.x, playerPos.z);
      if (d < 2.3 && h.state !== 'chase') {
        nudgedHuman = true;
        if (h.role === 'child') {
          this.sayHuman(h, 'HAHAHA! Do it again Chintu!', 'friendly', 2.4);
          this.audio.playReactionCue('friendly');
        } else if (h.role === 'pavan') {
          this.sayHuman(h, PAVAN_LINES.approaching, 'funny', 2.5);
          this.audio.playReactionCue('funny');
        } else if (h.temperament === 'feeder') {
          this.humanPetOrTreat(h);
        } else {
          h.state = 'startled';
          h.stateTimer = 1.2;
          this.sayHuman(h, 'Arrey! Polite ankle boop?!', 'curious', 2.2);
          this.audio.playReactionCue('curious');
        }
      }
    }

    return { playedWithDog, nudgedHuman };
  }

  public onPlayerStealFrom(ownerId: string, itemLabel: string, playerPos: THREE.Vector3): void {
    const owner = this.humans.find((h) => h.id === ownerId);
    if (!owner) return;

    owner.memory.theftsWitnessed++;

    // Notice if Srinu the helper was distracted or Chintu sneaked cleanly from far
    const d = distXZ(owner.position.x, owner.position.z, playerPos.x, playerPos.z);
    if (d > 11.5) return;

    if (owner.role === 'babu') {
      owner.mood = 'alarmed';
      this.callbacks.onBabuSuspicionChanged(owner.memory.theftsWitnessed);
      this.startHumanChase(owner, BABU_LINES.stealingChicken);
      this.callbacks.onSubtitleCue({
        speaker: 'Babu Bhai',
        text: owner.memory.theftsWitnessed === 1 ? BABU_LINES.stealingChicken : BABU_LINES.chasing,
        mood: 'angry',
        priority: 3,
      });
    } else if (owner.role === 'raju') {
      const cust = this.humans.find((x) => x.id === 'chai_cust_1');
      if (cust && distXZ(cust.position.x, cust.position.z, owner.position.x, owner.position.z) < 8) {
        this.sayHuman(cust, RAJU_LINES.customerBanterStart, 'funny', 3.0);
        this.callbacks.onSubtitleCue({
          speaker: 'Gopal (Customer)',
          text: RAJU_LINES.customerBanterStart,
          mood: 'funny',
          priority: 3,
        });
      }
      const rajuLine =
        owner.memory.theftsWitnessed >= 3
          ? RAJU_LINES.threeThefts
          : owner.memory.theftsWitnessed === 1
          ? RAJU_LINES.biscuitTheft
          : RAJU_LINES.upiChase;
      this.callbacks.onRajuFriendshipChanged(Math.max(0, owner.memory.timesFedPlayer - 1));
      if (owner.memory.theftsWitnessed <= 2) {
        this.startHumanChase(owner, rajuLine);
      } else {
        owner.state = 'annoyed';
        owner.stateTimer = 3.2;
        this.sayHuman(owner, rajuLine, 'funny', 3.2);
      }
      this.callbacks.onSubtitleCue({
        speaker: 'Raju Bhai',
        text: `${rajuLine} (${itemLabel})`,
        mood: 'funny',
        priority: 3,
      });
    }
  }

  public onSlipperStolen(playerPos: THREE.Vector3): void {
    // Check Colony Aunties reaction
    const aunty = this.humans.find(
      (h) => h.role === 'aunty' && distXZ(h.position.x, h.position.z, playerPos.x, playerPos.z) < 16
    );
    if (aunty) {
      aunty.state = 'startled';
      aunty.stateTimer = 2.4;
      this.sayHuman(aunty, AUNTY_SLIPPER_LINE, 'angry', 2.8);
      this.callbacks.onSubtitleCue({
        speaker: aunty.name,
        text: AUNTY_SLIPPER_LINE,
        mood: 'angry',
        priority: 3,
      });
    }

    const ramu = this.humans.find((h) => h.id === 'ramu');
    if (ramu && distXZ(ramu.position.x, ramu.position.z, playerPos.x, playerPos.z) < 22) {
      this.audio.playWhistle();
      this.startHumanChase(ramu, RAMU_LINES.seesSlipper);
      this.callbacks.onSubtitleCue({
        speaker: 'Watchman Ramu',
        text: RAMU_LINES.seesSlipper,
        mood: 'angry',
        priority: 3,
      });
    }
  }

  public triggerDecoyPlateReaction(playerPos: THREE.Vector3): void {
    const babu = this.humans.find((h) => h.role === 'babu');
    if (!babu) return;
    babu.state = 'curious';
    babu.stateTimer = 3.2;
    babu.lookTarget = playerPos.clone();
    this.sayHuman(babu, BABU_LINES.decoySpring, 'funny', 4.0);
    this.audio.playReactionCue('funny');
    this.callbacks.onSubtitleCue(
      {
        speaker: 'Babu Bhai',
        text: BABU_LINES.decoySpring,
        mood: 'funny',
        priority: 4,
      },
      4.5
    );
  }

  public startHumanChase(h: HumanNpc, line: string): void {
    if (h.state === 'chase') return;
    h.state = 'chase';
    h.chaseTimer = h.role === 'watchman' ? 11.5 : 10.0;
    h.mood = 'alarmed';
    this.sayHuman(h, line, 'angry', 3.0);
    if (h.role === 'watchman') {
      this.audio.playWhistle();
    } else {
      this.audio.playReactionCue('angry');
    }
    this.callbacks.onChaseStarted(h.id, h.name, h.role);
  }

  public distractWatchmanTo(pos: THREE.Vector3, reasonLine: string): boolean {
    const ramu = this.humans.find((h) => h.id === 'ramu');
    if (!ramu) return false;
    ramu.state = 'curious';
    ramu.stateTimer = 6.5;
    ramu.distractTarget = pos.clone();
    this.audio.playWhistle();
    this.sayHuman(ramu, reasonLine, 'curious', 3.4);
    this.callbacks.onSubtitleCue({
      speaker: 'Watchman Ramu',
      text: reasonLine,
      mood: 'curious',
      priority: 3,
    });
    this.callbacks.onWatchmanDistracted();
    return true;
  }

  public onPlayerBeg(playerPos: THREE.Vector3): { gotTreat: boolean; helperName: string | null } {
    for (const h of this.humans) {
      const d = distXZ(h.position.x, h.position.z, playerPos.x, playerPos.z);
      if (d < 4.5 && h.biscuitCd <= 0 && h.state !== 'chase') {
        if (h.role === 'raju' || h.role === 'pedestrian' || h.role === 'aunty' || h.role === 'helper') {
          h.biscuitCd = 11;
          h.memory.timesFedPlayer++;
          h.state = 'friendly';
          h.stateTimer = 1.6;
          this.audio.playReactionCue('friendly');
          if (h.role === 'raju') {
            this.callbacks.onRajuFriendshipChanged(h.memory.timesFedPlayer);
            const rajuMsg =
              h.memory.timesFedPlayer === 1 ? RAJU_LINES.firstMeeting : RAJU_LINES.afterFeeding;
            this.sayHuman(h, rajuMsg, 'friendly', 3.2);
            this.callbacks.onSubtitleCue({ speaker: 'Raju Bhai', text: rajuMsg, mood: 'friendly', priority: 3 });
          } else {
            this.sayHuman(h, pickRandom(PEDESTRIAN_FRIENDLY_LINES), 'friendly', 2.8);
          }
          const area: AreaId = h.role === 'raju' ? 'chai_bandi' : 'colony';
          this.callbacks.onThrowBiscuit(h.position, area);
          return { gotTreat: true, helperName: h.name };
        }
        if (h.role === 'babu') {
          this.sayHuman(h, BABU_LINES.peaceful, 'funny', 2.6);
          return { gotTreat: false, helperName: h.name };
        }
        if (h.role === 'child') {
          this.sayHuman(h, MUNNA_LINES.missingBall, 'friendly', 2.8);
          return { gotTreat: false, helperName: h.name };
        }
      }
    }
    return { gotTreat: false, helperName: null };
  }

  private humanPetOrTreat(h: HumanNpc): void {
    h.state = 'friendly';
    h.stateTimer = 2.0;
    h.biscuitCd = 12;
    this.spawnHearts(h.position, 4);
    this.sayHuman(h, pickRandom(PEDESTRIAN_FRIENDLY_LINES), 'friendly', 2.6);
    this.audio.playReactionCue('friendly');
    if (h.role === 'raju' || h.role === 'pedestrian') {
      h.memory.timesFedPlayer++;
      this.callbacks.onThrowBiscuit(h.position, h.role === 'raju' ? 'chai_bandi' : 'colony');
    }
  }

  public onPlayerSitOrSleepNear(playerPos: THREE.Vector3, pose: 'sit' | 'sleep'): void {
    // Check Billi Rani reaction
    for (const cat of this.cats) {
      if (cat.id === 'cat_billi' && distXZ(cat.position.x, cat.position.z, playerPos.x, playerPos.z) < 5.2 && pose === 'sit') {
        cat.speechText = BILLI_LINES.chintuSits;
        cat.speechTimer = 3.2;
        this.audio.playCatMeow(false);
        this.callbacks.onSubtitleCue({
          speaker: 'Billi Rani',
          text: BILLI_LINES.chintuSits,
          mood: 'calm',
          priority: 2,
        });
        this.callbacks.onCatInteraction(cat.id, 'calm_sit');
      }
    }

    // Check Lakshmi sit-beside line
    if (this.cow && distXZ(this.cow.pos.x, this.cow.pos.z, playerPos.x, playerPos.z) < 4.5) {
      this.cow.speechText = LAKSHMI_LINES.sitBeside;
      this.cow.speechTimer = 3.4;
      this.callbacks.onSubtitleCue({ speaker: 'Lakshmi', text: LAKSHMI_LINES.sitBeside, mood: 'calm', priority: 2 });
    }

    if (pose !== 'sleep') return;

    for (const h of this.humans) {
      const d = distXZ(h.position.x, h.position.z, playerPos.x, playerPos.z);
      if (d > 6.0 || h.dialogueCd > 0) continue;
      h.dialogueCd = 14;
      if (h.role === 'raju') {
        this.sayHuman(h, RAJU_LINES.sleepingOutside, 'funny', 3.4);
        this.callbacks.onSubtitleCue({ speaker: 'Raju Bhai', text: RAJU_LINES.sleepingOutside, mood: 'funny', priority: 2 });
      } else if (h.role === 'watchman') {
        this.sayHuman(h, RAMU_LINES.sittingBeside, 'funny', 3.4);
        this.callbacks.onSubtitleCue({ speaker: 'Watchman Ramu', text: RAMU_LINES.sittingBeside, mood: 'funny', priority: 2 });
      } else if (h.role === 'pavan') {
        this.sayHuman(h, PAVAN_LINES.sleepingNear, 'funny', 3.4);
        this.callbacks.onSubtitleCue({ speaker: 'Auto Pavan', text: PAVAN_LINES.sleepingNear, mood: 'funny', priority: 2 });
      } else if (h.role === 'child') {
        this.sayHuman(h, MUNNA_LINES.liesDown, 'funny', 3.4);
        this.callbacks.onSubtitleCue({ speaker: 'Little Munna', text: MUNNA_LINES.liesDown, mood: 'funny', priority: 2 });
      }
    }
  }

  public onPlayerDroppedItem(item: WorldItem, playerPos: THREE.Vector3): {
    deliveredTiffin: boolean;
    movedCow: boolean;
    deliveredChaiItem: 'tea_cup' | 'biscuit_lid' | null;
  } {
    let deliveredTiffin = false;
    let movedCow = false;
    let deliveredChaiItem: 'tea_cup' | 'biscuit_lid' | null = null;

    // 1. Pavan Lost Tiffin check
    const pavan = this.humans.find((h) => h.role === 'pavan');
    if (
      item.category === 'tiffin' &&
      pavan &&
      distXZ(pavan.position.x, pavan.position.z, item.position.x, item.position.z) < 4.5
    ) {
      deliveredTiffin = true;
      pavan.state = 'friendly';
      pavan.stateTimer = 3.0;
      this.sayHuman(pavan, 'Arrey Wah! Lunchbox still hot! Genuine Officer!', 'friendly', 3.4);
      this.callbacks.onSubtitleCue({
        speaker: 'Auto Pavan',
        text: 'Arrey Wah! Lunchbox still hot! Genuine Chief Happiness Officer!',
        mood: 'friendly',
        priority: 4,
      });
      this.spawnHearts(pavan.position, 6);
      return { deliveredTiffin, movedCow, deliveredChaiItem };
    }

    // 2. Raju Tea Cup / Biscuit Lid return
    const raju = this.humans.find((h) => h.role === 'raju');
    if (
      (item.category === 'tea_cup' || item.category === 'biscuit_lid') &&
      raju &&
      distXZ(raju.position.x, raju.position.z, item.position.x, item.position.z) < 4.8
    ) {
      deliveredChaiItem = item.category;
      raju.memory.timesFedPlayer++;
      raju.state = 'friendly';
      raju.stateTimer = 2.6;
      this.sayHuman(raju, 'Wah Chintu! Zero breakages, full promotion!', 'friendly', 3.2);
      this.audio.playReactionCue('friendly');
      this.spawnHearts(raju.position, 5);
      return { deliveredTiffin, movedCow, deliveredChaiItem };
    }

    // 3. Lakshmi Cow calm snack lure
    if (
      item.isFood &&
      this.cow &&
      distXZ(this.cow.pos.x, this.cow.pos.z, item.position.x, item.position.z) < 5.5
    ) {
      if (this.cow.state === 'gate_block' || this.cow.state === 'roadblock' || item.id === 'lakshmi_greens') {
        movedCow = true;
        this.moveCowForSnack();
        return { deliveredTiffin, movedCow, deliveredChaiItem };
      }
    }

    // 4. Dropped slipper near Watchman Ramu distracts him!
    const ramu = this.humans.find((h) => h.id === 'ramu');
    if (item.category === 'slipper' && ramu && distXZ(ramu.position.x, ramu.position.z, playerPos.x, playerPos.z) < 14) {
      this.distractWatchmanTo(item.position, 'Wait—one unattended left-foot chappal! Inspecting!');
    }

    // 5. Friendly dogs curious about dropped treats
    for (const dog of this.dogs) {
      if (dog.state === 'sleep' || dog.state === 'race') continue;
      if (distXZ(dog.position.x, dog.position.z, item.position.x, item.position.z) < 10.5 && item.isFood) {
        dog.targetFood = item;
        dog.state = 'steal_food';
        this.sayDog(dog, pickRandom(PICKUP_QUIPS), 2.2);
        break;
      }
    }

    return { deliveredTiffin, movedCow, deliveredChaiItem };
  }

  public onPlayerBark(playerPos: THREE.Vector3, isHowl: boolean): void {
    const barkRadius = isHowl ? 18 : 9.0;

    // 1. Check Sheru race invite if Chintu barks near Sheru
    const sheru = this.dogs.find((d) => d.id === 'sheru');
    if (
      !isHowl &&
      sheru &&
      !this.raceActive &&
      distXZ(sheru.position.x, sheru.position.z, playerPos.x, playerPos.z) < 3.6
    ) {
      this.sayDog(sheru, 'Challenge accepted! Press E near me or bark again to Race!', 2.8);
    }

    // 2. React Humans
    for (const h of this.humans) {
      const d = distXZ(h.position.x, h.position.z, playerPos.x, playerPos.z);
      if (d >= barkRadius) continue;

      h.barkAnnoyance += d < 4.5 ? 1 : 0.45;
      h.annoyDecay = 7.0;

      if (h.role === 'helper' && d < 8.5) {
        h.state = 'curious';
        h.stateTimer = 5.0;
        h.distractTarget = playerPos.clone();
        this.sayHuman(h, 'Huh? What was that noise?!', 'curious', 2.4);
      } else if (h.role === 'watchman') {
        if (d > 5.0 && h.state !== 'chase') {
          this.distractWatchmanTo(playerPos, RAMU_LINES.approaching);
        } else if (h.barkAnnoyance >= 2.2 && h.chaseCooldown <= 0) {
          this.startHumanChase(h, RAMU_LINES.firstEncounter);
        }
      } else if (h.role === 'babu') {
        if (h.barkAnnoyance >= 2.2 && h.chaseCooldown <= 0) {
          this.startHumanChase(h, BABU_LINES.returned);
        } else {
          h.state = 'suspicious';
          h.stateTimer = 2.0;
          this.sayHuman(h, BABU_LINES.firstEncounter, 'angry', 2.4);
          this.audio.playReactionCue('angry');
        }
      } else if (h.role === 'pavan') {
        if (h.dialogueCd <= 0) {
          h.dialogueCd = 9;
          this.sayHuman(h, PAVAN_LINES.meter, 'funny', 2.6);
          this.audio.playReactionCue('funny');
        }
      } else if (h.role === 'child') {
        h.state = 'friendly';
        h.stateTimer = 1.6;
        this.sayHuman(h, 'Haha! Woof woof right back, Chintu!', 'friendly', 2.4);
        this.audio.playReactionCue('friendly');
      } else if (h.temperament === 'grumpy' && h.barkAnnoyance >= 2.4 && d < 6.5) {
        h.state = 'startled';
        h.stateTimer = 2.6;
        this.sayHuman(h, pickRandom(PEDESTRIAN_ANNOYED_LINES), 'angry', 2.4);
        this.audio.playReactionCue('curious');
        if (!h.droppedPanicLoot) {
          h.droppedPanicLoot = true;
          this.callbacks.onDropItem('biscuit', h.position.clone());
        }
      } else if (d < 4.5 && h.dialogueCd <= 0) {
        h.dialogueCd = 8;
        this.sayHuman(h, h.role === 'raju' ? RAJU_LINES.secondVisit : 'Woof?! Who taught this pup opera?', 'funny', 2.2);
      }
    }

    // 3. React Street Dogs (Wake sleepers, wag/howl chorus, NO gang wars!)
    for (const dog of this.dogs) {
      if (dog.state === 'race') continue;
      const d = distXZ(dog.position.x, dog.position.z, playerPos.x, playerPos.z);
      if (d < barkRadius) {
        if (dog.state === 'sleep') {
          dog.state = 'roam';
          dog.stateTimer = 5;
          this.audio.playBark(dog.pitch, 0.45);
          this.sayDog(dog, 'Yawn! Tea break over?!', 2.2);
        } else if (isHowl) {
          dog.state = dog.befriended ? 'friend_follow' : 'play';
          dog.stateTimer = 2.5;
          this.audio.playHowl();
          this.sayDog(dog, 'AWOOOOO! Neighbourhood choir!', 2.4);
        } else if (!dog.befriended && d < 5.5) {
          this.audio.playBark(dog.pitch, 0.48);
          this.sayDog(dog, 'Woof! Press Play (8) or E to Hang Out!', 2.2);
        }
      }
    }

    // 4. React Cats (Sarcastic Billi Rani roast instead of terror only!)
    for (const cat of this.cats) {
      const d = distXZ(cat.position.x, cat.position.z, playerPos.x, playerPos.z);
      if (d < barkRadius) {
        if (cat.id === 'cat_billi') {
          this.audio.playCatMeow(false);
          if (d < 4.5 && cat.state !== 'flee') {
            cat.state = 'flee';
            cat.stateTimer = 4.2;
            cat.speechText = BILLI_LINES.chasing;
            cat.speechTimer = 3.2;
            this.callbacks.onSubtitleCue({ speaker: 'Billi Rani', text: BILLI_LINES.chasing, mood: 'funny', priority: 2 });
            if (!cat.chasedCounted) {
              cat.chasedCounted = true;
              this.callbacks.onCatInteraction(cat.id, 'chased');
            }
          } else {
            cat.speechText = BILLI_LINES.chintuBarks;
            cat.speechTimer = 3.0;
            this.callbacks.onSubtitleCue({ speaker: 'Billi Rani', text: BILLI_LINES.chintuBarks, mood: 'funny', priority: 2 });
          }
        } else {
          cat.state = 'flee';
          cat.stateTimer = 4.5;
          this.audio.playCatMeow(true);
          cat.speechText = 'Dramatic exit!';
          cat.speechTimer = 2.0;
          if (!cat.chasedCounted) {
            cat.chasedCounted = true;
            this.callbacks.onCatInteraction(cat.id, 'chased');
          }
        }
      }
    }

    // 5. Cow
    if (this.cow && distXZ(this.cow.pos.x, this.cow.pos.z, playerPos.x, playerPos.z) < 6.0 && this.cow.dialogueCd <= 0) {
      this.cow.dialogueCd = 9;
      this.cow.speechText = LAKSHMI_LINES.barkedAt;
      this.cow.speechTimer = 2.8;
      this.audio.playCowMoo();
      this.callbacks.onSubtitleCue({ speaker: 'Lakshmi', text: LAKSHMI_LINES.barkedAt, mood: 'calm', priority: 2 });
    }

    // 6. Pigeons
    let scatteredAny = false;
    for (const p of this.pigeons) {
      const d = distXZ(p.position.x, p.position.z, playerPos.x, playerPos.z);
      if (d < barkRadius + 2 && !p.flying) {
        scatteredAny = true;
        p.flying = true;
        p.flyTimer = 4.2;
        const angle = Math.atan2(p.position.z - playerPos.z, p.position.x - playerPos.x) + (Math.random() - 0.5);
        p.vel.set(Math.cos(angle) * 6, 4.5 + Math.random() * 2, Math.sin(angle) * 6);
      }
    }
    if (scatteredAny) this.audio.playPigeonFlutter();
  }

  public checkMunnaBallReturn(playerPos: THREE.Vector3, carriedCategory: string | null): boolean {
    if (carriedCategory !== 'ball') return false;
    const munna = this.humans.find((h) => h.role === 'child');
    if (!munna) return false;
    const d = distXZ(munna.position.x, munna.position.z, playerPos.x, playerPos.z);
    if (d < 4.2) {
      munna.state = 'friendly';
      munna.stateTimer = 2.8;
      this.sayHuman(munna, MUNNA_LINES.returnedBall, 'friendly', 3.6);
      this.audio.playReactionCue('friendly');
      this.callbacks.onSubtitleCue({
        speaker: 'Little Munna',
        text: MUNNA_LINES.returnedBall,
        mood: 'friendly',
        priority: 4,
      });
      this.spawnHearts(munna.position, 6);
      this.callbacks.onBallReturnedToMunna();
      return true;
    }
    return false;
  }

  public startParkGateCowBlock(): void {
    if (!this.cow || this.cow.state === 'gate_block') return;
    this.cow.state = 'gate_block';
    this.cow.speechText = LAKSHMI_LINES.grazing;
    this.cow.speechTimer = 4.2;
    if (this.cow.walkAction && this.cow.idleAction) {
      this.cow.idleAction.stop();
      this.cow.walkAction.play();
    }
  }

  public moveCowForSnack(): void {
    if (!this.cow) return;
    this.cow.state = 'move_to_snack';
    this.cow.speechText = LAKSHMI_LINES.movingCalmly;
    this.cow.speechTimer = 4.0;
    this.audio.playCowMoo();
    if (this.cow.walkAction && this.cow.idleAction) {
      this.cow.idleAction.stop();
      this.cow.walkAction.play();
    }
    this.callbacks.onSubtitleCue({
      speaker: 'Lakshmi',
      text: LAKSHMI_LINES.movingCalmly,
      mood: 'calm',
      priority: 4,
    });
    this.callbacks.onCowMovedCalmly();
  }

  public triggerCowRoadblock(): boolean {
    if (!this.cow || this.cow.state !== 'graze') return false;
    this.cow.state = 'roadblock';
    this.cow.stateTimer = 14;
    this.cow.speechText = LAKSHMI_LINES.honkingTraffic;
    this.cow.speechTimer = 4.2;
    this.audio.playCowMoo();
    if (this.cow.walkAction && this.cow.idleAction) {
      this.cow.idleAction.stop();
      this.cow.walkAction.play();
    }
    return true;
  }

  public getActiveCowRoadPos(): THREE.Vector3 | null {
    if (!this.cow || this.cow.state === 'graze' || this.cow.state === 'move_to_snack') return null;
    return this.cow.pos;
  }

  public startGullyRace(): void {
    this.raceActive = true;
    const racers = ['sheru', 'rocky', 'pinky'];
    for (let i = 0; i < racers.length; i++) {
      const dog = this.dogs.find((d) => d.id === racers[i]);
      if (!dog) continue;
      dog.state = 'race';
      dog.raceCpIndex = 0;
      dog.raceFinished = false;
      dog.position.set(RACE_CHECKPOINTS[0].x - 2 + i * 1.4, getWalkableSurfaceY(RACE_CHECKPOINTS[0].x, RACE_CHECKPOINTS[0].z), RACE_CHECKPOINTS[0].z - 3);
      this.sayDog(dog, 'Zoomies READY!', 2.2);
    }
  }

  public stopGullyRace(): void {
    this.raceActive = false;
    for (const dog of this.dogs) {
      if (dog.state === 'race') {
        dog.state = dog.following ? 'friend_follow' : 'roam';
        dog.raceCpIndex = 0;
        dog.raceFinished = false;
      }
    }
  }

  public unlockBilliFriendship(): void {
    const billi = this.cats.find((c) => c.id === 'cat_billi');
    if (!billi) return;
    billi.state = 'friendly_sit';
    billi.speechText = BILLI_LINES.befriended;
    billi.speechTimer = 4.5;
    this.spawnHearts(billi.position, 6);
    this.callbacks.onSubtitleCue({
      speaker: 'Billi Rani',
      text: BILLI_LINES.befriended,
      mood: 'friendly',
      priority: 4,
    });
  }

  public triggerCelebrationGathering(): void {
    const guests = ['babu', 'raju', 'ramu', 'pavan', 'munna'];
    for (let i = 0; i < guests.length; i++) {
      const h = this.humans.find((x) => x.id === guests[i]);
      if (!h) continue;
      const ang = (i / guests.length) * Math.PI * 2;
      const gx = PODIUM_POS.x + Math.cos(ang) * 4.2;
      const gz = PODIUM_POS.z + Math.sin(ang) * 4.2;
      h.position.set(gx, getWalkableSurfaceY(gx, gz), gz);
      h.state = 'celebrate';
      h.stateTimer = 20;
      h.yaw = Math.atan2(PODIUM_POS.x - gx, PODIUM_POS.z - gz);
      this.spawnHearts(h.position, 3);
    }
    for (let i = 0; i < this.dogs.length; i++) {
      const d = this.dogs[i];
      const ang = (i / this.dogs.length) * Math.PI * 2 + 0.3;
      const gx = PODIUM_POS.x + Math.cos(ang) * 3.1;
      const gz = PODIUM_POS.z + Math.sin(ang) * 3.1;
      d.position.set(gx, getWalkableSurfaceY(gx, gz), gz);
      d.state = 'celebrate';
      d.stateTimer = 20;
      d.yaw = Math.atan2(PODIUM_POS.x - gx, PODIUM_POS.z - gz);
    }
  }

  public triggerCatFishSteal(fishPos: THREE.Vector3): void {
    const billi = this.cats[0];
    if (!billi) return;
    billi.state = 'steal_fish';
    billi.targetPos = fishPos.clone();
    billi.stateTimer = 5.5;
    billi.speechText = BILLI_LINES.stealsFish;
    billi.speechTimer = 3.8;
    this.audio.playCatMeow(false);
    this.callbacks.onCatInteraction(billi.id, 'fish_stolen');
  }

  public triggerVendorTomatoReaction(origin: THREE.Vector3): void {
    const subbu = this.humans.find((h) => h.role === 'vendor');
    if (subbu) {
      subbu.state = 'startled';
      subbu.stateTimer = 3.2;
      subbu.distractTarget = origin.clone();
      this.sayHuman(subbu, VENDOR_LINES.tomatoScatter, 'angry', 3.4);
      this.audio.playReactionCue('funny');
    }
    const munna = this.humans.find((h) => h.role === 'child');
    if (munna && distXZ(munna.position.x, munna.position.z, origin.x, origin.z) < 35) {
      this.sayHuman(munna, MUNNA_LINES.chasingTomato, 'funny', 3.2);
    }
  }

  public triggerBabuComedyMonologue(): boolean {
    const babu = this.humans.find((h) => h.role === 'babu');
    if (!babu || babu.state === 'chase') return false;
    this.sayHuman(babu, pickRandom(BABU_LINES.general), 'funny', 3.8);
    this.audio.playReactionCue('funny');
    return true;
  }

  public triggerFriendlyBiscuitShower(playerPos: THREE.Vector3): THREE.Vector3 | null {
    let best: HumanNpc | null = null;
    let bestD = 28;
    for (const h of this.humans) {
      if (h.state === 'chase' || h.temperament === 'enforcer') continue;
      const d = distXZ(h.position.x, h.position.z, playerPos.x, playerPos.z);
      if (d < bestD) {
        bestD = d;
        best = h;
      }
    }
    if (!best) return null;
    this.sayHuman(best, 'Parle-G Rain for Chief Happiness Chintu!!', 'friendly', 3.4);
    this.audio.playReactionCue('friendly');
    this.spawnHearts(best.position, 5);
    return best.position.clone();
  }

  public getActiveChaseInfo(): { count: number; chaserName: string | null } {
    let count = 0;
    let chaserName: string | null = null;
    for (const h of this.humans) {
      if (h.state === 'chase') {
        count++;
        if (!chaserName) chaserName = h.name;
      }
    }
    return { count, chaserName };
  }

  public getActiveChaseCount(): number {
    return this.getActiveChaseInfo().count;
  }

  public getSpeechBubbles(camera: THREE.Camera, width: number, height: number): SpeechBubble[] {
    const out: SpeechBubble[] = [];
    const proj = new THREE.Vector3();

    const pushBubble = (
      id: string,
      speaker: string,
      text: string,
      pos: THREE.Vector3,
      yOff: number,
      tone: SpeechBubble['tone']
    ) => {
      proj.set(pos.x, pos.y + yOff, pos.z);
      proj.project(camera);
      const visible = proj.z > -1 && proj.z < 1 && Math.abs(proj.x) <= 0.96 && Math.abs(proj.y) <= 0.94;
      out.push({
        id,
        speaker,
        text,
        worldX: pos.x,
        worldY: pos.y + yOff,
        worldZ: pos.z,
        screenX: (proj.x * 0.5 + 0.5) * width,
        screenY: (-proj.y * 0.5 + 0.5) * height,
        visible,
        tone,
      });
    };

    for (const h of this.humans) {
      if (h.speechText && h.speechTimer > 0) {
        pushBubble(h.id, h.name, h.speechText, h.position, h.role === 'child' ? 1.55 : 2.05, h.speechTone);
      }
    }
    for (const d of this.dogs) {
      if (d.speechText && d.speechTimer > 0) {
        pushBubble(d.id, d.name, d.speechText, d.position, 1.0, 'animal');
      }
    }
    for (const c of this.cats) {
      if (c.speechText && c.speechTimer > 0) {
        pushBubble(c.id, c.name, c.speechText, c.position, 0.85, 'animal');
      }
    }
    if (this.cow && this.cow.speechText && this.cow.speechTimer > 0) {
      pushBubble('cow', 'Lakshmi the Cow', this.cow.speechText, this.cow.pos, 1.85, 'animal');
    }
    return out;
  }

  private sayHuman(h: HumanNpc, text: string, tone: HumanNpc['speechTone'], dur = 2.6): void {
    h.speechText = text;
    h.speechTone = tone;
    h.speechTimer = dur;
  }

  private sayDog(d: DogNpc, text: string, dur = 2.4): void {
    d.speechText = text;
    d.speechTimer = dur;
  }

  public update(dt: number, playerPos: THREE.Vector3): void {
    const nowSec = performance.now() * 0.001;

    // 0. Floating particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const hp = this.particles[i];
      hp.life -= dt;
      hp.mesh.position.addScaledVector(hp.vel, dt);
      hp.vel.y -= 5.5 * dt;
      hp.mesh.rotation.y += dt * hp.spin;
      if (hp.life <= 0) {
        this.scene.remove(hp.mesh);
        this.particles.splice(i, 1);
      }
    }

    // Periodic Colony Aunty background gossip when player walks nearby!
    this.banterTimer -= dt;
    if (this.banterTimer <= 0) {
      this.banterTimer = 16;
      const a1 = this.humans.find((h) => h.id === 'aunty_rama');
      const a2 = this.humans.find((h) => h.id === 'aunty_kamala');
      if (a1 && a2 && distXZ(a1.position.x, a1.position.z, playerPos.x, playerPos.z) < 20) {
        const pair = pickRandom(AUNTY_BANTER_PAIRS);
        this.sayHuman(a1, pair[0], 'funny', 3.4);
        this.sayHuman(a2, pair[1], 'funny', 4.2);
      }
    }

    // 1. Update Humans
    for (const h of this.humans) {
      h.chaseCooldown = Math.max(0, h.chaseCooldown - dt);
      h.tagCooldown = Math.max(0, h.tagCooldown - dt);
      h.biscuitCd = Math.max(0, h.biscuitCd - dt);
      h.blockReactCd = Math.max(0, h.blockReactCd - dt);
      h.dialogueCd = Math.max(0, h.dialogueCd - dt);
      if (h.annoyDecay > 0) {
        h.annoyDecay -= dt;
        if (h.annoyDecay <= 0) h.barkAnnoyance = 0;
      }
      if (h.speechTimer > 0) {
        h.speechTimer -= dt;
        if (h.speechTimer <= 0) h.speechText = null;
      }

      if (h.knockVel.lengthSq() > 0.01) {
        h.position.x = clamp(h.position.x + h.knockVel.x * dt, -65, 65);
        h.position.z = clamp(h.position.z + h.knockVel.y * dt, -65, 65);
        h.knockVel.multiplyScalar(Math.max(0, 1 - dt * 6));
      }

      const dToPlayer = distXZ(h.position.x, h.position.z, playerPos.x, playerPos.z);
      let moving = false;

      // First encounter contextual greetings
      if (!h.memory.metPlayer && dToPlayer < 4.5 && h.state !== 'chase' && h.dialogueCd <= 0) {
        h.memory.metPlayer = true;
        h.dialogueCd = 8;
        if (h.role === 'raju') {
          this.sayHuman(h, RAJU_LINES.firstMeeting, 'friendly', 3.4);
          this.callbacks.onSubtitleCue({ speaker: 'Raju Bhai', text: RAJU_LINES.firstMeeting, mood: 'friendly', priority: 2 });
        } else if (h.role === 'babu') {
          this.sayHuman(h, BABU_LINES.firstEncounter, 'curious', 3.2);
          this.callbacks.onSubtitleCue({ speaker: 'Babu Bhai', text: BABU_LINES.firstEncounter, mood: 'curious', priority: 2 });
        } else if (h.role === 'watchman') {
          this.sayHuman(h, RAMU_LINES.firstEncounter, 'angry', 3.2);
          this.callbacks.onSubtitleCue({ speaker: 'Watchman Ramu', text: RAMU_LINES.firstEncounter, mood: 'curious', priority: 2 });
        } else if (h.role === 'pavan') {
          this.sayHuman(h, PAVAN_LINES.approaching, 'funny', 3.0);
        } else if (h.role === 'aunty') {
          this.sayHuman(h, AUNTY_CUTE_LINE, 'friendly', 2.8);
        }
      }

      if (h.state === 'chase') {
        moving = true;
        h.chaseTimer -= dt;
        const dx = playerPos.x - h.position.x;
        const dz = playerPos.z - h.position.z;
        const len = Math.max(0.01, Math.hypot(dx, dz));
        const spd = h.role === 'watchman' ? 6.0 : 5.65;
        h.position.x += (dx / len) * spd * dt;
        h.position.z += (dz / len) * spd * dt;
        h.yaw = lerpAngle(h.yaw, Math.atan2(dx, dz), Math.min(1, dt * 10));

        if (dToPlayer < 1.25 && h.tagCooldown <= 0) {
          h.tagCooldown = 3.0;
          this.callbacks.onChaseCaught(h.id, h.name, h.position.clone());
        }

        const homeDist = distXZ(h.position.x, h.position.z, h.homePos.x, h.homePos.z);
        if (h.chaseTimer <= 0 || dToPlayer > 22 || homeDist > 26) {
          h.state = 'tired';
          h.stateTimer = 2.6;
          h.chaseCooldown = 6.5;
          h.memory.escapesCount++;
          h.mood = 'exhausted';
          const outLine =
            h.role === 'babu'
              ? BABU_LINES.escaped
              : h.role === 'watchman'
              ? h.memory.escapesCount >= 2
                ? RAMU_LINES.repeatedEscapes
                : RAMU_LINES.exhausted
              : RAJU_LINES.caught;
          this.sayHuman(h, outLine, 'funny', 3.4);
          this.callbacks.onSubtitleCue({ speaker: h.name, text: outLine, mood: 'funny', priority: 3 });
          this.callbacks.onChaseEscaped(h.id, h.name, h.role);
        }
      } else if (h.state === 'tired' || h.state === 'startled' || h.state === 'annoyed' || h.state === 'suspicious' || h.state === 'friendly' || h.state === 'celebrate') {
        h.stateTimer -= dt;
        if (h.lookTarget || dToPlayer < 8) {
          const tx = h.lookTarget ? h.lookTarget.x : playerPos.x;
          const tz = h.lookTarget ? h.lookTarget.z : playerPos.z;
          h.yaw = lerpAngle(h.yaw, Math.atan2(tx - h.position.x, tz - h.position.z), Math.min(1, dt * 6));
        }
        if (h.stateTimer <= 0) {
          h.lookTarget = null;
          h.state = 'recovering';
          h.stateTimer = 1.5;
        }
      } else if (h.state === 'curious') {
        h.stateTimer -= dt;
        if (h.distractTarget) {
          const dx = h.distractTarget.x - h.position.x;
          const dz = h.distractTarget.z - h.position.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 1.2) {
            moving = true;
            h.position.x += (dx / dist) * 2.8 * dt;
            h.position.z += (dz / dist) * 2.8 * dt;
            h.yaw = lerpAngle(h.yaw, Math.atan2(dx, dz), Math.min(1, dt * 7));
          }
        }
        if (h.stateTimer <= 0) {
          h.distractTarget = null;
          h.state = 'recovering';
        }
      } else if (h.state === 'recovering') {
        const dx = h.homePos.x - h.position.x;
        const dz = h.homePos.z - h.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.6) {
          moving = true;
          h.position.x += (dx / dist) * 2.6 * dt;
          h.position.z += (dz / dist) * 2.6 * dt;
          h.yaw = lerpAngle(h.yaw, Math.atan2(dx, dz), Math.min(1, dt * 7));
        } else {
          h.mood = 'calm';
          h.state = h.waypoints.length <= 1 ? (h.role === 'aunty' ? 'talking' : 'working') : 'walking';
        }
      } else if (h.state === 'walking' && h.waypoints.length > 1) {
        if (dToPlayer < 1.9 && h.blockReactCd <= 0) {
          h.state = 'curious';
          h.stateTimer = 1.4;
          h.blockReactCd = 6;
          if (h.temperament === 'feeder' && h.biscuitCd <= 0) {
            h.biscuitCd = 15;
            this.sayHuman(h, 'Arrey handsome boy! Wait, catch this biscuit!', 'friendly', 2.4);
            this.callbacks.onThrowBiscuit(h.position, 'colony');
          }
        } else {
          moving = true;
          const wp = h.waypoints[h.wpIndex];
          const dx = wp.x - h.position.x;
          const dz = wp.z - h.position.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.45) {
            h.wpIndex = (h.wpIndex + 1) % h.waypoints.length;
          } else {
            const spd = h.role === 'child' ? 2.4 : 1.7;
            h.position.x += (dx / dist) * spd * dt;
            h.position.z += (dz / dist) * spd * dt;
            h.yaw = lerpAngle(h.yaw, Math.atan2(dx, dz), Math.min(1, dt * 6));
          }
        }
      } else if (h.partnerId) {
        const partner = this.humans.find((p) => p.id === h.partnerId);
        if (partner) {
          h.yaw = lerpAngle(
            h.yaw,
            Math.atan2(partner.position.x - h.position.x, partner.position.z - h.position.z),
            Math.min(1, dt * 4)
          );
        }
      }

      h.position.y = getWalkableSurfaceY(h.position.x, h.position.z);
      h.mesh.position.copy(h.position);
      h.mesh.rotation.y = h.yaw;
      if (dToPlayer < 48) {
        this.animateHumanBones(h, dt, moving, h.state);
      }
    }

    // 2. Update Street Dogs
    for (let dogIdx = 0; dogIdx < this.dogs.length; dogIdx++) {
      const dog = this.dogs[dogIdx];
      dog.stopCd = Math.max(0, dog.stopCd - dt);
      dog.playCd = Math.max(0, dog.playCd - dt);
      if (dog.speechTimer > 0) {
        dog.speechTimer -= dt;
        if (dog.speechTimer <= 0) dog.speechText = null;
      }
      if (dog.knockVel.lengthSq() > 0.01) {
        dog.position.x = clamp(dog.position.x + dog.knockVel.x * dt, -66, 66);
        dog.position.z = clamp(dog.position.z + dog.knockVel.y * dt, -66, 66);
        dog.knockVel.multiplyScalar(Math.max(0, 1 - dt * 6));
      }

      const dToPlayer = distXZ(dog.position.x, dog.position.z, playerPos.x, playerPos.z);
      let movingSpeed = 0;

      if (dog.state === 'race') {
        const cp = RACE_CHECKPOINTS[dog.raceCpIndex] ?? RACE_CHECKPOINTS[0];
        const dx = cp.x - dog.position.x;
        const dz = cp.z - dog.position.z;
        const dist = Math.hypot(dx, dz);
        movingSpeed = dog.raceSpeed;
        if (dist < 2.1) {
          dog.raceCpIndex++;
          if (dog.raceCpIndex >= RACE_CHECKPOINTS.length) {
            if (!dog.raceFinished) {
              dog.raceFinished = true;
              this.callbacks.onRivalRaceFinish(dog.name);
            }
            dog.state = 'play';
            dog.stateTimer = 3.0;
          }
        } else {
          dog.position.x += (dx / dist) * movingSpeed * dt;
          dog.position.z += (dz / dist) * movingSpeed * dt;
          dog.yaw = lerpAngle(dog.yaw, Math.atan2(dx, dz), Math.min(1, dt * 8));
        }
      } else if (dog.state === 'celebrate' || dog.state === 'play') {
        dog.stateTimer -= dt;
        dog.yaw += dt * (dog.state === 'play' ? 4.2 : 1.0);
        if (dog.stateTimer <= 0) {
          dog.state = dog.following ? 'friend_follow' : 'roam';
        }
      } else if (dog.state === 'steal_food' && dog.targetFood && !dog.targetFood.collected) {
        const dx = dog.targetFood.position.x - dog.position.x;
        const dz = dog.targetFood.position.z - dog.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.9) {
          dog.targetFood.collected = true;
          dog.targetFood.mesh.visible = false;
          dog.targetFood.respawnTimer = 26;
          this.audio.playEat();
          this.callbacks.onDogStoleFood(dog.name, dog.targetFood.label);
          dog.targetFood = null;
          dog.state = dog.following ? 'friend_follow' : 'roam';
        } else {
          movingSpeed = 5.4;
          dog.position.x += (dx / dist) * movingSpeed * dt;
          dog.position.z += (dz / dist) * movingSpeed * dt;
          dog.yaw = lerpAngle(dog.yaw, Math.atan2(dx, dz), Math.min(1, dt * 8));
        }
      } else if (dog.state === 'friend_follow' && dog.following) {
        const slotAngle = dogIdx * 1.4;
        const slotDist = 3.1;
        const goalX = playerPos.x + Math.sin(slotAngle) * slotDist;
        const goalZ = playerPos.z + Math.cos(slotAngle) * slotDist;
        const dx = goalX - dog.position.x;
        const dz = goalZ - dog.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.45) {
          movingSpeed = dist > 7 ? 7.6 : 4.8;
          dog.position.x += (dx / dist) * movingSpeed * dt;
          dog.position.z += (dz / dist) * movingSpeed * dt;
          dog.yaw = lerpAngle(dog.yaw, Math.atan2(dx, dz), Math.min(1, dt * 8));
        } else {
          dog.yaw = lerpAngle(dog.yaw, Math.atan2(playerPos.x - dog.position.x, playerPos.z - dog.position.z), Math.min(1, dt * 6));
        }
      } else if (dog.state === 'roam') {
        dog.stateTimer -= dt;
        movingSpeed = 1.9;
        dog.position.x += Math.sin(dog.yaw) * movingSpeed * dt;
        dog.position.z += Math.cos(dog.yaw) * movingSpeed * dt;
        if (distXZ(dog.position.x, dog.position.z, dog.homePos.x, dog.homePos.z) > 8.5) {
          dog.yaw = Math.atan2(dog.homePos.x - dog.position.x, dog.homePos.z - dog.position.z);
        }
        if (dog.stateTimer <= 0) {
          dog.stateTimer = 4 + Math.random() * 5;
          dog.yaw += (Math.random() - 0.5) * 2.4;
          if (Math.random() < 0.22) dog.state = 'sleep';
        }
      } else if (dog.state === 'sleep') {
        dog.stateTimer -= dt;
        if (dog.stateTimer <= 0) {
          dog.state = 'roam';
          dog.stateTimer = 6;
        }
      }

      dog.position.y = getWalkableSurfaceY(dog.position.x, dog.position.z);
      dog.mesh.position.copy(dog.position);
      dog.mesh.rotation.y = dog.yaw;

      if (dToPlayer < 46) {
        const targetClip =
          dog.state === 'sleep'
            ? 'Death'
            : dog.state === 'play' || dog.state === 'celebrate'
            ? 'Idle_2'
            : movingSpeed > 4.5
            ? 'Gallop'
            : movingSpeed > 0.3
            ? 'Walk'
            : 'Idle';
        this.playDogClip(dog, targetClip, movingSpeed > 4.5 ? 1.25 : 1.0);
        dog.mixer?.update(dt);
      }
    }

    // Dog separation passes so two dogs never overlap!
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < this.dogs.length; i++) {
        for (let j = i + 1; j < this.dogs.length; j++) {
          const a = this.dogs[i];
          const b = this.dogs[j];
          const dx = b.position.x - a.position.x;
          const dz = b.position.z - a.position.z;
          const d = Math.hypot(dx, dz);
          if (d < 1.38) {
            const nx = d > 0.01 ? dx / d : Math.cos(i * 1.9 + j);
            const nz = d > 0.01 ? dz / d : Math.sin(i * 1.9 + j);
            const push = (1.38 - d) * 0.55;
            a.position.x = clamp(a.position.x - nx * push, -66, 66);
            a.position.z = clamp(a.position.z - nz * push, -66, 66);
            b.position.x = clamp(b.position.x + nx * push, -66, 66);
            b.position.z = clamp(b.position.z + nz * push, -66, 66);
          }
        }
      }
    }

    // 3. Cats (smooth wall perching + wandering + fish heist + sarcastic roasts!)
    for (const cat of this.cats) {
      cat.roastCd = Math.max(0, cat.roastCd - dt);
      if (cat.speechTimer > 0) {
        cat.speechTimer -= dt;
        if (cat.speechTimer <= 0) cat.speechText = null;
      }
      cat.tail.rotation.z = Math.sin(nowSec * 3.8) * 0.35;
      const dToPlayer = distXZ(cat.position.x, cat.position.z, playerPos.x, playerPos.z);

      if (cat.id === 'cat_billi' && dToPlayer < 4.5 && cat.roastCd <= 0 && !cat.speechText) {
        cat.roastCd = 14;
        cat.speechText = pickRandom([BILLI_LINES.firstEncounter, ...BILLI_LINES.general]);
        cat.speechTimer = 3.0;
      }

      let catMoveFreq = 0;
      if (cat.state === 'steal_fish' && cat.targetPos) {
        const dx = cat.targetPos.x - cat.position.x;
        const dz = cat.targetPos.z - cat.position.z;
        const dist = Math.hypot(dx, dz);
        catMoveFreq = 11;
        if (dist > 0.6) {
          cat.position.x += (dx / dist) * 5.2 * dt;
          cat.position.z += (dz / dist) * 5.2 * dt;
          cat.yaw = lerpAngle(cat.yaw, Math.atan2(dx, dz), Math.min(1, dt * 8));
          cat.position.y = getWalkableSurfaceY(cat.position.x, cat.position.z);
        } else {
          cat.state = 'flee';
          cat.stateTimer = 4.0;
          cat.targetPos = null;
        }
      } else if (cat.state === 'flee') {
        cat.stateTimer -= dt;
        const dx = cat.perchPos.x - cat.position.x;
        const dz = cat.perchPos.z - cat.position.z;
        const dist = Math.hypot(dx, dz);
        const startGroundY = getWalkableSurfaceY(cat.position.x, cat.position.z);
        if (dist > 0.25) {
          cat.position.x += (dx / dist) * 5.6 * dt;
          cat.position.z += (dz / dist) * 5.6 * dt;
          cat.yaw = lerpAngle(cat.yaw, Math.atan2(dx, dz), Math.min(1, dt * 10));
          catMoveFreq = 14;
        }
        cat.position.y =
          dist < 1.8
            ? THREE.MathUtils.lerp(cat.position.y, cat.perchPos.y, Math.min(1, dt * 8))
            : THREE.MathUtils.lerp(cat.position.y, startGroundY, Math.min(1, dt * 10));

        if (cat.stateTimer <= 0 && dToPlayer > 7.5) {
          cat.state = 'wander';
          cat.chasedCounted = false;
        }
      } else {
        const targetX = cat.homePos.x + Math.sin(nowSec * 0.55 + cat.homePos.z) * 1.6;
        const targetZ = cat.homePos.z + Math.cos(nowSec * 0.45 + cat.homePos.x) * 1.0;
        const dx = targetX - cat.position.x;
        const dz = targetZ - cat.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.15) {
          cat.position.x += (dx / dist) * 1.5 * dt;
          cat.position.z += (dz / dist) * 1.5 * dt;
          cat.yaw = lerpAngle(cat.yaw, Math.atan2(dx, dz), Math.min(1, dt * 5));
          catMoveFreq = 6;
        }
        cat.position.y = getWalkableSurfaceY(cat.position.x, cat.position.z);
      }

      if (catMoveFreq > 0) {
        const sw = Math.sin(nowSec * catMoveFreq) * 0.48;
        cat.legs[0].rotation.x = sw;
        cat.legs[3].rotation.x = sw;
        cat.legs[1].rotation.x = -sw;
        cat.legs[2].rotation.x = -sw;
      } else {
        for (const l of cat.legs) l.rotation.x *= 0.85;
      }
      cat.mesh.position.copy(cat.position);
      cat.mesh.rotation.y = cat.yaw;
    }

    // 4. Lakshmi the Cow
    if (this.cow) {
      this.cow.mooCd = Math.max(0, this.cow.mooCd - dt);
      this.cow.dialogueCd = Math.max(0, this.cow.dialogueCd - dt);
      if (this.cow.speechTimer > 0) {
        this.cow.speechTimer -= dt;
        if (this.cow.speechTimer <= 0) this.cow.speechText = null;
      }

      let tgt: THREE.Vector3 | null = null;
      if (this.cow.state === 'gate_block') tgt = this.cow.gatePos;
      else if (this.cow.state === 'roadblock') {
        this.cow.stateTimer -= dt;
        tgt = this.cow.roadPos;
        if (this.cow.stateTimer <= 0) {
          this.cow.state = 'return';
          this.cow.speechText = LAKSHMI_LINES.grazing;
          this.cow.speechTimer = 3.0;
        }
      } else if (this.cow.state === 'move_to_snack') tgt = this.cow.snackPos;
      else if (this.cow.state === 'return') tgt = this.cow.homePos;

      if (tgt) {
        const dx = tgt.x - this.cow.pos.x;
        const dz = tgt.z - this.cow.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.35) {
          this.cow.pos.x += (dx / dist) * 2.1 * dt;
          this.cow.pos.z += (dz / dist) * 2.1 * dt;
          this.cow.yaw = lerpAngle(this.cow.yaw, Math.atan2(dx, dz), Math.min(1, dt * 4));
        } else {
          if (this.cow.state === 'return') this.cow.state = 'graze';
          if (this.cow.walkAction && this.cow.idleAction && this.cow.walkAction.isRunning()) {
            this.cow.walkAction.stop();
            this.cow.idleAction.play();
          }
        }
      }
      this.cow.pos.y = getWalkableSurfaceY(this.cow.pos.x, this.cow.pos.z);
      this.cow.mesh.position.copy(this.cow.pos);
      this.cow.mesh.rotation.y = this.cow.yaw;
      if (distXZ(this.cow.pos.x, this.cow.pos.z, playerPos.x, playerPos.z) < 45) {
        this.cow.mixer?.update(dt);
      }
    }

    // 5. Pigeons
    for (const p of this.pigeons) {
      const d = distXZ(p.position.x, p.position.z, playerPos.x, playerPos.z);
      if (!p.flying && d < 2.8) {
        p.flying = true;
        p.flyTimer = 4.0;
        this.audio.playPigeonFlutter();
        const a = Math.atan2(p.position.z - playerPos.z, p.position.x - playerPos.x);
        p.vel.set(Math.cos(a) * 5.5, 4.2, Math.sin(a) * 5.5);
      }

      if (p.flying) {
        p.flyTimer -= dt;
        p.position.addScaledVector(p.vel, dt);
        p.vel.y -= 3.2 * dt;
        if (p.position.y > 5.5) p.vel.y = -0.8;
        if (p.position.y < 0.3 && p.flyTimer < 2.0) {
          p.vel.set((p.homePos.x - p.position.x) * 0.8, 1.5, (p.homePos.z - p.position.z) * 0.8);
        }
        p.wingL.rotation.z = Math.sin(nowSec * 30 + p.phase) * 0.8;
        p.wingR.rotation.z = -p.wingL.rotation.z;
        if (p.flyTimer <= 0) {
          p.flying = false;
          p.position.copy(p.homePos);
          p.wingL.rotation.z = 0;
          p.wingR.rotation.z = 0;
        }
      } else {
        p.mesh.rotation.x = Math.max(0, Math.sin(nowSec * 6 + p.phase)) * 0.35;
      }
      p.mesh.position.copy(p.position);
      if (p.flying) {
        p.mesh.rotation.y = Math.atan2(p.vel.x, p.vel.z);
        p.mesh.rotation.x = 0;
      }
    }
  }

  private applyBoneOffset(bone: BoneRest | undefined, rx: number, ry: number, rz: number): void {
    if (!bone) return;
    this.eTmp.set(rx, ry, rz, 'XYZ');
    this.qTmp.setFromEuler(this.eTmp);
    bone.obj.quaternion.copy(bone.rest).multiply(this.qTmp);
  }

  private animateHumanBones(h: HumanNpc, dt: number, moving: boolean, state: HumanState): void {
    const rate = state === 'chase' ? 14 : state === 'celebrate' ? 10 : 6.5;
    h.animTime += dt * rate;
    const s = moving ? Math.sin(h.animTime) : 0;

    this.applyBoneOffset(h.bones.legL, 0, 0, s * (state === 'chase' ? 0.55 : 0.35));
    this.applyBoneOffset(h.bones.legR, 0, 0, -s * (state === 'chase' ? 0.55 : 0.35));

    const downX = -1.25;
    if (state === 'celebrate') {
      const wave = Math.sin(h.animTime) * 0.45;
      this.applyBoneOffset(h.bones.armL, -0.35 + wave, 0.35, 0);
      this.applyBoneOffset(h.bones.armR, -0.35 - wave, -0.35, 0);
      this.applyBoneOffset(h.bones.torso, Math.sin(h.animTime * 0.5) * 0.08, 0, 0);
    } else if (state === 'tired') {
      this.applyBoneOffset(h.bones.armL, downX + 0.35, -0.15, 0);
      this.applyBoneOffset(h.bones.armR, downX + 0.35, 0.15, 0);
      this.applyBoneOffset(h.bones.torso, 0.42, 0, 0);
    } else if (state === 'friendly') {
      this.applyBoneOffset(h.bones.torso, 0.15, 0, 0);
      this.applyBoneOffset(h.bones.armL, downX, 0, 0);
      this.applyBoneOffset(h.bones.armR, downX + 0.75, -0.3 + Math.sin(performance.now() * 0.01) * 0.2, 0);
    } else if (state === 'chase') {
      this.applyBoneOffset(h.bones.armL, downX + 0.35, s * 0.75, 0);
      this.applyBoneOffset(h.bones.armR, downX + 0.65, -s * 0.65, 0);
      this.applyBoneOffset(h.bones.torso, 0.18, 0, 0);
    } else if (state === 'startled' || state === 'annoyed') {
      this.applyBoneOffset(h.bones.armL, -0.25, 0.35, 0);
      this.applyBoneOffset(h.bones.armR, -0.25, -0.35, 0);
      this.applyBoneOffset(h.bones.torso, -0.08, 0, 0);
    } else if (state === 'talking') {
      const gesture = Math.sin(performance.now() * 0.005 + h.animTime) * 0.22;
      this.applyBoneOffset(h.bones.armL, downX + 0.4 + gesture, 0.15, 0);
      this.applyBoneOffset(h.bones.armR, downX + 0.4 - gesture, -0.15, 0);
      this.applyBoneOffset(h.bones.torso, 0.04, 0, 0);
    } else {
      this.applyBoneOffset(h.bones.torso, 0, 0, 0);
      this.applyBoneOffset(h.bones.armL, downX, -s * 0.38, 0);
      this.applyBoneOffset(h.bones.armR, downX, s * 0.38, 0);
    }
  }
}
