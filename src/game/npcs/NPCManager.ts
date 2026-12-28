import * as THREE from 'three';
import { SHOPKEEPER_LINES, STREET_SCENE_LINES } from '../../data/comedy';
import { AreaId } from '../../types/game';
import { clamp, distXZ, lerpAngle, pickRandom } from '../../utils/math';
import { AssetManager } from '../assets/AssetManager';
import { AudioManager } from '../audio/AudioManager';
import { WorldItem } from '../interactions/InteractionSystem';
import { getWalkableSurfaceY } from '../world/ChintupuramWorld';
import { TextureFactory } from '../world/TextureFactory';

export type HumanRole = 'babu' | 'raju' | 'watchman' | 'catcher' | 'child' | 'pedestrian';
export type HumanTemperament = 'feeder' | 'grumpy' | 'kid' | 'enforcer';
export type HumanState =
  | 'idle'
  | 'patrol'
  | 'yield'
  | 'flee'
  | 'chase'
  | 'beat'
  | 'toss'
  | 'startled'
  | 'petting'
  | 'stunned'
  | 'returning';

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

export interface HumanNpc {
  id: string;
  name: string;
  role: HumanRole;
  temperament: HumanTemperament;
  voicePitch: number;
  mesh: THREE.Object3D;
  bones: HumanBones;
  position: THREE.Vector3;
  homePos: THREE.Vector3;
  knockVel: THREE.Vector2;
  waypoints: THREE.Vector3[];
  wpIndex: number;
  yaw: number;
  state: HumanState;
  stateTimer: number;
  chaseCooldown: number;
  swatCooldown: number;
  biscuitCd: number;
  blockReactCd: number;
  barkAnnoyance: number;
  annoyDecay: number;
  droppedPanicLoot: boolean;
  animTime: number;
  speechText: string | null;
  speechTimer: number;
  speechTone: 'angry' | 'friendly' | 'funny';
}

export interface CourtshipProgress {
  giftDone: boolean;
  courageDone: boolean;
  trickDone: boolean;
}

export interface DogNpc {
  id: string;
  name: string;
  gangId: 'park_crew' | 'alley_crew' | 'neutral';
  isMateable: boolean;
  inHeat: boolean;
  isPuppy?: boolean;
  mesh: THREE.Object3D;
  heatRing?: THREE.Mesh;
  fightRing?: THREE.Mesh;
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
    | 'steal_food'
    | 'romance_dance'
    | 'rival_challenge'
    | 'retreat';
  fightPhase: 'circle' | 'telegraph' | 'lunge';
  fightTimer: number;
  stateTimer: number;
  attackCd: number;
  stopCd: number;
  allyBiteCd: number;
  rivalHp: number;
  maxHp: number;
  befriended: boolean;
  following: boolean;
  affection: number;
  courtship: CourtshipProgress;
  mated: boolean;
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
  state: 'wander' | 'flee' | 'perched';
  stateTimer: number;
  chasedCounted: boolean;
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
  onChaseStarted: (npcId: string, role: HumanRole) => void;
  onChaseEscaped: (npcId: string, role: HumanRole) => void;
  onPlayerSwatted: (damage: number, fromPos: THREE.Vector3, attackerName: string) => void;
  onThrowBiscuit: (fromPos: THREE.Vector3) => void;
  onPanicLootDrop: (pos: THREE.Vector3) => void;
  onBallReturnedToMunna: () => void;
  onCatChased: (catId: string) => void;
  onDogBefriended: (dogId: string, dogName: string) => void;
  onGangRivalDefeated: (dogName: string, pos: THREE.Vector3) => void;
  onDogStoleFood: (dogName: string, itemLabel: string) => void;
  onCourtshipStep: (mateName: string, stepText: string) => void;
  onRomanceComplete: (mateName: string) => void;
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
    roadPos: THREE.Vector3;
    state: 'graze' | 'roadblock' | 'return';
    stateTimer: number;
    yaw: number;
    mooCd: number;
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

  public async populate(hasPuppyAlready: boolean): Promise<void> {
    // 1. Human NPCs (10 lively Chintupuram locals + Municipal Dog Catcher!)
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
      hasStick: true,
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
    });

    await this.spawnHuman({
      id: 'ramu',
      name: 'Watchman Ramu',
      role: 'watchman',
      temperament: 'enforcer',
      voicePitch: 0.82,
      model: '/assets/models/characters/Man_Watchman.glb',
      height: 1.78,
      home: new THREE.Vector3(-18, 0, 12.6),
      waypoints: [
        new THREE.Vector3(-14, 0, 12.6),
        new THREE.Vector3(-27, 0, 12.6),
        new THREE.Vector3(-26, 0, 18.5),
        new THREE.Vector3(-17, 0, 18.5),
      ],
      hasStick: true,
    });

    await this.spawnHuman({
      id: 'vikram',
      name: 'Dog Catcher Vikram',
      role: 'catcher',
      temperament: 'enforcer',
      voicePitch: 0.78,
      model: '/assets/models/characters/Man_Watchman.glb',
      height: 1.8,
      home: new THREE.Vector3(34, 0, -8.5),
      waypoints: [new THREE.Vector3(34, 0, -8.5), new THREE.Vector3(38, 0, -8.5)],
      hasStick: true,
    });

    await this.spawnHuman({
      id: 'munna',
      name: 'Little Munna',
      role: 'child',
      temperament: 'kid',
      voicePitch: 1.38,
      model: '/assets/models/characters/Man_Casual.glb',
      height: 1.24,
      home: new THREE.Vector3(-24, 0, -21),
      waypoints: [
        new THREE.Vector3(-24, 0, -21),
        new THREE.Vector3(-28, 0, -22),
        new THREE.Vector3(-26, 0, -17),
      ],
    });

    await this.spawnHuman({
      id: 'ped_1',
      name: 'Lakshmi Aunty',
      role: 'pedestrian',
      temperament: 'feeder',
      voicePitch: 1.22,
      model: '/assets/models/characters/Woman_Casual.glb',
      height: 1.65,
      home: new THREE.Vector3(14, 0, 12),
      waypoints: [
        new THREE.Vector3(14, 0, 12),
        new THREE.Vector3(24, 0, 12),
        new THREE.Vector3(24, 0, 20),
        new THREE.Vector3(14, 0, 20),
      ],
    });

    await this.spawnHuman({
      id: 'ped_2',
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

    await this.spawnHuman({
      id: 'ped_3',
      name: 'Kavya Didi',
      role: 'pedestrian',
      temperament: 'grumpy',
      voicePitch: 1.28,
      model: '/assets/models/characters/Woman_Formal.glb',
      height: 1.66,
      home: new THREE.Vector3(-5, 0, -9.2),
      waypoints: [
        new THREE.Vector3(-5, 0, -9.2),
        new THREE.Vector3(-15, 0, -10.5),
        new THREE.Vector3(-15, 0, 7.2),
      ],
    });

    await this.spawnHuman({
      id: 'ped_4',
      name: 'Ramesh Uncle',
      role: 'pedestrian',
      temperament: 'feeder',
      voicePitch: 0.92,
      model: '/assets/models/characters/Man_Casual.glb',
      height: 1.7,
      home: new THREE.Vector3(-12.5, 0, -9.5),
      waypoints: [new THREE.Vector3(-12.5, 0, -9.5), new THREE.Vector3(-7.5, 0, -9.5)],
    });

    await this.spawnHuman({
      id: 'ped_5',
      name: 'Meena Aunty',
      role: 'pedestrian',
      temperament: 'grumpy',
      voicePitch: 1.24,
      model: '/assets/models/characters/Woman_Casual.glb',
      height: 1.63,
      home: new THREE.Vector3(-15, 0, 9.5),
      waypoints: [new THREE.Vector3(-15, 0, 9.5), new THREE.Vector3(-24, 0, 9.5)],
    });

    // 2. Street Dogs: 2 Rival Street Gangs + Friendly Buddy + 2 Female Dogs in Heat!
    await this.spawnDog('shiro', 'Shiro (Park Gang)', 'park_crew', '/assets/models/animals/Husky.glb', new THREE.Vector3(-16, 0, -18), 'roam', 0.86, false, false);
    await this.spawnDog('bruno', 'Bruno (Park Gang)', 'park_crew', '/assets/models/animals/Fox.glb', new THREE.Vector3(-26, 0, -14), 'roam', 0.94, false, false, '#4e342e');
    await this.spawnDog('kaalu', 'Kaalu (Alley Gang)', 'alley_crew', '/assets/models/animals/Fox.glb', new THREE.Vector3(21, 0, -16), 'roam', 0.78, false, false);
    await this.spawnDog('rocky', 'Rocky (Alley Gang)', 'alley_crew', '/assets/models/animals/Husky.glb', new THREE.Vector3(23, 0, 14), 'roam', 0.82, false, false, '#6d4c41');
    await this.spawnDog('moti', 'Moti (Buddy)', 'neutral', '/assets/models/animals/ShibaInu.glb', new THREE.Vector3(-19, 0, 16), 'sleep', 0.95, false, false, '#b57b45');
    await this.spawnDog('rani', 'Rani', 'neutral', '/assets/models/animals/ShibaInu.glb', new THREE.Vector3(-21, 0, -16), 'roam', 1.25, true, true, '#e8b478');
    await this.spawnDog('laila', 'Laila', 'neutral', '/assets/models/animals/ShibaInu.glb', new THREE.Vector3(18, 0, 18), 'roam', 1.3, true, true, '#f0d5a8');

    if (hasPuppyAlready) {
      await this.spawnPuppy(new THREE.Vector3(-5, 0, 9));
    }

    // 3. Cats (perched squarely on solid walls / benches: Mandi compound wall y=1.40, Park bench seat y=0.575)
    this.spawnCat('cat_mandi', 'Billi Rani', new THREE.Vector3(25, 0, 18), new THREE.Vector3(32.5, 1.4, 20.0));
    this.spawnCat('cat_park', 'Ginger Paws', new THREE.Vector3(-31.5, 0, -26.5), new THREE.Vector3(-33.88, 0.575, -22.0));

    // 4. Street Cow (Lakshmi — stars in Sacred Cow Roadblock events!)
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
      const walkClip =
        cowAsset.animations.find((a) => a.name.includes('Walk')) ?? idleClip;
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
      roadPos: new THREE.Vector3(7.5, 0, 1.8),
      state: 'graze',
      stateTimer: 0,
      yaw: -0.7,
      mooCd: 0,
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
    hasStick?: boolean;
  }): Promise<void> {
    const asset = await this.assets.instantiate(cfg.model, cfg.height);
    asset.scene.position.copy(cfg.home);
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

    if (cfg.hasStick && bones.handR) {
      const stick = new THREE.Mesh(
        new THREE.CylinderGeometry(0.00028, 0.00035, 0.0085, 7),
        new THREE.MeshStandardMaterial({
          color: cfg.role === 'catcher' ? 0x1565c0 : cfg.role === 'watchman' ? 0x6d4c41 : 0xd84315,
          roughness: 0.7,
        })
      );
      stick.position.set(0, 0.004, 0.002);
      stick.rotation.z = Math.PI * 0.45;
      bones.handR.add(stick);
    }

    const npc: HumanNpc = {
      id: cfg.id,
      name: cfg.name,
      role: cfg.role,
      temperament: cfg.temperament,
      voicePitch: cfg.voicePitch,
      mesh: asset.scene,
      bones,
      position: cfg.home.clone(),
      homePos: cfg.home.clone(),
      knockVel: new THREE.Vector2(),
      waypoints: cfg.waypoints,
      wpIndex: 0,
      yaw: 0,
      state: 'patrol',
      stateTimer: 0,
      chaseCooldown: 0,
      swatCooldown: 0,
      biscuitCd: 0,
      blockReactCd: 0,
      barkAnnoyance: 0,
      annoyDecay: 0,
      droppedPanicLoot: false,
      animTime: Math.random() * 10,
      speechText: null,
      speechTimer: 0,
      speechTone: 'funny',
    };
    this.animateHumanBones(npc, 0, false, 'patrol');
    this.humans.push(npc);
  }

  private async spawnDog(
    id: string,
    name: string,
    gangId: DogNpc['gangId'],
    modelUrl: string,
    home: THREE.Vector3,
    initialState: 'roam' | 'sleep',
    pitch: number,
    isMateable: boolean,
    inHeat: boolean,
    coatTint?: string
  ): Promise<DogNpc> {
    const asset = await this.assets.instantiate(modelUrl, 0.64);
    asset.scene.position.copy(home);
    this.addContactShadow(asset.scene, 0.85, 1.0);

    if (coatTint) {
      const col = new THREE.Color(coatTint);
      asset.scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          if (!Array.isArray(m.material) && (m.material as THREE.MeshStandardMaterial).color) {
            const std = m.material.clone() as THREE.MeshStandardMaterial;
            const hsl = { h: 0, s: 0, l: 0 };
            std.color.getHSL(hsl);
            if (hsl.l > 0.25 && hsl.l < 0.78) std.color.copy(col);
            m.material = std;
          }
        }
      });
    }

    let heatRing: THREE.Mesh | undefined;
    if (isMateable) {
      const ribbon = new THREE.Mesh(
        new THREE.TorusGeometry(0.11, 0.024, 8, 16),
        new THREE.MeshStandardMaterial({ color: 0xe91e63, roughness: 0.4 })
      );
      ribbon.rotation.x = Math.PI * 0.42;
      ribbon.position.set(0, 0.43, 0.16);
      asset.scene.add(ribbon);

      heatRing = new THREE.Mesh(
        new THREE.RingGeometry(0.45, 0.62, 20),
        new THREE.MeshBasicMaterial({
          color: 0xff4081,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.72,
        })
      );
      heatRing.rotation.x = -Math.PI / 2;
      heatRing.position.y = 0.04;
      heatRing.visible = inHeat;
      asset.scene.add(heatRing);
    }

    let fightRing: THREE.Mesh | undefined;
    if (!isMateable && gangId !== 'neutral') {
      // Rival gang bandana & ground telegraph ring (visible only when telegraphing a lunge!)
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.11, 0.022, 8, 16),
        new THREE.MeshStandardMaterial({
          color: gangId === 'park_crew' ? 0x29b6f6 : 0xe53935,
          roughness: 0.5,
        })
      );
      band.rotation.x = Math.PI * 0.42;
      if (modelUrl.includes('Fox.glb')) {
        band.position.set(0, 0.4, 0.25);
      } else {
        band.position.set(0, 0.43, 0.16);
      }
      asset.scene.add(band);

      fightRing = new THREE.Mesh(
        new THREE.RingGeometry(0.48, 0.66, 20),
        new THREE.MeshBasicMaterial({
          color: 0xff3d00,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.85,
        })
      );
      fightRing.rotation.x = -Math.PI / 2;
      fightRing.position.y = 0.04;
      fightRing.visible = false;
      asset.scene.add(fightRing);
    }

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
      gangId,
      isMateable,
      inHeat,
      mesh: asset.scene,
      heatRing,
      fightRing,
      mixer,
      actions,
      currentClip: '',
      position: home.clone(),
      homePos: home.clone(),
      knockVel: new THREE.Vector2(),
      yaw: Math.random() * Math.PI * 2,
      pitch,
      state: initialState,
      fightPhase: 'circle',
      fightTimer: 1.0,
      stateTimer: 4 + Math.random() * 5,
      attackCd: 0,
      stopCd: 0,
      allyBiteCd: 0,
      rivalHp: 3,
      maxHp: 3,
      befriended: false,
      following: false,
      affection: 0,
      courtship: { giftDone: false, courageDone: false, trickDone: false },
      mated: false,
      targetFood: null,
      speechText: null,
      speechTimer: 0,
    };
    this.playDogClip(dog, initialState === 'sleep' ? 'Death' : 'Idle', 1);
    this.dogs.push(dog);
    return dog;
  }

  public async spawnPuppy(nearPos: THREE.Vector3): Promise<void> {
    if (this.dogs.some((d) => d.isPuppy)) return;
    const asset = await this.assets.instantiate('/assets/models/animals/ShibaInu.glb', 0.36);
    asset.scene.position.set(nearPos.x + 0.8, 0, nearPos.z + 0.8);
    this.addContactShadow(asset.scene, 0.5, 0.6);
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

    const pup: DogNpc = {
      id: 'chotu_pup',
      name: 'Chotu (Pup)',
      gangId: 'neutral',
      isMateable: false,
      inHeat: false,
      isPuppy: true,
      mesh: asset.scene,
      mixer,
      actions,
      currentClip: '',
      position: asset.scene.position.clone(),
      homePos: nearPos.clone(),
      knockVel: new THREE.Vector2(),
      yaw: 0,
      pitch: 1.85,
      state: 'friend_follow',
      fightPhase: 'circle',
      fightTimer: 0,
      stateTimer: 0,
      attackCd: 0,
      stopCd: 0,
      allyBiteCd: 0,
      rivalHp: 99,
      maxHp: 99,
      befriended: true,
      following: true,
      affection: 100,
      courtship: { giftDone: true, courageDone: true, trickDone: true },
      mated: true,
      targetFood: null,
      speechText: 'Yip! Following Dad!',
      speechTimer: 3.5,
    };
    this.playDogClip(pup, 'Walk', 1.4);
    this.dogs.push(pup);
  }

  private spawnCat(id: string, name: string, home: THREE.Vector3, perch: THREE.Vector3): void {
    const g = new THREE.Group();
    const furMat = new THREE.MeshStandardMaterial({
      color: id === 'cat_mandi' ? 0xf57c00 : 0x37474f,
      roughness: 0.72,
    });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xfff8e1, roughness: 0.8 });
    const earInnerMat = new THREE.MeshStandardMaterial({ color: 0xf48fb1, roughness: 0.7 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: id === 'cat_mandi' ? 0x76ff03 : 0xffd54f });
    const darkMat = new THREE.MeshBasicMaterial({ color: 0x111111 });

    // Sleek rounded torso & chest
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.28, 4, 10), furMat);
    body.rotation.x = Math.PI / 2;
    body.scale.set(0.95, 1.0, 1.02);
    body.position.y = 0.25;
    body.castShadow = true;

    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 8), creamMat);
    chest.position.set(0, 0.23, 0.14);

    // Expressive rounded head with pointed ears, inner pink, glowing cat eyes, whiskers/nose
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

  private spawnHitSparks(pos: THREE.Vector3, color = 0xffc82c, count = 7): void {
    const mat = new THREE.MeshBasicMaterial({ color });
    const geo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(pos.x, pos.y + 0.45, pos.z);
      this.scene.add(m);
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3(Math.cos(a) * 4.2, 2.5 + Math.random() * 2, Math.sin(a) * 4.2),
        life: 0.45,
        spin: 12,
      });
    }
  }

  public getCourtshipStatusText(dog: DogNpc): string {
    const missing: string[] = [];
    if (!dog.courtship.giftDone) missing.push('Drop Food/Gift (X)');
    if (!dog.courtship.courageDone) missing.push('Beat Rival / Chase Cat');
    if (!dog.courtship.trickDone) missing.push('Beg (1) or Roll (3)');
    if (missing.length === 0) return `100% Impressed! Press E to Mate ♥`;
    const done = 3 - missing.length;
    return `${done}/3 Tasks: ${missing.join(' • ')}`;
  }

  private syncDogAffection(dog: DogNpc): void {
    const count =
      (dog.courtship.giftDone ? 1 : 0) +
      (dog.courtship.courageDone ? 1 : 0) +
      (dog.courtship.trickDone ? 1 : 0);
    dog.affection = count === 3 ? 100 : count * 33;
  }

  private unlockCourageForFemaleDogs(reason: string): void {
    for (const d of this.dogs) {
      if (d.isMateable && !d.mated && !d.courtship.courageDone) {
        d.courtship.courageDone = true;
        this.syncDogAffection(d);
        this.callbacks.onCourtshipStep(d.name, `Impressed by ${reason}!`);
      }
    }
  }

  public onPlayerTrick(playerPos: THREE.Vector3, trick: 'beg' | 'roll'): void {
    for (const d of this.dogs) {
      if (!d.isMateable || d.mated) continue;
      if (distXZ(d.position.x, d.position.z, playerPos.x, playerPos.z) < 8.5) {
        if (!d.courtship.trickDone) {
          d.courtship.trickDone = true;
          this.syncDogAffection(d);
          this.callbacks.onCourtshipStep(
            d.name,
            `Charmed by Chintu's ${trick === 'beg' ? 'Beg' : 'Roll'}!`
          );
        }
        this.spawnHearts(d.position, 6);
        this.audio.playBark(d.pitch, 0.45);
        this.sayDog(d, this.getCourtshipStatusText(d), 3.2);
      }
    }
  }

  public findConnectableDogNearby(playerPos: THREE.Vector3): DogNpc | null {
    for (const dog of this.dogs) {
      if (dog.isPuppy) continue;
      if (dog.isMateable && !dog.mated && distXZ(dog.position.x, dog.position.z, playerPos.x, playerPos.z) < 3.0) {
        return dog;
      }
      if (!dog.isMateable && !dog.befriended && dog.state !== 'rival_challenge' && distXZ(dog.position.x, dog.position.z, playerPos.x, playerPos.z) < 2.8) {
        return dog;
      }
    }
    return null;
  }

  public findToggleablePackDogNearby(playerPos: THREE.Vector3): DogNpc | null {
    let best: DogNpc | null = null;
    let bestD = 3.4;
    for (const dog of this.dogs) {
      if (!dog.befriended) continue;
      const d = distXZ(dog.position.x, dog.position.z, playerPos.x, playerPos.z);
      if (d < bestD || (dog.following && d < 3.4 && best && !best.following)) {
        bestD = d;
        best = dog;
      }
    }
    return best;
  }

  public togglePackFollowNearby(
    playerPos: THREE.Vector3
  ): { mode: 'unfollow' | 'follow' | 'none'; name: string } {
    const followers = this.dogs.filter((d) => d.befriended && d.following);
    const activeMate = this.dogs.find(
      (d) => d.isMateable && !d.mated && distXZ(d.position.x, d.position.z, playerPos.x, playerPos.z) < 7.0
    );

    // Near an active Love Mission mate? Dismiss ALL following pack dogs in one press so nobody gets in the way!
    if (activeMate && followers.length > 0) {
      for (const d of followers) {
        d.following = false;
        d.state = 'roam';
        d.targetFood = null;
        // Step homePos politely away from the mate
        const ang = Math.atan2(d.position.x - activeMate.position.x, d.position.z - activeMate.position.z);
        d.homePos.set(
          clamp(activeMate.position.x + Math.sin(ang) * 7.5, -58, 58),
          0,
          clamp(activeMate.position.z + Math.cos(ang) * 7.5, -58, 58)
        );
        d.yaw = Math.atan2(d.homePos.x - d.position.x, d.homePos.z - d.position.z);
        this.sayDog(d, 'Giving you privacy, Boss! ♥', 2.4);
      }
      return {
        mode: 'unfollow',
        name: followers.length === 1 ? followers[0].name : `${followers.length} pack dogs`,
      };
    }

    const nearPack = this.findToggleablePackDogNearby(playerPos);
    if (nearPack) {
      nearPack.following = !nearPack.following;
      if (!nearPack.following) {
        nearPack.state = 'roam';
        nearPack.targetFood = null;
        nearPack.homePos.copy(nearPack.position);
        this.sayDog(nearPack, 'Chilling right here, Boss!', 2.3);
        return { mode: 'unfollow', name: nearPack.name };
      }
      nearPack.state = 'friend_follow';
      this.sayDog(nearPack, 'Back on patrol with Boss!', 2.3);
      return { mode: 'follow', name: nearPack.name };
    }

    if (followers.length > 0) {
      for (const d of followers) {
        d.following = false;
        d.state = 'roam';
        d.targetFood = null;
        d.homePos.copy(d.position);
        this.sayDog(d, 'Staying behind to guard the block!', 2.3);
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
        this.sayDog(d, 'Squad rolling out!', 2.2);
      }
      return {
        mode: 'follow',
        name: allBefriended.length === 1 ? allBefriended[0].name : `${allBefriended.length} pack dogs`,
      };
    }

    return { mode: 'none', name: '' };
  }

  public async connectOrCourtDog(dog: DogNpc, playerPos: THREE.Vector3): Promise<'connected' | 'need_tasks' | 'mated'> {
    if (!dog.isMateable) {
      dog.befriended = true;
      dog.following = true;
      dog.state = 'friend_follow';
      this.audio.playBark(dog.pitch, 0.55);
      this.sayDog(dog, 'Street Pack Ally! (Press U anytime to Unfollow)', 2.8);
      this.callbacks.onDogBefriended(dog.id, dog.name);
      return 'connected';
    }

    if (dog.affection < 100) {
      this.sayDog(dog, this.getCourtshipStatusText(dog), 3.4);
      this.audio.playBark(dog.pitch, 0.45);
      this.triggerGangWarNear(dog.position);
      return 'need_tasks';
    }

    dog.mated = true;
    dog.inHeat = false;
    if (dog.heatRing) dog.heatRing.visible = false;
    dog.befriended = true;
    dog.following = true;
    dog.state = 'romance_dance';
    dog.stateTimer = 3.0;
    this.spawnHearts(dog.position, 14);
    this.audio.playDogRomance();
    this.sayDog(dog, 'Mated & Happy! Welcome Chotu! ♥', 3.4);
    await this.spawnPuppy(playerPos);
    this.callbacks.onRomanceComplete(dog.name);
    return 'mated';
  }

  public triggerGangWarNear(spot: THREE.Vector3, specificGang?: DogNpc['gangId']): void {
    let started = false;
    for (const dog of this.dogs) {
      if (dog.isMateable || dog.isPuppy || dog.befriended) continue;
      const gangMatch = specificGang ? dog.gangId === specificGang : distXZ(dog.position.x, dog.position.z, spot.x, spot.z) < 24;
      if (gangMatch && dog.state !== 'rival_challenge' && dog.state !== 'retreat') {
        dog.state = 'rival_challenge';
        dog.fightPhase = 'circle';
        dog.fightTimer = 0.8 + Math.random() * 0.5;
        dog.stateTimer = 18;
        dog.rivalHp = dog.maxHp;
        this.sayDog(dog, 'GRRR! Gang War!!', 2.4);
        started = true;
      }
    }
    if (started) this.audio.playGrowl(true);
  }

  public triggerTheftReaction(
    ownerNpcId: string | undefined,
    sneaking: boolean,
    area: AreaId,
    isAlleyPlatter = false
  ): void {
    for (const h of this.humans) {
      const matchOwner = ownerNpcId && h.id === ownerNpcId;
      const matchWatchman = area === 'colony' && h.role === 'watchman';
      if (!matchOwner && !matchWatchman) continue;
      if (sneaking && !isAlleyPlatter && Math.random() < 0.5) {
        this.sayHuman(h, 'Hmm? Wind blew something?', 'funny', 2.2);
        continue;
      }
      this.startHumanChase(
        h,
        isAlleyPlatter
          ? pickRandom(SHOPKEEPER_LINES.alleySteal)
          : h.role === 'babu'
          ? pickRandom(SHOPKEEPER_LINES.chickenSteal)
          : h.role === 'raju'
          ? pickRandom(SHOPKEEPER_LINES.chaiSteal)
          : pickRandom(SHOPKEEPER_LINES.watchman)
      );
    }
  }

  private startHumanChase(h: HumanNpc, line: string): void {
    if (h.state === 'chase' || h.state === 'beat') return;
    h.state = 'chase';
    h.stateTimer = h.role === 'catcher' ? 14 : 11;
    this.sayHuman(h, line, 'angry', 2.8);
    if (h.role === 'watchman' || h.role === 'catcher') this.audio.playWhistle();
    else this.audio.playHumanShout('angry', h.voicePitch);
    this.callbacks.onChaseStarted(h.id, h.role);
  }

  public summonThreeStarCatcher(): void {
    const vikram = this.humans.find((h) => h.role === 'catcher');
    if (vikram && vikram.state !== 'chase' && vikram.state !== 'beat' && vikram.chaseCooldown <= 0) {
      this.startHumanChase(vikram, '3-STAR ALERT! Municipal Dog Catcher incoming!');
    }
  }

  public triggerBucketChaos(area: AreaId): void {
    if (area !== 'colony') return;
    const ramu = this.humans.find((h) => h.role === 'watchman');
    if (ramu && ramu.chaseCooldown <= 0) {
      this.startHumanChase(ramu, pickRandom(SHOPKEEPER_LINES.watchman));
    }
  }

  public triggerTerritoryReaction(playerPos: THREE.Vector3): void {
    for (const h of this.humans) {
      if (distXZ(h.position.x, h.position.z, playerPos.x, playerPos.z) < 9) {
        this.sayHuman(h, pickRandom(SHOPKEEPER_LINES.territoryMark), 'angry', 2.4);
        this.audio.playHumanShout('angry', h.voicePitch);
        break;
      }
    }
    this.triggerGangWarNear(playerPos);
  }

  private damageRivalDog(dog: DogNpc, fromPos: THREE.Vector3, dmg = 1): boolean {
    const dx = dog.position.x - fromPos.x;
    const dz = dog.position.z - fromPos.z;
    const len = Math.max(0.1, Math.hypot(dx, dz));
    dog.knockVel.set((dx / len) * 9.0, (dz / len) * 9.0);
    dog.rivalHp -= dmg;
    dog.fightPhase = 'circle';
    dog.fightTimer = 1.0;
    if (dog.fightRing) dog.fightRing.visible = false;
    this.spawnHitSparks(dog.position, 0xffc82c, 7);
    this.audio.playWhine();

    if (dog.rivalHp <= 0) {
      dog.state = 'retreat';
      dog.stateTimer = 10;
      dog.rivalHp = dog.maxHp;
      this.sayDog(dog, 'YIPE! You win this turf!', 2.8);
      this.unlockCourageForFemaleDogs(`defeating ${dog.name}`);
      this.callbacks.onGangRivalDefeated(dog.name, dog.position.clone());
      return true;
    } else {
      dog.state = 'rival_challenge';
      dog.stateTimer = 16;
      this.sayDog(dog, 'YELP! GRRR!!', 1.6);
      return false;
    }
  }

  public onPlayerBite(playerPos: THREE.Vector3): { stunnedHuman: boolean; hitRival: boolean } {
    let stunnedHuman = false;
    let hitRival = false;

    for (const h of this.humans) {
      if (h.role === 'child') continue;
      const d = distXZ(h.position.x, h.position.z, playerPos.x, playerPos.z);
      if (d < 2.2) {
        h.state = 'stunned';
        h.stateTimer = 3.0;
        const dx = h.position.x - playerPos.x;
        const dz = h.position.z - playerPos.z;
        const len = Math.max(0.1, Math.hypot(dx, dz));
        h.knockVel.set((dx / len) * 7.2, (dz / len) * 7.2);
        this.spawnHitSparks(h.position, 0xff5252, 5);
        this.sayHuman(h, pickRandom(SHOPKEEPER_LINES.ankleBite), 'angry', 2.4);
        this.audio.playHumanShout('panic', h.voicePitch);
        stunnedHuman = true;
      }
    }

    for (const dog of this.dogs) {
      if (dog.isPuppy || dog.isMateable || dog.befriended || dog.state === 'retreat') continue;
      const d = distXZ(dog.position.x, dog.position.z, playerPos.x, playerPos.z);
      if (d < 2.4) {
        hitRival = true;
        this.damageRivalDog(dog, playerPos, 1);
        // Alert same-gang partner nearby to join the Gang War!
        this.triggerGangWarNear(dog.position, dog.gangId);
      }
    }

    return { stunnedHuman, hitRival };
  }

  public onPlayerBark(playerPos: THREE.Vector3, isHowl: boolean): void {
    const barkRadius = isHowl ? 18 : 9.0;

    for (const h of this.humans) {
      const d = distXZ(h.position.x, h.position.z, playerPos.x, playerPos.z);
      if (d >= barkRadius) continue;

      h.barkAnnoyance += d < 4.5 ? 1 : 0.5;
      h.annoyDecay = 7.0;

      if (h.temperament === 'enforcer') {
        if (h.barkAnnoyance >= 2 && h.chaseCooldown <= 0) {
          this.startHumanChase(h, 'ENOUGH BARKING!! Come here you nuisance!');
        } else if (h.state === 'patrol' || h.state === 'idle' || h.state === 'yield') {
          h.state = 'startled';
          h.stateTimer = 1.5;
          this.sayHuman(h, 'Oy! Stop barking outside my shop!', 'angry', 2.2);
          this.audio.playHumanShout('angry', h.voicePitch);
        }
      } else if (h.temperament === 'grumpy') {
        if (h.barkAnnoyance >= 2 && d < 6.5) {
          // DogTA panic flee + loot drop!
          h.state = 'flee';
          h.stateTimer = 4.5;
          this.sayHuman(h, 'AYYO MAD DOG!! HELP!!', 'angry', 2.6);
          this.audio.playHumanShout('panic', h.voicePitch);
          if (!h.droppedPanicLoot) {
            h.droppedPanicLoot = true;
            this.callbacks.onPanicLootDrop(h.position.clone());
          }
        } else {
          h.state = 'startled';
          h.stateTimer = 1.5;
          this.sayHuman(h, pickRandom(SHOPKEEPER_LINES.grumpyBlocked), 'angry', 2.2);
          this.audio.playHumanShout('startled', h.voicePitch);
        }
      } else if (h.temperament === 'feeder') {
        if (h.biscuitCd <= 0 && d < 5.5 && Math.random() < 0.5) {
          this.humanTossBiscuit(h);
        } else {
          h.state = 'startled';
          h.stateTimer = 1.4;
          this.sayHuman(h, 'Whoa! Hungry or just excited, Chintu?', 'funny', 2.2);
          this.audio.playHumanShout('startled', h.voicePitch);
        }
      } else if (h.temperament === 'kid') {
        h.state = 'petting';
        h.stateTimer = 2.0;
        this.sayHuman(h, 'Haha! Bark louder Chintu!', 'friendly', 2.0);
        this.audio.playHumanShout('friendly', h.voicePitch);
      }
    }

    if (this.cow && distXZ(this.cow.pos.x, this.cow.pos.z, playerPos.x, playerPos.z) < 7.5 && this.cow.mooCd <= 0) {
      this.cow.mooCd = 5.0;
      this.audio.playCowMoo();
    }

    for (const dog of this.dogs) {
      if (dog.isPuppy) {
        this.audio.playPuppyYip();
        continue;
      }
      const d = distXZ(dog.position.x, dog.position.z, playerPos.x, playerPos.z);
      if (d >= barkRadius + 4) continue;

      if (dog.state === 'sleep') {
        dog.state = 'roam';
        dog.stateTimer = 4;
        this.sayDog(dog, 'Borf?! Who woke me up?!', 2.4);
        this.audio.playBark(dog.pitch, 0.55);
      } else if (isHowl) {
        this.sayDog(dog, 'AWOOOOO!!', 2.6);
        setTimeout(() => this.audio.playBark(dog.pitch, 0.5), 240);
        if (dog.befriended) dog.state = 'friend_follow';
      } else if (dog.state === 'rival_challenge' && d < 3.6) {
        // Close power-bark staggers and knocks back fighting rivals!
        const dx = dog.position.x - playerPos.x;
        const dz = dog.position.z - playerPos.z;
        const len = Math.max(0.1, Math.hypot(dx, dz));
        dog.knockVel.set((dx / len) * 6.5, (dz / len) * 6.5);
        dog.fightPhase = 'circle';
        dog.fightTimer = 1.2;
        if (dog.fightRing) dog.fightRing.visible = false;
        this.audio.playGrowl(true);
      } else if (d < 6.8) {
        if (dog.isMateable && !dog.mated) {
          this.audio.playBark(dog.pitch, 0.45);
          this.sayDog(dog, this.getCourtshipStatusText(dog), 3.0);
          this.triggerGangWarNear(dog.position);
        } else if (!dog.befriended && dog.gangId !== 'neutral' && d < 5.5) {
          // Barking back-and-forth starts a Gang War with rival crews!
          this.audio.playBark(dog.pitch, 0.65, true);
          this.triggerGangWarNear(dog.position, dog.gangId);
        } else {
          this.audio.playBark(dog.pitch, 0.55);
          if (!dog.befriended) {
            this.sayDog(dog, 'Woof! Press E to Connect!', 2.0);
          }
        }
      }
    }

    for (const cat of this.cats) {
      const d = distXZ(cat.position.x, cat.position.z, playerPos.x, playerPos.z);
      if (d < barkRadius && cat.state !== 'flee') {
        cat.state = 'flee';
        cat.stateTimer = 5.0;
        this.audio.playCatMeow(true);
        cat.speechText = 'HISS! Crazy street dog!';
        cat.speechTimer = 2.2;
        if (!cat.chasedCounted) {
          cat.chasedCounted = true;
          this.unlockCourageForFemaleDogs(`chasing ${cat.name}`);
          this.callbacks.onCatChased(cat.id);
        }
      }
    }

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

  private humanTossBiscuit(h: HumanNpc): void {
    h.state = 'toss';
    h.stateTimer = 1.2;
    h.biscuitCd = 16;
    this.sayHuman(h, pickRandom(SHOPKEEPER_LINES.biscuitToss), 'friendly', 2.4);
    this.audio.playHumanShout('friendly', h.voicePitch);
    this.callbacks.onThrowBiscuit(h.position);
  }

  public onPlayerDroppedItem(item: WorldItem): void {
    // Prioritize unmated female dogs in heat FIRST so Pack Allies never steal Love Mission gifts!
    for (const dog of this.dogs) {
      if (!dog.isMateable || dog.mated || dog.state === 'sleep') continue;
      if (distXZ(dog.position.x, dog.position.z, item.position.x, item.position.z) < 13) {
        if (item.isFood || item.category === 'slipper') {
          dog.targetFood = item;
          dog.state = 'steal_food';
          this.sayDog(dog, 'Ooh, a gift for me?! ♥', 2.4);
          return;
        }
      }
    }

    for (const dog of this.dogs) {
      if (dog.state === 'sleep' || dog.isPuppy) continue;
      if (distXZ(dog.position.x, dog.position.z, item.position.x, item.position.z) < 11) {
        if (item.isFood) {
          dog.targetFood = item;
          dog.state = 'steal_food';
          this.sayDog(dog, 'Ooh, dropped treat!', 2.2);
          break;
        }
      }
    }
  }

  public checkMunnaBallReturn(playerPos: THREE.Vector3, carriedCategory: string | null): boolean {
    if (carriedCategory !== 'ball') return false;
    const munna = this.humans.find((h) => h.role === 'child');
    if (!munna) return false;
    const d = distXZ(munna.position.x, munna.position.z, playerPos.x, playerPos.z);
    if (d < 4.0) {
      this.sayHuman(munna, 'MY RED BALL! Chintu is the best!!', 'friendly', 3.4);
      this.audio.playHumanShout('friendly', munna.voicePitch);
      this.callbacks.onBallReturnedToMunna();
      return true;
    }
    return false;
  }

  public triggerCowRoadblock(): boolean {
    if (!this.cow || this.cow.state !== 'graze') return false;
    this.cow.state = 'roadblock';
    this.cow.stateTimer = 14;
    this.cow.speechText = pickRandom(STREET_SCENE_LINES.cowRoadblock);
    this.cow.speechTimer = 4.2;
    this.audio.playCowMoo();
    if (this.cow.walkAction && this.cow.idleAction) {
      this.cow.idleAction.stop();
      this.cow.walkAction.play();
    }
    return true;
  }

  public getActiveCowRoadPos(): THREE.Vector3 | null {
    if (!this.cow || this.cow.state === 'graze') return null;
    return this.cow.pos;
  }

  public triggerCatRoast(playerPos: THREE.Vector3): boolean {
    let best: CatNpc | null = null;
    let bestD = Infinity;
    for (const c of this.cats) {
      const d = distXZ(c.position.x, c.position.z, playerPos.x, playerPos.z);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    if (!best) return false;
    best.speechText = pickRandom(STREET_SCENE_LINES.catRoast);
    best.speechTimer = 3.6;
    this.audio.playCatMeow(false);
    return true;
  }

  public triggerBabuComedyMonologue(): boolean {
    const babu = this.humans.find((h) => h.role === 'babu');
    if (!babu || babu.state === 'chase') return false;
    this.sayHuman(babu, pickRandom(STREET_SCENE_LINES.babuMonologue), 'funny', 3.8);
    this.audio.playHumanShout('angry', babu.voicePitch);
    return true;
  }

  public triggerFriendlyBiscuitShower(playerPos: THREE.Vector3): THREE.Vector3 | null {
    let best: HumanNpc | null = null;
    let bestD = 28;
    for (const h of this.humans) {
      if (h.state === 'chase' || h.temperament === 'enforcer' || h.temperament === 'grumpy') continue;
      const d = distXZ(h.position.x, h.position.z, playerPos.x, playerPos.z);
      if (d < bestD) {
        bestD = d;
        best = h;
      }
    }
    if (!best) return null;
    this.sayHuman(best, 'Parle-G Rain for good boy Chintu!!', 'friendly', 3.4);
    this.audio.playHumanShout('friendly', best.voicePitch);
    this.spawnHearts(best.position, 5);
    return best.position.clone();
  }

  public getActiveChaseCount(): number {
    let count = 0;
    for (const h of this.humans) {
      if (h.state === 'chase' || h.state === 'beat') count++;
    }
    return count;
  }

  private sayHuman(h: HumanNpc, text: string, tone: 'angry' | 'friendly' | 'funny', dur = 2.4): void {
    h.speechText = text;
    h.speechTone = tone;
    h.speechTimer = dur;
  }

  private sayDog(d: DogNpc, text: string, dur = 2.4): void {
    d.speechText = text;
    d.speechTimer = dur;
  }

  public update(dt: number, playerPos: THREE.Vector3, playerSpeed: number): void {
    const nowSec = performance.now() * 0.001;

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const hp = this.particles[i];
      hp.life -= dt;
      hp.mesh.position.addScaledVector(hp.vel, dt);
      hp.vel.y -= 5.5 * dt;
      hp.mesh.rotation.y += dt * hp.spin;
      hp.mesh.rotation.x += dt * hp.spin * 0.5;
      if (hp.life <= 0) {
        this.scene.remove(hp.mesh);
        this.particles.splice(i, 1);
      }
    }

    // 1. Update Humans (with panic flee, stop-when-blocked, chasing, swatting)
    for (const h of this.humans) {
      h.chaseCooldown = Math.max(0, h.chaseCooldown - dt);
      h.swatCooldown = Math.max(0, h.swatCooldown - dt);
      h.biscuitCd = Math.max(0, h.biscuitCd - dt);
      h.blockReactCd = Math.max(0, h.blockReactCd - dt);
      if (h.annoyDecay > 0) {
        h.annoyDecay -= dt;
        if (h.annoyDecay <= 0) h.barkAnnoyance = 0;
      }
      if (h.speechTimer > 0) {
        h.speechTimer -= dt;
        if (h.speechTimer <= 0) h.speechText = null;
      }

      const dToPlayer = distXZ(h.position.x, h.position.z, playerPos.x, playerPos.z);

      if (dToPlayer < 0.95 && playerSpeed > 7.5 && h.knockVel.length() < 1.5) {
        const dx = h.position.x - playerPos.x;
        const dz = h.position.z - playerPos.z;
        const len = Math.max(0.1, Math.hypot(dx, dz));
        h.knockVel.set((dx / len) * 6.0, (dz / len) * 6.0);
        if (h.state === 'patrol' || h.state === 'yield') {
          h.state = 'startled';
          h.stateTimer = 1.2;
          this.sayHuman(h, 'Whoa!! Watch out Chintu!', 'funny', 2.0);
          this.audio.playHumanShout('startled', h.voicePitch);
        }
      }

      if (h.knockVel.lengthSq() > 0.02) {
        h.position.x = clamp(h.position.x + h.knockVel.x * dt, -66, 66);
        h.position.z = clamp(h.position.z + h.knockVel.y * dt, -66, 66);
        h.knockVel.multiplyScalar(Math.exp(-dt * 6));
      }

      if ((h.state === 'patrol' || h.state === 'returning') && dToPlayer < 2.2) {
        const toPlayerX = playerPos.x - h.position.x;
        const toPlayerZ = playerPos.z - h.position.z;
        const fwdDot = Math.sin(h.yaw) * toPlayerX + Math.cos(h.yaw) * toPlayerZ;
        if (fwdDot > 0.1 || dToPlayer < 1.45) {
          h.state = 'yield';
          h.stateTimer = 1.6;
          if (h.blockReactCd <= 0) {
            h.blockReactCd = 6.5;
            if (h.temperament === 'feeder') {
              if (h.biscuitCd <= 0 && Math.random() < 0.45) {
                this.humanTossBiscuit(h);
              } else {
                h.state = 'petting';
                h.stateTimer = 1.8;
                this.sayHuman(h, 'Hey Chintu, blocking traffic again?', 'friendly', 2.0);
                this.audio.playHumanShout('friendly', h.voicePitch);
              }
            } else if (h.temperament === 'grumpy') {
              this.sayHuman(h, pickRandom(SHOPKEEPER_LINES.grumpyBlocked), 'angry', 2.0);
              this.audio.playHumanShout('angry', h.voicePitch);
            } else if (h.temperament === 'kid') {
              h.state = 'petting';
              h.stateTimer = 1.8;
              this.sayHuman(h, 'Aww Chintu wants to play!', 'friendly', 2.0);
            } else {
              this.sayHuman(h, 'Move aside, dog! Watching you!', 'angry', 1.8);
            }
          }
        }
      }

      let moveTarget: THREE.Vector3 | null = null;
      let moveSpeed = 2.2;

      if (h.state === 'flee') {
        h.stateTimer -= dt;
        const awayX = h.position.x - playerPos.x;
        const awayZ = h.position.z - playerPos.z;
        const dist = Math.max(0.1, Math.hypot(awayX, awayZ));
        moveSpeed = 5.4;
        h.position.x = clamp(h.position.x + (awayX / dist) * moveSpeed * dt, -64, 64);
        h.position.z = clamp(h.position.z + (awayZ / dist) * moveSpeed * dt, -64, 64);
        h.yaw = lerpAngle(h.yaw, Math.atan2(awayX, awayZ), Math.min(1, dt * 10));
        if (h.stateTimer <= 0 || dist > 20) {
          h.state = 'returning';
          h.droppedPanicLoot = false;
        }
      } else if (
        h.state === 'stunned' ||
        h.state === 'beat' ||
        h.state === 'toss' ||
        h.state === 'yield' ||
        h.state === 'startled' ||
        h.state === 'petting'
      ) {
        h.stateTimer -= dt;
        const lookYaw = Math.atan2(playerPos.x - h.position.x, playerPos.z - h.position.z);
        h.yaw = lerpAngle(h.yaw, lookYaw, Math.min(1, dt * 10));
        if (h.stateTimer <= 0) {
          if (h.state === 'yield' && dToPlayer < 1.8) {
            h.stateTimer = 0.6;
          } else {
            h.state = h.state === 'beat' ? 'chase' : 'patrol';
            if (h.state === 'chase') h.stateTimer = 7.0;
          }
        }
      } else if (h.state === 'chase') {
        h.stateTimer -= dt;
        moveTarget = playerPos;
        moveSpeed = h.role === 'catcher' ? 6.6 : h.role === 'watchman' ? 6.2 : 5.8;
        if (dToPlayer < 1.45 && h.swatCooldown <= 0) {
          h.swatCooldown = 2.0;
          h.state = 'beat';
          h.stateTimer = 0.6;
          this.sayHuman(h, pickRandom(SHOPKEEPER_LINES.humanBeatDog), 'angry', 1.8);
          this.audio.playHumanShout('angry', h.voicePitch);
          this.callbacks.onPlayerSwatted(20, h.position, h.name);
        }
        if (h.stateTimer <= 0 || dToPlayer > 26) {
          h.state = 'returning';
          h.chaseCooldown = 5;
          h.barkAnnoyance = 0;
          this.sayHuman(h, 'Ayyo, too fast! Next time Chintu!', 'funny', 2.4);
          this.callbacks.onChaseEscaped(h.id, h.role);
        }
      } else if (h.state === 'returning') {
        moveTarget = h.homePos;
        moveSpeed = 3.2;
        if (distXZ(h.position.x, h.position.z, h.homePos.x, h.homePos.z) < 1.2) {
          h.state = 'patrol';
        }
      } else {
        const wp = h.waypoints[h.wpIndex];
        if (wp) {
          moveTarget = wp;
          moveSpeed = h.role === 'babu' || h.role === 'raju' ? 1.1 : 2.1;
          if (distXZ(h.position.x, h.position.z, wp.x, wp.z) < 0.7) {
            h.wpIndex = (h.wpIndex + 1) % h.waypoints.length;
          }
        }
      }

      let isMoving = h.state === 'flee';
      if (moveTarget) {
        const dx = moveTarget.x - h.position.x;
        const dz = moveTarget.z - h.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.45 && (h.state !== 'returning' || dToPlayer > 1.5)) {
          isMoving = true;
          h.position.x += (dx / dist) * moveSpeed * dt;
          h.position.z += (dz / dist) * moveSpeed * dt;
          h.yaw = lerpAngle(h.yaw, Math.atan2(dx, dz), Math.min(1, dt * 8));
        }
      }

      h.position.y = getWalkableSurfaceY(h.position.x, h.position.z);
      h.mesh.position.copy(h.position);
      h.mesh.rotation.y = h.yaw;
      h.mesh.rotation.z = h.knockVel.length() * 0.04;

      if (dToPlayer < 48) {
        this.animateHumanBones(h, dt, isMoving, h.state);
      }
    }

    // Separate overlapping humans smoothly
    for (let i = 0; i < this.humans.length; i++) {
      for (let j = i + 1; j < this.humans.length; j++) {
        const a = this.humans[i];
        const b = this.humans[j];
        const dx = b.position.x - a.position.x;
        const dz = b.position.z - a.position.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.95) {
          const nx = d > 0.01 ? dx / d : Math.cos(i * 1.7 + j);
          const nz = d > 0.01 ? dz / d : Math.sin(i * 1.7 + j);
          const push = (0.95 - d) * 0.5;
          a.position.x = clamp(a.position.x - nx * push, -66, 66);
          a.position.z = clamp(a.position.z - nz * push, -66, 66);
          b.position.x = clamp(b.position.x + nx * push, -66, 66);
          b.position.z = clamp(b.position.z + nz * push, -66, 66);
          a.position.y = getWalkableSurfaceY(a.position.x, a.position.z);
          b.position.y = getWalkableSurfaceY(b.position.x, b.position.z);
          a.mesh.position.copy(a.position);
          b.mesh.position.copy(b.position);
        }
      }
    }

    // 2. Update Dogs (Minimalistic Fight Phases + Allied Brawling + Stop-in-front!)
    for (let dogIdx = 0; dogIdx < this.dogs.length; dogIdx++) {
      const dog = this.dogs[dogIdx];
      dog.attackCd = Math.max(0, dog.attackCd - dt);
      dog.stopCd = Math.max(0, dog.stopCd - dt);
      dog.allyBiteCd = Math.max(0, dog.allyBiteCd - dt);
      if (dog.speechTimer > 0) {
        dog.speechTimer -= dt;
        if (dog.speechTimer <= 0) dog.speechText = null;
      }
      if (dog.heatRing && dog.inHeat) {
        dog.heatRing.visible = true;
        dog.heatRing.scale.setScalar(1 + Math.sin(nowSec * 5) * 0.14);
      }
      if (dog.fightRing) {
        dog.fightRing.visible = dog.state === 'rival_challenge' && dog.fightPhase === 'telegraph';
        if (dog.fightRing.visible) {
          dog.fightRing.scale.setScalar(1 + Math.sin(nowSec * 16) * 0.15);
        }
      }

      const dToPlayer = distXZ(dog.position.x, dog.position.z, playerPos.x, playerPos.z);

      if (dToPlayer < 1.05 && dToPlayer > 0.02) {
        const dx = dog.position.x - playerPos.x;
        const dz = dog.position.z - playerPos.z;
        const push = (1.05 - dToPlayer) * 4.5;
        dog.knockVel.add(new THREE.Vector2((dx / dToPlayer) * push, (dz / dToPlayer) * push));
      }

      if (dog.knockVel.lengthSq() > 0.02) {
        dog.position.x = clamp(dog.position.x + dog.knockVel.x * dt, -66, 66);
        dog.position.z = clamp(dog.position.z + dog.knockVel.y * dt, -66, 66);
        dog.knockVel.multiplyScalar(Math.exp(-dt * 6));
      }

      if (dog.state === 'roam' && !dog.isPuppy && dToPlayer < 2.3) {
        const toPlayerX = playerPos.x - dog.position.x;
        const toPlayerZ = playerPos.z - dog.position.z;
        const fwdDot = Math.sin(dog.yaw) * toPlayerX + Math.cos(dog.yaw) * toPlayerZ;
        if (fwdDot > 0.1 || dToPlayer < 1.55) {
          dog.state = 'yield_stop';
          dog.stateTimer = 2.0;
          if (dog.stopCd <= 0) {
            dog.stopCd = 6.0;
            if (dog.isMateable && !dog.mated) {
              this.sayDog(dog, this.getCourtshipStatusText(dog), 3.2);
            } else {
              this.sayDog(dog, pickRandom(SHOPKEEPER_LINES.dogStopped), 2.0);
            }
          }
        }
      }

      let movingSpeed = 0;

      if (dog.state === 'yield_stop') {
        dog.stateTimer -= dt;
        const lookYaw = Math.atan2(playerPos.x - dog.position.x, playerPos.z - dog.position.z);
        dog.yaw = lerpAngle(dog.yaw, lookYaw, Math.min(1, dt * 8));
        if (dog.stateTimer <= 0) {
          if (dToPlayer < 2.0) dog.stateTimer = 0.6;
          else {
            dog.state = 'roam';
            dog.stateTimer = 4;
          }
        }
      } else if (dog.state === 'romance_dance') {
        dog.stateTimer -= dt;
        dog.yaw += dt * 5.0;
        if (dog.stateTimer <= 0) dog.state = 'friend_follow';
      } else if (dog.state === 'rival_challenge') {
        dog.stateTimer -= dt;
        dog.fightTimer -= dt;
        const dx = playerPos.x - dog.position.x;
        const dz = playerPos.z - dog.position.z;
        const dist = Math.hypot(dx, dz);
        const faceYaw = Math.atan2(dx, dz);

        if (dog.fightPhase === 'circle') {
          // Circle/stalk around Chintu at unique angles & spacing so rivals don't stack!
          const orbitRadius = 2.3 + (dogIdx % 3) * 0.45;
          const dirSign = dogIdx % 2 === 0 ? 1 : -1;
          if (dist > orbitRadius) {
            movingSpeed = 5.8;
            dog.position.x += (dx / dist) * movingSpeed * dt;
            dog.position.z += (dz / dist) * movingSpeed * dt;
            dog.yaw = lerpAngle(dog.yaw, faceYaw, Math.min(1, dt * 8));
          } else {
            movingSpeed = 2.6;
            const tangX = (-dz / Math.max(0.1, dist)) * dirSign;
            const tangZ = (dx / Math.max(0.1, dist)) * dirSign;
            dog.position.x += tangX * movingSpeed * dt;
            dog.position.z += tangZ * movingSpeed * dt;
            dog.yaw = lerpAngle(dog.yaw, faceYaw, Math.min(1, dt * 10));
          }
          if (dog.fightTimer <= 0 && dist < 3.6) {
            dog.fightPhase = 'telegraph';
            dog.fightTimer = 0.55;
            this.audio.playGrowl(false);
          }
        } else if (dog.fightPhase === 'telegraph') {
          dog.yaw = lerpAngle(dog.yaw, faceYaw, Math.min(1, dt * 12));
          if (dog.fightTimer <= 0) {
            dog.fightPhase = 'lunge';
            dog.fightTimer = 0.35;
            dog.knockVel.set(Math.sin(dog.yaw) * 10, Math.cos(dog.yaw) * 10);
            this.audio.playBark(dog.pitch, 0.72);
          }
        } else if (dog.fightPhase === 'lunge') {
          movingSpeed = 8.0;
          if (dist < 1.45 && dog.attackCd <= 0) {
            dog.attackCd = 1.6;
            this.spawnHitSparks(playerPos, 0xff3d00, 5);
            this.callbacks.onPlayerSwatted(12, dog.position, dog.name);
          }
          if (dog.fightTimer <= 0) {
            dog.fightPhase = 'circle';
            dog.fightTimer = 1.1;
          }
        }

        if (dog.stateTimer <= 0 || dist > 26) {
          dog.state = 'roam';
        }
      } else if (dog.state === 'retreat') {
        dog.stateTimer -= dt;
        const dx = dog.homePos.x - dog.position.x;
        const dz = dog.homePos.z - dog.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 1.0) {
          movingSpeed = 6.8;
          dog.position.x += (dx / dist) * movingSpeed * dt;
          dog.position.z += (dz / dist) * movingSpeed * dt;
          dog.yaw = lerpAngle(dog.yaw, Math.atan2(dx, dz), Math.min(1, dt * 8));
        }
        if (dog.stateTimer <= 0) dog.state = 'roam';
      } else if (dog.state === 'steal_food' && dog.targetFood) {
        const tf = dog.targetFood;
        if (tf.collected || tf.carriedBy !== 'none') {
          dog.targetFood = null;
          dog.state = dog.befriended && dog.following ? 'friend_follow' : 'roam';
        } else {
          const dx = tf.position.x - dog.position.x;
          const dz = tf.position.z - dog.position.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.85) {
            tf.collected = true;
            tf.mesh.visible = false;
            tf.respawnTimer = 28;
            this.audio.playEat();
            if (dog.isMateable && !dog.mated) {
              if (!dog.courtship.giftDone) {
                dog.courtship.giftDone = true;
                this.syncDogAffection(dog);
                this.callbacks.onCourtshipStep(dog.name, `Loved the ${tf.label}!`);
              }
              this.spawnHearts(dog.position, 6);
              this.sayDog(dog, this.getCourtshipStatusText(dog), 3.2);
              dog.state = 'roam';
            } else {
              this.sayDog(dog, 'NOM NOM! Mine now!', 2.4);
              this.callbacks.onDogStoleFood(dog.name, tf.label);
              dog.state = dog.befriended && dog.following ? 'friend_follow' : 'roam';
            }
            dog.targetFood = null;
          } else {
            movingSpeed = 5.4;
            dog.position.x += (dx / dist) * movingSpeed * dt;
            dog.position.z += (dz / dist) * movingSpeed * dt;
            dog.yaw = lerpAngle(dog.yaw, Math.atan2(dx, dz), Math.min(1, dt * 8));
          }
        }
      } else if (dog.state === 'friend_follow') {
        if (!dog.following) {
          dog.state = 'roam';
          continue;
        }
        // Pack Allies fan out uniquely around Chintu (stepping slightly wider near a courtship mate!)
        const activeRival = !dog.isPuppy ? this.dogs.find((r) => r.state === 'rival_challenge') : undefined;
        const nearMate = this.dogs.some(
          (m) => m.isMateable && !m.mated && distXZ(m.position.x, m.position.z, playerPos.x, playerPos.z) < 6.0
        );
        const target = activeRival ? activeRival.position : playerPos;
        const slotAngle = dogIdx * 1.35 + (dog.isPuppy ? 0.65 : 0);
        const slotDist = activeRival ? 1.5 : nearMate ? 4.8 : dog.isPuppy ? 1.75 : 3.25;
        const goalX = target.x + Math.sin(slotAngle) * slotDist;
        const goalZ = target.z + Math.cos(slotAngle) * slotDist;
        const dx = goalX - dog.position.x;
        const dz = goalZ - dog.position.z;
        const dist = Math.hypot(dx, dz);
        const distToTarget = distXZ(dog.position.x, dog.position.z, target.x, target.z);
        if (dist > 0.35) {
          movingSpeed = activeRival || dist > 8 ? 7.8 : 4.8;
          dog.position.x += (dx / dist) * movingSpeed * dt;
          dog.position.z += (dz / dist) * movingSpeed * dt;
          dog.yaw = lerpAngle(dog.yaw, Math.atan2(dx, dz), Math.min(1, dt * 8));
        } else {
          dog.yaw = lerpAngle(
            dog.yaw,
            Math.atan2(target.x - dog.position.x, target.z - dog.position.z),
            Math.min(1, dt * 8)
          );
          if (activeRival && distToTarget < 2.25 && dog.allyBiteCd <= 0) {
            dog.allyBiteCd = 2.1;
            this.audio.playBark(dog.pitch, 0.55);
            this.sayDog(dog, 'Got your back, Boss!', 1.5);
            this.damageRivalDog(activeRival, dog.position, 1);
          }
        }
      } else if (dog.state === 'roam') {
        dog.stateTimer -= dt;
        movingSpeed = 1.9;
        dog.position.x += Math.sin(dog.yaw) * movingSpeed * dt;
        dog.position.z += Math.cos(dog.yaw) * movingSpeed * dt;
        if (distXZ(dog.position.x, dog.position.z, dog.homePos.x, dog.homePos.z) > 9) {
          dog.yaw = Math.atan2(dog.homePos.x - dog.position.x, dog.homePos.z - dog.position.z);
        }
        if (dog.stateTimer <= 0) {
          dog.stateTimer = 4 + Math.random() * 5;
          dog.yaw += (Math.random() - 0.5) * 2.4;
          if (!dog.isMateable && Math.random() < 0.2) dog.state = 'sleep';
        }
      } else if (dog.state === 'sleep') {
        dog.stateTimer -= dt;
        if (dog.stateTimer <= 0) {
          dog.state = 'roam';
          dog.stateTimer = 6;
        }
      }

      dog.mesh.position.copy(dog.position);
      dog.mesh.rotation.y = dog.yaw;
      dog.mesh.rotation.z = dog.knockVel.length() * 0.05;

      if (dToPlayer < 46) {
        const targetClip =
          dog.state === 'sleep'
            ? 'Death'
            : dog.state === 'romance_dance' || dog.state === 'yield_stop'
            ? 'Idle_2'
            : dog.state === 'rival_challenge' && dog.fightPhase === 'lunge'
            ? 'Attack'
            : dog.state === 'rival_challenge' && dog.fightPhase === 'telegraph'
            ? 'Idle_2_HeadLow'
            : movingSpeed > 4.5
            ? 'Gallop'
            : movingSpeed > 0.3
            ? 'Walk'
            : 'Idle';
        this.playDogClip(dog, targetClip, dog.isPuppy ? 1.55 : movingSpeed > 4.5 ? 1.2 : 1.0);
        dog.mixer?.update(dt);
      }
    }

    // Hard + smooth dog separation passes so two dogs never merge/clip into each other or humans/Chintu
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < this.dogs.length; i++) {
        for (let j = i + 1; j < this.dogs.length; j++) {
          const a = this.dogs[i];
          const b = this.dogs[j];
          const minSep = a.isPuppy || b.isPuppy ? 0.9 : 1.38;
          const dx = b.position.x - a.position.x;
          const dz = b.position.z - a.position.z;
          const d = Math.hypot(dx, dz);
          if (d < minSep) {
            const nx = d > 0.01 ? dx / d : Math.cos(i * 1.9 + j);
            const nz = d > 0.01 ? dz / d : Math.sin(i * 1.9 + j);
            const push = (minSep - d) * 0.55;
            a.position.x = clamp(a.position.x - nx * push, -66, 66);
            a.position.z = clamp(a.position.z - nz * push, -66, 66);
            b.position.x = clamp(b.position.x + nx * push, -66, 66);
            b.position.z = clamp(b.position.z + nz * push, -66, 66);
            if (pass === 0) {
              if (a.state === 'roam' && Math.random() < 0.08) a.yaw += 0.9;
              if (b.state === 'roam' && Math.random() < 0.08) b.yaw -= 0.9;
            }
          }
        }
      }

      for (const dog of this.dogs) {
        const minPlayerSep = dog.isPuppy ? 0.72 : 1.05;
        const pdx = dog.position.x - playerPos.x;
        const pdz = dog.position.z - playerPos.z;
        const pd = Math.hypot(pdx, pdz);
        if (pd < minPlayerSep) {
          const nx = pd > 0.01 ? pdx / pd : 1;
          const nz = pd > 0.01 ? pdz / pd : 0;
          const push = minPlayerSep - pd;
          dog.position.x = clamp(dog.position.x + nx * push, -66, 66);
          dog.position.z = clamp(dog.position.z + nz * push, -66, 66);
        }
        for (const h of this.humans) {
          const hdx = dog.position.x - h.position.x;
          const hdz = dog.position.z - h.position.z;
          const hd = Math.hypot(hdx, hdz);
          if (hd < 0.92) {
            const nx = hd > 0.01 ? hdx / hd : 0;
            const nz = hd > 0.01 ? hdz / hd : 1;
            const push = 0.92 - hd;
            dog.position.x = clamp(dog.position.x + nx * push, -66, 66);
            dog.position.z = clamp(dog.position.z + nz * push, -66, 66);
          }
        }
      }
    }

    for (const dog of this.dogs) {
      dog.position.y = getWalkableSurfaceY(dog.position.x, dog.position.z);
      dog.mesh.position.copy(dog.position);
    }

    // 3. Cats
    for (const cat of this.cats) {
      if (cat.speechTimer > 0) {
        cat.speechTimer -= dt;
        if (cat.speechTimer <= 0) cat.speechText = null;
      }

      const dToPlayer = distXZ(cat.position.x, cat.position.z, playerPos.x, playerPos.z);
      cat.tail.rotation.z = Math.sin(nowSec * 5) * 0.35;

      if (cat.state === 'wander' && dToPlayer < 3.6) {
        cat.state = 'flee';
        cat.stateTimer = 4.5;
        this.audio.playCatMeow(true);
        cat.speechText = 'Meow?! Catch me if you can!';
        cat.speechTimer = 2.2;
        if (!cat.chasedCounted) {
          cat.chasedCounted = true;
          this.unlockCourageForFemaleDogs(`chasing ${cat.name}`);
          this.callbacks.onCatChased(cat.id);
        }
      }

      let catMoveFreq = 0;
      if (cat.state === 'flee') {
        cat.stateTimer -= dt;
        const dx = cat.perchPos.x - cat.position.x;
        const dz = cat.perchPos.z - cat.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.25) {
          cat.position.x += (dx / dist) * 6.8 * dt;
          cat.position.z += (dz / dist) * 6.8 * dt;
          // Stay grounded on the surface until the final 1.65m leap onto the wall or bench!
          const catGroundY = getWalkableSurfaceY(cat.position.x, cat.position.z);
          if (dist <= 1.65) {
            const t = 1 - Math.max(0, Math.min(1, dist / 1.65));
            cat.position.y = catGroundY * (1 - t) + cat.perchPos.y * t + Math.sin(t * Math.PI) * 0.45;
          } else {
            cat.position.y = catGroundY + Math.abs(Math.sin(nowSec * 14)) * 0.04;
            catMoveFreq = 16;
          }
          cat.yaw = lerpAngle(cat.yaw, Math.atan2(dx, dz), Math.min(1, dt * 10));
        } else {
          cat.position.copy(cat.perchPos);
          cat.state = 'perched';
          cat.stateTimer = 9;
          cat.speechText = 'Haha, dogs cannot climb!';
          cat.speechTimer = 2.3;
        }
      } else if (cat.state === 'perched') {
        cat.position.copy(cat.perchPos);
        cat.stateTimer -= dt;
        cat.yaw = lerpAngle(
          cat.yaw,
          Math.atan2(playerPos.x - cat.position.x, playerPos.z - cat.position.z),
          Math.min(1, dt * 4)
        );
        if (cat.stateTimer <= 0 && dToPlayer > 8) {
          cat.state = 'wander';
          cat.chasedCounted = false;
        }
      } else {
        const distPerch = distXZ(cat.position.x, cat.position.z, cat.perchPos.x, cat.perchPos.z);
        const targetX = cat.homePos.x + Math.sin(nowSec * 0.6 + cat.homePos.z) * 1.8;
        const targetZ = cat.homePos.z + Math.cos(nowSec * 0.45 + cat.homePos.x) * 0.9;
        const dx = targetX - cat.position.x;
        const dz = targetZ - cat.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.12) {
          const spd = dist > 2.4 ? 3.4 : 1.55;
          cat.position.x += (dx / dist) * spd * dt;
          cat.position.z += (dz / dist) * spd * dt;
          cat.yaw = lerpAngle(cat.yaw, Math.atan2(dx, dz), Math.min(1, dt * 6));
          catMoveFreq = dist > 2.4 ? 11 : 6;
        }
        // Hop smoothly off perch onto ground, never float in mid-air
        const catGroundY = getWalkableSurfaceY(cat.position.x, cat.position.z);
        if (distPerch < 1.5 && cat.position.y > catGroundY + 0.02) {
          const t = Math.min(1, distPerch / 1.5);
          cat.position.y = cat.perchPos.y * (1 - t) + catGroundY * t + Math.sin(t * Math.PI) * 0.25;
        } else {
          cat.position.y = catGroundY;
        }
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

    // 4. Cow (grazing or blocking MG Bazaar Road during funny scene!)
    if (this.cow) {
      this.cow.mooCd = Math.max(0, this.cow.mooCd - dt);
      if (this.cow.speechTimer > 0) {
        this.cow.speechTimer -= dt;
        if (this.cow.speechTimer <= 0) this.cow.speechText = null;
      }

      if (this.cow.state === 'roadblock') {
        this.cow.stateTimer -= dt;
        const dx = this.cow.roadPos.x - this.cow.pos.x;
        const dz = this.cow.roadPos.z - this.cow.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.35) {
          this.cow.pos.x += (dx / dist) * 2.1 * dt;
          this.cow.pos.z += (dz / dist) * 2.1 * dt;
          this.cow.yaw = lerpAngle(this.cow.yaw, Math.atan2(dx, dz), Math.min(1, dt * 4));
        } else if (this.cow.walkAction && this.cow.idleAction && this.cow.walkAction.isRunning()) {
          this.cow.walkAction.stop();
          this.cow.idleAction.play();
        }
        if (this.cow.stateTimer <= 0) {
          this.cow.state = 'return';
          this.cow.speechText = 'Okay, okay, moving for the auto...';
          this.cow.speechTimer = 2.6;
          if (this.cow.walkAction && this.cow.idleAction) {
            this.cow.idleAction.stop();
            this.cow.walkAction.play();
          }
        }
      } else if (this.cow.state === 'return') {
        const dx = this.cow.homePos.x - this.cow.pos.x;
        const dz = this.cow.homePos.z - this.cow.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.3) {
          this.cow.pos.x += (dx / dist) * 2.1 * dt;
          this.cow.pos.z += (dz / dist) * 2.1 * dt;
          this.cow.yaw = lerpAngle(this.cow.yaw, Math.atan2(dx, dz), Math.min(1, dt * 4));
        } else {
          this.cow.state = 'graze';
          if (this.cow.walkAction && this.cow.idleAction) {
            this.cow.walkAction.stop();
            this.cow.idleAction.play();
          }
        }
      }

      this.cow.pos.y = getWalkableSurfaceY(this.cow.pos.x, this.cow.pos.z);
      this.cow.mesh.position.copy(this.cow.pos);
      this.cow.mesh.rotation.y = this.cow.yaw;
      const d = distXZ(this.cow.pos.x, this.cow.pos.z, playerPos.x, playerPos.z);
      if (d < 45) this.cow.mixer?.update(dt);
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
    const rate = state === 'chase' || state === 'flee' ? 14 : 6.5;
    h.animTime += dt * rate;
    const s = moving ? Math.sin(h.animTime) : 0;

    this.applyBoneOffset(h.bones.legL, 0, 0, s * (state === 'chase' || state === 'flee' ? 0.55 : 0.35));
    this.applyBoneOffset(h.bones.legR, 0, 0, -s * (state === 'chase' || state === 'flee' ? 0.55 : 0.35));

    const downX = -1.25;
    if (state === 'beat') {
      const slam = Math.sin((0.6 - h.stateTimer) * 14) * 1.1;
      this.applyBoneOffset(h.bones.armL, downX + 0.3, -0.35, 0);
      this.applyBoneOffset(h.bones.armR, -0.3 + slam, 0.4, 0);
      this.applyBoneOffset(h.bones.torso, 0.25, 0, 0);
    } else if (state === 'flee') {
      this.applyBoneOffset(h.bones.armL, 0.35 + s * 0.4, 0.4, 0);
      this.applyBoneOffset(h.bones.armR, 0.35 - s * 0.4, -0.4, 0);
      this.applyBoneOffset(h.bones.torso, 0.22, 0, 0);
    } else if (state === 'toss') {
      this.applyBoneOffset(h.bones.armL, downX, 0, 0);
      this.applyBoneOffset(h.bones.armR, -0.25, -0.85, 0);
      this.applyBoneOffset(h.bones.torso, -0.1, 0, 0);
    } else if (state === 'chase') {
      this.applyBoneOffset(h.bones.armL, downX + 0.35, s * 0.75, 0);
      this.applyBoneOffset(h.bones.armR, downX + 0.75, -s * 0.65, 0);
      this.applyBoneOffset(h.bones.torso, 0.18, 0, 0);
    } else if (state === 'stunned') {
      this.applyBoneOffset(h.bones.armL, downX + 0.45, -0.3, 0);
      this.applyBoneOffset(h.bones.armR, downX + 0.45, 0.3, 0);
      this.applyBoneOffset(h.bones.torso, 0.35, 0, Math.sin(performance.now() * 0.025) * 0.15);
    } else if (state === 'startled') {
      this.applyBoneOffset(h.bones.armL, -0.25, 0.35, 0);
      this.applyBoneOffset(h.bones.armR, -0.25, -0.35, 0);
      this.applyBoneOffset(h.bones.torso, -0.1, 0, 0);
    } else if (state === 'petting') {
      this.applyBoneOffset(h.bones.torso, 0.25, 0, 0);
      this.applyBoneOffset(h.bones.armL, downX, 0, 0);
      this.applyBoneOffset(h.bones.armR, downX + 0.75, -0.35 + Math.sin(performance.now() * 0.012) * 0.2, 0);
    } else if (state === 'yield') {
      this.applyBoneOffset(h.bones.torso, 0, 0, 0);
      this.applyBoneOffset(h.bones.armL, downX + 0.15, 0.2, 0);
      this.applyBoneOffset(h.bones.armR, downX + 0.15, -0.2, 0);
    } else {
      this.applyBoneOffset(h.bones.torso, 0, 0, 0);
      this.applyBoneOffset(h.bones.armL, downX, -s * 0.38, 0);
      this.applyBoneOffset(h.bones.armR, downX, s * 0.38, 0);
    }
  }

  private playDogClip(dog: DogNpc, key: string, speed: number): void {
    const next = dog.actions.get(key) ?? dog.actions.get('Idle');
    if (!next) return;
    next.setEffectiveTimeScale(speed);
    if (dog.currentClip === key) return;
    const prev = dog.actions.get(dog.currentClip);
    if (key === 'Death') {
      next.setLoop(THREE.LoopOnce, 1);
      next.clampWhenFinished = true;
    } else {
      next.setLoop(THREE.LoopRepeat, Infinity);
    }
    next.reset().play();
    if (prev && prev !== next) prev.crossFadeTo(next, 0.2, false);
    dog.currentClip = key;
  }
}
