import type RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { AreaId, GraphicsQuality, TimeOfDay, WeatherMode } from '../../types/game';
import { distXZ } from '../../utils/math';
import { AssetManager } from '../assets/AssetManager';
import { AudioManager } from '../audio/AudioManager';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { TextureFactory } from './TextureFactory';

/** Exact walkable surface elevation at world (x, z) so feet, paws, props, and loot never sink into footpaths. */
export function getWalkableSurfaceY(x: number, z: number): number {
  if (
    Math.abs(x) >= 5.3 &&
    Math.abs(x) <= 70 &&
    ((z >= -8.9 && z <= -6.1) || (z >= 6.1 && z <= 8.9))
  ) {
    return 0.1;
  }
  if (
    (Math.abs(z) <= 6.0 && Math.abs(x) <= 72.5) ||
    (Math.abs(x) <= 5.25 && z >= -60.5 && z <= 64.5)
  ) {
    return 0.02;
  }
  if (x >= -55 && x <= -9 && z >= -51 && z <= -9) {
    return 0.015;
  }
  return 0;
}

export interface TrafficVehicle {
  mesh: THREE.Group;
  body: RAPIER.RigidBody | null;
  kind: 'auto' | 'scooter' | 'truck';
  axis: 'x' | 'z';
  lanePos: number;
  pos: number;
  dir: 1 | -1;
  speed: number;
  baseSpeed: number;
  halfH: number;
  honkCooldown: number;
  panicTimer: number;
  barkedChased: boolean;
  wheels: THREE.Object3D[];
}

/** Shared world landmark coordinates for missions, AI, and interactions */
export const FLOWER_GARDEN_POS = new THREE.Vector3(-25.5, 0, 22);
export const SLIPPER_STASH_SPOTS: THREE.Vector3[] = [
  new THREE.Vector3(-15.2, 0, 24.2),
  new THREE.Vector3(-29.5, 0, 19.2),
  new THREE.Vector3(-36.0, 0, 26.2),
];
export const AGILITY_HOOPS: THREE.Vector3[] = [
  new THREE.Vector3(-35, 0, -19.5),
  new THREE.Vector3(-38.5, 0, -23.5),
  new THREE.Vector3(-35, 0, -27.5),
];
export const RACE_CHECKPOINTS: THREE.Vector3[] = [
  new THREE.Vector3(-22, 0, -14),
  new THREE.Vector3(-42, 0, -15),
  new THREE.Vector3(-44, 0, -35),
  new THREE.Vector3(-25, 0, -36),
];
export const PODIUM_POS = new THREE.Vector3(-28, 0, -22);
export const LAKSHMI_GATE_POS = new THREE.Vector3(-13.8, 0, -10.2);
export const LAKSHMI_SNACK_TARGET = new THREE.Vector3(-18.5, 0, -13.5);
export const MUD_PATCH_POS = new THREE.Vector3(-33, 0, -27);
export const PARKED_AUTO_POS = new THREE.Vector3(4.8, 0, 7.6);
export const NAP_SPOTS: { id: string; label: string; pos: THREE.Vector3; area: AreaId }[] = [
  { id: 'nap_chai', label: 'Outside Chai Bandi Table', pos: new THREE.Vector3(-12.5, 0, -10.8), area: 'chai_bandi' },
  { id: 'nap_ramu', label: 'By Watchman Ramu Post', pos: new THREE.Vector3(-19.5, 0, 15.2), area: 'colony' },
  { id: 'nap_garden', label: 'Sunny Flower Garden Mat', pos: FLOWER_GARDEN_POS.clone(), area: 'colony' },
  { id: 'nap_auto', label: "Under Pavan's Parked Auto", pos: PARKED_AUTO_POS.clone(), area: 'main_road' },
  { id: 'nap_park', label: 'Gully Park Shady Lawn', pos: new THREE.Vector3(-28, 0, -19), area: 'park' },
];

export class ChintupuramWorld {
  private scene: THREE.Scene;
  private assets: AssetManager;
  private physics: PhysicsWorld;
  private audio: AudioManager;

  public vehicles: TrafficVehicle[] = [];
  public territoryPoles: THREE.Vector3[] = [];
  public raceCheckMeshes: THREE.Group[] = [];
  public podiumGroup: THREE.Group | null = null;
  public mudMesh: THREE.Mesh | null = null;
  private streetLights: THREE.PointLight[] = [];
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private groundMat!: THREE.MeshStandardMaterial;
  private roadMat!: THREE.MeshStandardMaterial;
  private skyMat!: THREE.ShaderMaterial;
  private rainPoints: THREE.Points | null = null;
  private rainVelocities: Float32Array | null = null;
  private smokePuffs: { mesh: THREE.Mesh; base: THREE.Vector3; phase: number }[] = [];

  public timeCycle = 0.27;
  public timeOfDay: TimeOfDay = 'afternoon';
  public weather: WeatherMode = 'sunny';
  private weatherTimer = 60;

  private _topCol = new THREE.Color('#368ad2');
  private _horCol = new THREE.Color('#b8e2fc');
  private _sunCol = new THREE.Color('#fff5e0');
  private _tgtTop = new THREE.Color('#368ad2');
  private _tgtHor = new THREE.Color('#b8e2fc');
  private _tgtSun = new THREE.Color('#fff5e0');
  private _monsoonTop = new THREE.Color('#4a5c6d');
  private _monsoonHor = new THREE.Color('#778899');

  constructor(
    scene: THREE.Scene,
    assets: AssetManager,
    physics: PhysicsWorld,
    audio: AudioManager,
    sunLight: THREE.DirectionalLight,
    hemiLight: THREE.HemisphereLight
  ) {
    this.scene = scene;
    this.assets = assets;
    this.physics = physics;
    this.audio = audio;
    this.sunLight = sunLight;
    this.hemiLight = hemiLight;
  }

  public getAreaAt(x: number, z: number): AreaId {
    if (Math.abs(z) <= 7.5 || (Math.abs(x) <= 6.5 && z > -28 && z < 40)) return 'main_road';
    if (x >= -17 && x <= -1 && z <= -7 && z >= -24) return 'chai_bandi';
    if (x >= 7 && x <= 26 && z <= -7 && z >= -25) return 'chicken_centre';
    if (x > 7 && z > 7) return 'market';
    if (x < -7 && z > 7) return 'colony';
    if (x < -8 && z < -8) return 'park';
    if (x > 6 && z < -7) return 'chicken_centre';
    return 'main_road';
  }

  public async build(quality: GraphicsQuality): Promise<void> {
    this.buildSkyDome();
    this.buildGroundAndRoads();
    this.buildPerimeterWalls();
    await this.buildShantiColony();
    await this.buildChaiBandi();
    await this.buildChickenCentre();
    await this.buildSabziMandi();
    this.buildGullyPark();
    this.buildOverheadPolesAndWires();
    await this.buildVehicles();
    this.buildRainSystem();
    await this.placeImportedPropsAndTrees(quality);
  }

  private buildSkyDome(): void {
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color('#3b8fd4') },
        horizonColor: { value: new THREE.Color('#b6e0fa') },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp(normalize(vWorldPos).y, 0.0, 1.0);
          gl_FragColor = vec4(mix(horizonColor, topColor, pow(h, 0.65)), 1.0);
        }
      `,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(145, 20, 12), this.skyMat);
    this.scene.add(sky);
  }

  private buildGroundAndRoads(): void {
    const groundTex = TextureFactory.createGroundTexture();
    this.groundMat = new THREE.MeshStandardMaterial({
      map: groundTex,
      roughness: 0.92,
      metalness: 0.02,
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(165, 165), this.groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Park lush grass patch with curb border
    const grassTex = TextureFactory.createGrassTexture();
    const parkGrass = new THREE.Mesh(
      new THREE.PlaneGeometry(46, 42),
      new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.9 })
    );
    parkGrass.rotation.x = -Math.PI / 2;
    parkGrass.position.set(-32, 0.015, -30);
    parkGrass.receiveShadow = true;
    this.scene.add(parkGrass);

    // Raised interlocking tile sidewalks flanking MG Bazaar Road (split at N-S intersection + solid Rapier tops!)
    const sideTex = TextureFactory.createSidewalkTexture();
    const sideMat = new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.85 });
    const curbSpan = 64.7; // covers x in [-70, -5.3] and [5.3, 70]
    for (const sz of [-7.5, 7.5]) {
      for (const cx of [-37.65, 37.65]) {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(curbSpan, 0.1, 2.8), sideMat);
        curb.position.set(cx, 0.05, sz);
        curb.receiveShadow = true;
        this.scene.add(curb);
        this.physics.addStaticBox(cx, 0.05, sz, curbSpan / 2, 0.05, 1.4, false);
      }
    }

    // Asphalt Main MG Bazaar Road + Cross Road
    const roadTex = TextureFactory.createAsphaltTexture();
    this.roadMat = new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.86 });
    const ewRoad = new THREE.Mesh(new THREE.PlaneGeometry(145, 12), this.roadMat);
    ewRoad.rotation.x = -Math.PI / 2;
    ewRoad.position.set(0, 0.02, 0);
    ewRoad.receiveShadow = true;
    this.scene.add(ewRoad);

    const nsRoad = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 125), this.roadMat);
    nsRoad.rotation.x = -Math.PI / 2;
    nsRoad.position.set(0, 0.018, 2);
    nsRoad.receiveShadow = true;
    this.scene.add(nsRoad);

    // Road dashed center line (instanced)
    const dashGeo = new THREE.PlaneGeometry(2.4, 0.25);
    const dashMat = new THREE.MeshBasicMaterial({ color: 0xf7d046 });
    const dashes = new THREE.InstancedMesh(dashGeo, dashMat, 26);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 26; i++) {
      dummy.position.set(-65 + i * 5.2, 0.03, 0);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.updateMatrix();
      dashes.setMatrixAt(i, dummy.matrix);
    }
    this.scene.add(dashes);

    // Speed bump + Zebra crossing
    const bump = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.22, 11.5, 8),
      new THREE.MeshStandardMaterial({ color: 0xfbc02d, roughness: 0.7 })
    );
    bump.rotation.x = Math.PI / 2;
    bump.position.set(9.5, 0.04, 0);
    this.scene.add(bump);

    const zebraGeo = new THREE.PlaneGeometry(0.68, 4.0);
    const zebraMat = new THREE.MeshBasicMaterial({ color: 0xf5f5f5 });
    for (let i = -3; i <= 3; i++) {
      const z1 = new THREE.Mesh(zebraGeo, zebraMat);
      z1.rotation.x = -Math.PI / 2;
      z1.position.set(i * 1.4, 0.03, -7.2);
      this.scene.add(z1);
    }
  }

  private buildPerimeterWalls(): void {
    const wallMat = new THREE.MeshStandardMaterial({
      map: TextureFactory.createPlasterTexture('#e6ccb2'),
      roughness: 0.9,
    });
    const capMat = new THREE.MeshStandardMaterial({ color: 0xb85d43, roughness: 0.8 });
    const specs: [number, number, number, number][] = [
      [0, -70, 142, 1.2],
      [0, 70, 142, 1.2],
      [-70, 0, 1.2, 142],
      [70, 0, 1.2, 142],
    ];
    for (const [x, z, w, d] of specs) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 2.5, d), wallMat);
      wall.position.set(x, 1.25, z);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.25, d + 0.2), capMat);
      cap.position.set(x, 2.55, z);
      this.scene.add(wall, cap);
      this.physics.addStaticBox(x, 1.25, z, w / 2, 1.25, d / 2, false);
    }
  }

  private async placeBuildingModel(
    url: string,
    x: number,
    z: number,
    height: number,
    rotY: number,
    wallTint?: string
  ): Promise<void> {
    const asset = await this.assets.instantiate(url, height, { castShadow: true, receiveShadow: true });
    asset.scene.position.set(x, 0, z);
    asset.scene.rotation.y = rotY;

    // Brighten dark Quaternius linear-space materials into cheerful Indian sunlit plaster/brick hues
    if (wallTint) {
      const tint = new THREE.Color(wallTint);
      asset.scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          if (!Array.isArray(m.material) && (m.material as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
            const std = m.material.clone() as THREE.MeshStandardMaterial;
            const n = std.name || '';
            if (n === 'Main' || n === 'Grey') {
              std.color.copy(tint);
            } else if (n === 'Bricks' || n === 'DarkGrey') {
              std.color.copy(tint).lerp(new THREE.Color('#8d4e34'), 0.45);
            } else if (n === 'Dark') {
              std.color.lerp(new THREE.Color('#5d4037'), 0.4);
            }
            m.material = std;
          }
        }
      });
    }

    this.scene.add(asset.scene);

    // Measure exact world-space bounding box after rotation & scale so collider matches mesh cleanly!
    asset.scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(asset.scene);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    this.physics.addStaticBox(
      center.x,
      center.y,
      center.z,
      size.x * 0.48,
      size.y * 0.5,
      size.z * 0.48,
      true
    );
  }

  private async buildShantiColony(): Promise<void> {
    await Promise.all([
      this.placeBuildingModel('/assets/models/buildings/Colony_House1.glb', -19, 21, 5.8, Math.PI, '#f6d58e'),
      this.placeBuildingModel('/assets/models/buildings/Colony_House2.glb', -31, 21, 6.2, Math.PI, '#b8e0d2'),
      this.placeBuildingModel('/assets/models/buildings/Building_Balcony.glb', -20, 35, 6.5, 0, '#f7b2a8'),
      this.placeBuildingModel('/assets/models/buildings/Apartment_3Story.glb', -35, 36, 8.8, 0, '#fff1c1'),
      this.placeBuildingModel('/assets/models/buildings/House_Side.glb', -48, 22, 6.2, Math.PI * 0.5, '#f2cc8f'),
    ]);

    // Compound walls with open gates
    const wallMat = new THREE.MeshStandardMaterial({
      map: TextureFactory.createPlasterTexture('#ead5b7'),
      roughness: 0.88,
    });
    const gateSegments: [number, number, number, number][] = [
      [-14.5, 14.5, 4.0, 0.45],
      [-22.5, 14.5, 5.0, 0.45],
      [-32.5, 14.5, 7.0, 0.45],
      [-14.0, 22, 0.45, 15],
      [-38.5, 22, 0.45, 15],
    ];
    for (const [x, z, w, d] of gateSegments) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 1.45, d), wallMat);
      m.position.set(x, 0.72, z);
      m.castShadow = true;
      m.receiveShadow = true;
      this.scene.add(m);
      this.physics.addStaticBox(x, 0.72, z, w / 2, 0.72, d / 2, false);
    }

    // Drying clothesline between houses
    const postMat = new THREE.MeshStandardMaterial({ color: 0x5d4037 });
    const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 6), postMat);
    p1.position.set(-25.5, 1.2, 27.5);
    const p2 = p1.clone();
    p2.position.set(-25.5, 1.2, 31.5);
    const rope = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 4, 5),
      new THREE.MeshBasicMaterial({ color: 0xeeeeee })
    );
    rope.rotation.x = Math.PI / 2;
    rope.position.set(-25.5, 2.2, 29.5);
    this.scene.add(p1, p2, rope);
    [0xff5252, 0xffca28, 0x29b6f6, 0x66bb6a].forEach((col, i) => {
      const cloth = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.65, 0.55),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.9 })
      );
      cloth.position.set(-25.5, 1.85, 28 + i * 0.95);
      this.scene.add(cloth);
    });

    // Parked CC0 Motorcycle in Shanti Colony with solid collision!
    const parkedBike = await this.assets.instantiate('/assets/models/vehicles/Motorcycle.glb', 1.25);
    parkedBike.scene.position.set(-16.2, 0, 16.8);
    parkedBike.scene.rotation.y = 0.4;
    this.scene.add(parkedBike.scene);
    this.physics.addStaticBox(-16.2, 0.55, 16.8, 0.55, 0.55, 1.0, false);
    this.territoryPoles.push(new THREE.Vector3(-16.2, 0, 16.8));

    // Sunny Colony Flower Garden & Chappal Stash Bushes (Chapters 2 & 6!)
    const gardenPatch = new THREE.Mesh(
      new THREE.CircleGeometry(2.6, 18),
      new THREE.MeshStandardMaterial({ color: 0x558b2f, roughness: 0.9 })
    );
    gardenPatch.rotation.x = -Math.PI / 2;
    gardenPatch.position.set(FLOWER_GARDEN_POS.x, 0.02, FLOWER_GARDEN_POS.z);
    gardenPatch.receiveShadow = true;
    const napMat = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 1.1),
      new THREE.MeshStandardMaterial({ color: 0xffe082, roughness: 0.85 })
    );
    napMat.rotation.x = -Math.PI / 2;
    napMat.position.set(FLOWER_GARDEN_POS.x, 0.03, FLOWER_GARDEN_POS.z);
    this.scene.add(gardenPatch, napMat);
    for (let f = 0; f < 8; f++) {
      const ang = (f / 8) * Math.PI * 2;
      const flower = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 6, 6),
        new THREE.MeshStandardMaterial({ color: f % 2 === 0 ? 0xff9800 : 0xe91e63, roughness: 0.7 })
      );
      flower.position.set(
        FLOWER_GARDEN_POS.x + Math.cos(ang) * 2.1,
        0.22,
        FLOWER_GARDEN_POS.z + Math.sin(ang) * 2.1
      );
      this.scene.add(flower);
    }

    for (const sp of SLIPPER_STASH_SPOTS) {
      const stashMark = new THREE.Mesh(
        new THREE.TorusGeometry(0.55, 0.06, 6, 16),
        new THREE.MeshBasicMaterial({ color: 0x4fc3f7, transparent: true, opacity: 0.68 })
      );
      stashMark.rotation.x = -Math.PI / 2;
      stashMark.position.set(sp.x, 0.04, sp.z);
      this.scene.add(stashMark);
    }

    this.addSignBoard(-14.5, 2.6, 13.8, 'SHANTI COLONY', 'Beware: Ramu On Patrol', '#2e7d32', '#fff8e1');
  }

  private async buildChaiBandi(): Promise<void> {
    const cx = -9;
    const cz = -14.5;

    // Backing shop building behind Raju Bhai Chai Bandi (pushed well back so rear alley stays open!)
    await this.placeBuildingModel('/assets/models/buildings/Shop_1Story.glb', cx, cz - 5.6, 4.6, 0, '#ffe0a3');

    const base = new THREE.Mesh(
      new THREE.BoxGeometry(5.8, 1.0, 2.6),
      new THREE.MeshStandardMaterial({ color: 0x795548, roughness: 0.85 })
    );
    base.position.set(cx, 0.5, cz);
    base.castShadow = true;
    base.receiveShadow = true;
    this.scene.add(base);
    this.physics.addStaticBox(cx, 0.5, cz, 2.9, 0.5, 1.3, true);

    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(6.6, 0.18, 4.4),
      new THREE.MeshStandardMaterial({ color: 0xf2a900, roughness: 0.7 })
    );
    canopy.position.set(cx, 2.9, cz + 0.4);
    canopy.rotation.x = 0.12;
    canopy.castShadow = true;
    this.scene.add(canopy);

    const poleMat = new THREE.MeshStandardMaterial({ color: 0x4e342e });
    for (const [px, pz] of [
      [cx - 2.8, cz - 1.2],
      [cx + 2.8, cz - 1.2],
      [cx - 2.8, cz + 1.8],
      [cx + 2.8, cz + 1.8],
    ]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.9, 6), poleMat);
      pole.position.set(px, 1.45, pz);
      this.scene.add(pole);
    }

    const jar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 0.45, 10),
      new THREE.MeshStandardMaterial({ color: 0xffe082, transparent: true, opacity: 0.85 })
    );
    jar.position.set(cx - 1.1, 1.25, cz + 0.8);
    const kettle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.28, 0.38, 10),
      new THREE.MeshStandardMaterial({ color: 0xcfd8dc, metalness: 0.7, roughness: 0.3 })
    );
    kettle.position.set(cx + 1.1, 1.2, cz + 0.4);
    this.scene.add(jar, kettle);
    this.addSmokePuffs(new THREE.Vector3(cx + 1.1, 1.45, cz + 0.4), 0xffffff, 3);

    this.addSignBoard(cx, 3.3, cz + 2.3, 'RAJU BHAI CHAI BANDI', 'Hot Chai • Free Pets For Good Dogs', '#bf360c', '#fff6e3');
  }

  private async buildChickenCentre(): Promise<void> {
    const cx = 16;
    const cz = -14.8;

    // Real 2-story storefront shop + neighbor buildings flanking Babu Broiler!
    await Promise.all([
      this.placeBuildingModel('/assets/models/buildings/Shop_2Story.glb', cx, cz - 2.6, 6.2, 0, '#ffc9b9'),
      this.placeBuildingModel('/assets/models/buildings/Building_Balcony.glb', cx + 10.5, cz - 2.8, 6.8, 0, '#ffe5b4'),
      this.placeBuildingModel('/assets/models/buildings/Shop_1Story.glb', cx + 20, cz - 2.8, 4.8, 0, '#cdeac0'),
    ]);

    // Front counter
    const counter = new THREE.Mesh(
      new THREE.BoxGeometry(5.8, 0.95, 1.4),
      new THREE.MeshStandardMaterial({ color: 0xd32f2f, roughness: 0.65 })
    );
    counter.position.set(cx, 0.48, cz + 1.8);
    counter.castShadow = true;
    counter.receiveShadow = true;
    this.scene.add(counter);
    this.physics.addStaticBox(cx, 0.48, cz + 1.8, 2.9, 0.48, 0.7, false);

    // Glowing sizzling tandoori charcoal grill + smoke!
    const grill = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.85, 0.9),
      new THREE.MeshStandardMaterial({ color: 0x263238, roughness: 0.5 })
    );
    grill.position.set(cx + 2.1, 0.45, cz + 0.5);
    const embers = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 0.65),
      new THREE.MeshBasicMaterial({ color: 0xff5722 })
    );
    embers.rotation.x = -Math.PI / 2;
    embers.position.set(cx + 2.1, 0.89, cz + 0.5);
    this.scene.add(grill, embers);
    this.addSmokePuffs(new THREE.Vector3(cx + 2.1, 1.1, cz + 0.5), 0xe0e0e0, 4);

    // Back-alley crates & stealth cover crates for Chapter 1!
    const crateMat = new THREE.MeshStandardMaterial({ color: 0x8d6e63, roughness: 0.85 });
    const backTable = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.68, 1.2), crateMat);
    backTable.position.set(cx + 4.6, 0.34, cz - 2.0);
    backTable.castShadow = true;
    const sneakCrate = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.85, 1.1), crateMat);
    sneakCrate.position.set(cx + 3.2, 0.42, cz + 2.2);
    sneakCrate.castShadow = true;
    this.scene.add(backTable, sneakCrate);
    this.physics.addStaticBox(cx + 4.6, 0.34, cz - 2.0, 0.9, 0.34, 0.6, false);
    this.physics.addStaticBox(cx + 3.2, 0.42, cz + 2.2, 0.65, 0.42, 0.55, false);

    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(7.0, 0.2, 3.2),
      new THREE.MeshStandardMaterial({ color: 0xc62828, roughness: 0.75 })
    );
    awning.position.set(cx, 3.25, cz + 1.2);
    awning.rotation.x = 0.14;
    this.scene.add(awning);

    // Marigold festival garland string across Chicken Centre front!
    for (let i = -5; i <= 5; i++) {
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 6, 6),
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xff9800 : 0xffeb3b })
      );
      puff.position.set(cx + i * 0.55, 2.85 - Math.cos(i * 0.25) * 0.2, cz + 2.8);
      this.scene.add(puff);
    }

    this.addSignBoard(cx, 3.75, cz + 2.4, 'BABU BROILER CENTRE', 'Fresh Tandoori • CHINTU STAY OUT!!', '#b71c1c', '#ffe082');
  }

  private async buildSabziMandi(): Promise<void> {
    // Market backdrop buildings & shops!
    await Promise.all([
      this.placeBuildingModel('/assets/models/buildings/Shop_2Story.glb', 36, 15, 6.2, -Math.PI * 0.5, '#ffd6a5'),
      this.placeBuildingModel('/assets/models/buildings/Apartment_3Story.glb', 24, 35, 8.6, Math.PI, '#caffbf'),
      this.placeBuildingModel('/assets/models/buildings/House_Side.glb', 12, 34, 6.0, Math.PI, '#fdffb6'),
    ]);

    const stalls: { x: number; z: number; col: number }[] = [
      { x: 17, z: 14.5, col: 0x2e7d32 },
      { x: 26, z: 14.5, col: 0xef6c00 },
      { x: 22, z: 24.5, col: 0x6a1b9a },
    ];
    for (const s of stalls) {
      const cart = new THREE.Mesh(
        new THREE.BoxGeometry(3.8, 0.85, 1.8),
        new THREE.MeshStandardMaterial({ color: 0x8d6e63, roughness: 0.88 })
      );
      cart.position.set(s.x, 0.45, s.z);
      cart.castShadow = true;
      cart.receiveShadow = true;
      const canopy = new THREE.Mesh(
        new THREE.BoxGeometry(4.2, 0.12, 2.3),
        new THREE.MeshStandardMaterial({ color: s.col, roughness: 0.75 })
      );
      canopy.position.set(s.x, 2.5, s.z);
      this.scene.add(cart, canopy);
      this.physics.addStaticBox(s.x, 0.5, s.z, 1.9, 0.5, 0.9, false);
    }

    // Compound wall where the alley cat sits
    const catWall = new THREE.Mesh(
      new THREE.BoxGeometry(7, 1.4, 0.6),
      new THREE.MeshStandardMaterial({ color: 0xd7ccc8, roughness: 0.9 })
    );
    catWall.position.set(33, 0.7, 20);
    catWall.castShadow = true;
    this.scene.add(catWall);
    this.physics.addStaticBox(33, 0.7, 20, 3.5, 0.7, 0.3, false);

    this.addSignBoard(22, 3.1, 10.8, 'CHINTUPURAM SABZI MANDI', 'Fresh Veggies & Judgemental Cats', '#1b5e20', '#fff8e1');
  }

  private buildGullyPark(): void {
    const benchMat = new THREE.MeshStandardMaterial({ color: 0x6d4c41, roughness: 0.85 });
    for (const [bx, bz, rot] of [
      [-21, -15, 0],
      [-34, -22, Math.PI / 2],
    ]) {
      const b = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.15, 0.7), benchMat);
      seat.position.y = 0.5;
      const back = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.5, 0.12), benchMat);
      back.position.set(0, 0.82, -0.3);
      b.add(seat, back);
      b.position.set(bx, 0, bz);
      b.rotation.y = rot;
      this.scene.add(b);
      this.physics.addStaticBox(bx, 0.45, bz, 1.2, 0.45, 0.4, false);
    }

    const ramp = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.2, 4.5),
      new THREE.MeshStandardMaterial({ color: 0xff7043, roughness: 0.5 })
    );
    ramp.position.set(-28, 0.65, -34);
    ramp.rotation.x = 0.28;
    ramp.castShadow = true;
    ramp.receiveShadow = true;
    this.scene.add(ramp);
    for (let i = 0; i < 4; i++) {
      this.physics.addStaticBox(-28, 0.18 + i * 0.26, -32.2 - i * 1.0, 1.1, 0.18, 0.55, false);
    }

    this.addSignBoard(-18.5, 2.5, -12, 'GULLY PARK', 'Dogs Welcome • Dig Responsibly', '#2e7d32', '#fff8e1');

    // Mud Patch for playful rolling
    const mud = new THREE.Mesh(
      new THREE.CircleGeometry(1.8, 16),
      new THREE.MeshStandardMaterial({ color: 0x5d4037, roughness: 0.95 })
    );
    mud.rotation.x = -Math.PI / 2;
    mud.position.set(MUD_PATCH_POS.x, 0.025, MUD_PATCH_POS.z);
    mud.receiveShadow = true;
    this.scene.add(mud);
    this.mudMesh = mud;

    // 3 Park Agility Hoops (Billi Rani's Challenge & Obstacle Course!)
    const hoopMat = new THREE.MeshStandardMaterial({ color: 0xfb8c00, roughness: 0.5 });
    for (const h of AGILITY_HOOPS) {
      const hoopGroup = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.09, 8, 18), hoopMat);
      ring.position.y = 0.92;
      const baseBar = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.12, 0.3), benchMat);
      baseBar.position.y = 0.06;
      hoopGroup.add(ring, baseBar);
      hoopGroup.position.set(h.x, 0, h.z);
      hoopGroup.rotation.y = Math.PI / 2;
      this.scene.add(hoopGroup);
    }

    // 4 Great Gully Race Checkpoints (glow highlighted during active race!)
    for (const cp of RACE_CHECKPOINTS) {
      const g = new THREE.Group();
      const halo = new THREE.Mesh(
        new THREE.RingGeometry(1.15, 1.55, 24),
        new THREE.MeshBasicMaterial({ color: 0x00e676, side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.05;
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 1.15, 4.5, 16, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x00e676, side: THREE.DoubleSide, transparent: true, opacity: 0.18, depthWrite: false })
      );
      pillar.position.y = 2.25;
      g.add(halo, pillar);
      g.position.set(cp.x, 0, cp.z);
      g.visible = false;
      this.scene.add(g);
      this.raceCheckMeshes.push(g);
    }

    // Chief Happiness Officer Celebration Podium (Chapter 10!)
    const pod = new THREE.Group();
    const deck = new THREE.Mesh(
      new THREE.CylinderGeometry(1.9, 2.2, 0.42, 16),
      new THREE.MeshStandardMaterial({ color: 0xffd54f, roughness: 0.4 })
    );
    deck.position.y = 0.21;
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(2.0, 0.16, 8, 22, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0xff6f00, roughness: 0.5 })
    );
    arch.position.y = 0.4;
    pod.add(deck, arch);
    pod.position.set(PODIUM_POS.x, 0, PODIUM_POS.z);
    this.scene.add(pod);
    this.podiumGroup = pod;

    // Parked Auto-Rickshaw at MG Bazaar Stand beside Pavan!
    const parkedAuto = this.createAutoRickshawMesh(0x1b5e20);
    parkedAuto.mesh.position.set(PARKED_AUTO_POS.x, getWalkableSurfaceY(PARKED_AUTO_POS.x, PARKED_AUTO_POS.z), PARKED_AUTO_POS.z);
    parkedAuto.mesh.rotation.y = -Math.PI * 0.65;
    this.scene.add(parkedAuto.mesh);
    this.physics.addStaticBox(PARKED_AUTO_POS.x, 0.9, PARKED_AUTO_POS.z, 0.85, 0.9, 1.35, false);
  }

  private buildOverheadPolesAndWires(): void {
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x455a64, roughness: 0.6 });
    const wireMat = new THREE.MeshBasicMaterial({ color: 0x1c1c1c });
    const xs = [-28, -8, 12, 32];
    for (let i = 0; i < xs.length; i++) {
      const px = xs[i];
      for (const pz of [-8.8, 8.8]) {
        const baseY = getWalkableSurfaceY(px, pz);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 6.2, 8), poleMat);
        pole.position.set(px, baseY + 3.1, pz);
        this.scene.add(pole);
        this.territoryPoles.push(new THREE.Vector3(px, baseY, pz));
      }
      // Cross wire overhead
      const crossWire = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 17.6, 4), wireMat);
      crossWire.rotation.x = Math.PI / 2;
      crossWire.position.set(px, 5.9, 0);
      this.scene.add(crossWire);

      if (i < xs.length - 1) {
        const span = xs[i + 1] - px;
        const alongWire = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, span, 4), wireMat);
        alongWire.rotation.z = Math.PI / 2;
        alongWire.position.set(px + span / 2, 5.9, -8.8);
        this.scene.add(alongWire);
      }
    }
  }

  private async buildVehicles(): Promise<void> {
    // 1. Sculpted Indian Auto-Rickshaws with solid kinematic physics colliders!
    const auto1 = this.createAutoRickshawMesh(0x2e7d32);
    auto1.mesh.position.set(-46, 0, 2.8);
    auto1.mesh.rotation.y = Math.PI / 2;
    this.scene.add(auto1.mesh);
    this.vehicles.push({
      mesh: auto1.mesh,
      body: this.physics.addKinematicBox(-46, 0.9, 2.8, 0.85, 0.9, 1.35),
      wheels: auto1.wheels,
      kind: 'auto',
      axis: 'x',
      lanePos: 2.8,
      pos: -46,
      dir: 1,
      speed: 7.0,
      baseSpeed: 7.0,
      halfH: 0.9,
      honkCooldown: 0,
      panicTimer: 0,
      barkedChased: false,
    });

    const auto2 = this.createAutoRickshawMesh(0x212121);
    auto2.mesh.position.set(46, 0, -2.8);
    auto2.mesh.rotation.y = -Math.PI / 2;
    this.scene.add(auto2.mesh);
    this.vehicles.push({
      mesh: auto2.mesh,
      body: this.physics.addKinematicBox(46, 0.9, -2.8, 0.85, 0.9, 1.35),
      wheels: auto2.wheels,
      kind: 'auto',
      axis: 'x',
      lanePos: -2.8,
      pos: 46,
      dir: -1,
      speed: 6.5,
      baseSpeed: 6.5,
      halfH: 0.9,
      honkCooldown: 0,
      panicTimer: 0,
      barkedChased: false,
    });

    // 2. Real CC0 Kenney Delivery Truck on MG Road!
    const truck = await this.assets.instantiate('/assets/models/vehicles/Truck_Yellow.glb', 1.65);
    const truckGroup = new THREE.Group();
    truckGroup.add(truck.scene);
    truckGroup.position.set(16, 0, -3.2);
    truckGroup.rotation.y = -Math.PI / 2;
    this.scene.add(truckGroup);
    this.vehicles.push({
      mesh: truckGroup,
      body: this.physics.addKinematicBox(16, 0.85, -3.2, 0.9, 0.85, 1.65),
      wheels: [],
      kind: 'truck',
      axis: 'x',
      lanePos: -3.2,
      pos: 16,
      dir: -1,
      speed: 5.8,
      baseSpeed: 5.8,
      halfH: 0.85,
      honkCooldown: 0,
      panicTimer: 0,
      barkedChased: false,
    });

    // Parked Green Produce Truck near Sabzi Mandi with solid static collision!
    const parkedTruck = await this.assets.instantiate('/assets/models/vehicles/Truck_Green.glb', 1.6);
    parkedTruck.scene.position.set(11.5, 0, 19.5);
    parkedTruck.scene.rotation.y = 0.25;
    this.scene.add(parkedTruck.scene);
    this.physics.addStaticBox(11.5, 0.8, 19.5, 0.9, 0.8, 1.6, false);

    // 3. Real CC0 Kenney Motorcycle + Rigged Human Riders (Bikers for Chintu to chase & bark!)
    const biker1 = await this.createRealBikerMesh('/assets/models/characters/Man_Worker.glb');
    biker1.position.set(-2.4, 0, -45);
    this.scene.add(biker1);
    this.vehicles.push({
      mesh: biker1,
      body: this.physics.addKinematicBox(-2.4, 0.65, -45, 0.52, 0.65, 1.0),
      wheels: [],
      kind: 'scooter',
      axis: 'z',
      lanePos: -2.4,
      pos: -45,
      dir: 1,
      speed: 8.2,
      baseSpeed: 8.2,
      halfH: 0.65,
      honkCooldown: 0,
      panicTimer: 0,
      barkedChased: false,
    });

    const biker2 = await this.createRealBikerMesh('/assets/models/characters/Man_Casual.glb');
    biker2.position.set(-18, 0, 1.4);
    biker2.rotation.y = Math.PI / 2;
    this.scene.add(biker2);
    this.vehicles.push({
      mesh: biker2,
      body: this.physics.addKinematicBox(-18, 0.65, 1.4, 0.52, 0.65, 1.0),
      wheels: [],
      kind: 'scooter',
      axis: 'x',
      lanePos: 1.4,
      pos: -18,
      dir: 1,
      speed: 8.6,
      baseSpeed: 8.6,
      halfH: 0.65,
      honkCooldown: 0,
      panicTimer: 0,
      barkedChased: false,
    });
  }

  private async createRealBikerMesh(riderUrl: string): Promise<THREE.Group> {
    const g = new THREE.Group();
    const bike = await this.assets.instantiate('/assets/models/vehicles/Motorcycle.glb', 1.25);
    g.add(bike.scene);

    const rider = await this.assets.instantiate(riderUrl, 1.48);
    rider.scene.position.set(0, 0.25, -0.05);
    // Pose rider cleanly seated using sanitized bone names (UpperArmL/R, UpperLegL/R, LowerLegL/R)!
    const qTmp = new THREE.Quaternion();
    const eTmp = new THREE.Euler();
    const applyPose = (name: string, rx: number, ry: number, rz: number) => {
      const b = rider.scene.getObjectByName(name);
      if (!b) return;
      eTmp.set(rx, ry, rz, 'XYZ');
      qTmp.setFromEuler(eTmp);
      b.quaternion.multiply(qTmp);
    };
    applyPose('Torso', 0.18, 0, 0);
    applyPose('UpperArmL', -1.25, 0.9, 0);
    applyPose('UpperArmR', -1.25, -0.9, 0);
    applyPose('UpperLegL', 0, 0, 0.95);
    applyPose('UpperLegR', 0, 0, -0.95);
    applyPose('LowerLegL', 1.15, 0, 0);
    applyPose('LowerLegR', 1.15, 0, 0);
    g.add(rider.scene);

    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.4, 2.2),
      new THREE.MeshBasicMaterial({
        map: TextureFactory.createContactShadowTexture(),
        transparent: true,
        depthWrite: false,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.03;
    g.add(shadow);
    return g;
  }

  private createAutoRickshawMesh(bodyColor: number): { mesh: THREE.Group; wheels: THREE.Object3D[] } {
    const g = new THREE.Group();
    const wheels: THREE.Object3D[] = [];
    const black = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.58 });
    const yellow = new THREE.MeshStandardMaterial({ color: 0xfbc02d, roughness: 0.38 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xd0d7de, metalness: 0.65, roughness: 0.25 });
    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.45 });

    // Lower cabin & passenger side panels
    const floor = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.22, 2.55), black);
    floor.position.set(0, 0.34, -0.05);
    const cabinBack = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.72, 1.15), bodyMat);
    cabinBack.position.set(0, 0.72, -0.68);
    cabinBack.castShadow = true;

    // Sculpted curved front nose + front mudguard fender
    const frontCowling = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.58, 0.78, 12, 1, false, -Math.PI * 0.5, Math.PI),
      bodyMat
    );
    frontCowling.position.set(0, 0.68, 0.92);
    const frontFender = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.28, 10), yellow);
    frontFender.rotation.z = Math.PI / 2;
    frontFender.position.set(0, 0.35, 1.15);

    // Classic sloped yellow/black canopy roof & side pillars
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.88, 2.2, 8, 1, false, -Math.PI * 0.5, Math.PI), yellow);
    roof.rotation.x = Math.PI / 2;
    roof.scale.set(0.96, 1, 0.62);
    roof.position.set(0, 1.48, -0.15);
    roof.castShadow = true;

    const rearTrim = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.55, 0.14), black);
    rearTrim.position.set(0, 1.28, -1.22);

    // Windshield frame + angled glass + driver bench & driver
    const shield = new THREE.Mesh(
      new THREE.BoxGeometry(1.16, 0.58, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x81d4fa, transparent: true, opacity: 0.72 })
    );
    shield.position.set(0, 1.26, 0.98);
    shield.rotation.x = -0.18;

    const seat = new THREE.Mesh(
      new THREE.BoxGeometry(1.22, 0.2, 0.52),
      new THREE.MeshStandardMaterial({ color: 0x5d4037, roughness: 0.8 })
    );
    seat.position.set(0, 0.62, -0.75);

    const driverTorso = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.5, 0.25),
      new THREE.MeshStandardMaterial({ color: 0x90a4ae, roughness: 0.75 })
    );
    driverTorso.position.set(0, 0.95, 0.28);
    const driverHead = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0x8d5524, roughness: 0.7 })
    );
    driverHead.position.set(0, 1.32, 0.28);

    // Chrome handlebars + round headlamp + dual amber indicators + taillights
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.05, 0.05), chrome);
    bar.position.set(0, 1.02, 0.68);
    const lamp = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.12, 0.09, 10),
      new THREE.MeshBasicMaterial({ color: 0xfff59d })
    );
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(0, 0.74, 1.4);

    const tailMat = new THREE.MeshBasicMaterial({ color: 0xff3d00 });
    const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.06), tailMat);
    tailL.position.set(-0.56, 0.58, -1.28);
    const tailR = tailL.clone();
    tailR.position.x = 0.56;

    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 3.2),
      new THREE.MeshBasicMaterial({
        map: TextureFactory.createContactShadowTexture(),
        transparent: true,
        depthWrite: false,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.03;

    g.add(
      floor,
      cabinBack,
      frontCowling,
      frontFender,
      roof,
      rearTrim,
      shield,
      seat,
      driverTorso,
      driverHead,
      bar,
      lamp,
      tailL,
      tailR,
      shadow
    );

    const wGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.18, 12);
    wGeo.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [
      [0, 1.12],
      [-0.75, -0.88],
      [0.75, -0.88],
    ]) {
      const w = new THREE.Mesh(wGeo, black);
      w.position.set(wx, 0.24, wz);
      g.add(w);
      wheels.push(w);
    }
    return { mesh: g, wheels };
  }

  private addSmokePuffs(base: THREE.Vector3, color: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(0.14 + i * 0.04, 7, 6),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35 })
      );
      puff.position.copy(base);
      this.scene.add(puff);
      this.smokePuffs.push({ mesh: puff, base: base.clone(), phase: i * 1.4 });
    }
  }

  private async placeImportedPropsAndTrees(quality: GraphicsQuality): Promise<void> {
    const cast = quality !== 'low';

    const treePositions: { model: string; x: number; z: number; h: number }[] = [
      { model: '/assets/models/props/Tree1.glb', x: -18, z: -23, h: 5.4 },
      { model: '/assets/models/props/Tree2.glb', x: -35, z: -16, h: 5.8 },
      { model: '/assets/models/props/Tree1.glb', x: -40, z: -36, h: 5.5 },
      { model: '/assets/models/props/PalmTree.glb', x: -14, z: 10.5, h: 5.8 },
      { model: '/assets/models/props/PalmTree.glb', x: 11, z: 10.5, h: 5.6 },
      { model: '/assets/models/props/PalmTree.glb', x: 24, z: -11, h: 5.4 },
      { model: '/assets/models/props/Tree2.glb', x: 35, z: -15, h: 5.6 },
      { model: '/assets/models/props/Tree1.glb', x: -42, z: 16, h: 5.2 },
    ];
    for (const t of treePositions) {
      const m = await this.assets.instantiate(t.model, t.h, { castShadow: cast, receiveShadow: true });
      m.scene.position.set(t.x, 0, t.z);
      this.scene.add(m.scene);
      this.physics.addStaticBox(t.x, 1.2, t.z, 0.45, 1.2, 0.45, false);
      this.territoryPoles.push(new THREE.Vector3(t.x, 0, t.z));
    }

    const bushSpots: [number, number][] = [
      [-39, -31],
      [-40, -35],
      [-23, -33],
      [-14, 21],
      [31, 22],
      [12, -19],
    ];
    for (const [bx, bz] of bushSpots) {
      const m = await this.assets.instantiate('/assets/models/props/Bush1.glb', 1.15, {
        castShadow: cast,
      });
      m.scene.position.set(bx, 0, bz);
      this.scene.add(m.scene);
    }

    const lightSpots: [number, number, number][] = [
      [-24, -6.4, 0],
      [-6, -6.4, 0],
      [12, -6.4, 0],
      [30, -6.4, 0],
      [-16, 6.4, Math.PI],
      [20, 6.4, Math.PI],
    ];
    for (const [lx, lz, rot] of lightSpots) {
      const baseY = getWalkableSurfaceY(lx, lz);
      const m = await this.assets.instantiate('/assets/models/props/Streetlight.glb', 4.8, {
        castShadow: false,
      });
      m.scene.position.set(lx, baseY, lz);
      m.scene.rotation.y = rot;
      this.scene.add(m.scene);
      this.territoryPoles.push(new THREE.Vector3(lx, baseY, lz));

      if (quality === 'high' || this.streetLights.length < 3) {
        const pl = new THREE.PointLight(0xffca7a, 0, 16, 1.6);
        pl.position.set(lx, baseY + 4.4, lz);
        this.scene.add(pl);
        this.streetLights.push(pl);
      }
    }

    const tl = await this.assets.instantiate('/assets/models/props/TrafficLight.glb', 4.4);
    tl.scene.position.set(6.2, getWalkableSurfaceY(6.2, -6.2), -6.2);
    this.scene.add(tl.scene);

    const table = await this.assets.instantiate('/assets/models/props/Table_RoundSmall.glb', 0.78);
    table.scene.position.set(-12.5, 0, -11.2);
    this.scene.add(table.scene);
    this.physics.addStaticBox(-12.5, 0.4, -11.2, 0.45, 0.4, 0.45, false);

    for (const [cx, cz, rot] of [
      [-13.5, -11.2, 1.2],
      [-11.5, -11.2, -1.2],
      [-6.8, -11.0, 0.4],
    ]) {
      const ch = await this.assets.instantiate('/assets/models/props/Chair.glb', 0.86);
      ch.scene.position.set(cx, 0.43, cz);
      ch.scene.rotation.y = rot;
      this.scene.add(ch.scene);
      this.physics.addDynamicProp({
        id: `chair_${cx}_${cz}`,
        mesh: ch.scene,
        x: cx,
        y: 0.43,
        z: cz,
        hx: 0.3,
        hy: 0.42,
        hz: 0.3,
        mass: 1.2,
        kind: 'chair',
      });
    }

    const produce: [string, number, number, number][] = [
      ['/assets/models/food/Tomato.glb', 16.3, 1.02, 14.5],
      ['/assets/models/food/Watermelon.glb', 17.6, 1.08, 14.5],
      ['/assets/models/food/Orange.glb', 25.3, 1.02, 14.5],
      ['/assets/models/food/Carrot.glb', 26.7, 1.02, 14.5],
      ['/assets/models/food/Pumpkin.glb', 21.5, 1.08, 24.5],
      ['/assets/models/food/Apple.glb', 22.7, 1.02, 24.5],
    ];
    for (const [model, px, py, pz] of produce) {
      const m = await this.assets.instantiate(model, 0.42);
      m.scene.position.set(px, py, pz);
      this.scene.add(m.scene);
    }

    // Knock-overable Buckets in Colony, Chai Bandi & Chicken Centre!
    const bucketSpots: [number, number, number][] = [
      [-16.5, 14.8, 0x1e88e5],
      [-17.4, 15.0, 0xe53935],
      [-26.5, 14.8, 0x1e88e5],
      [-7.2, -13.2, 0x43a047],
      [13.2, -12.6, 0x1e88e5],
    ];
    for (let i = 0; i < bucketSpots.length; i++) {
      const [bx, bz, col] = bucketSpots[i];
      const bucket = this.createPlasticBucketMesh(col);
      bucket.position.set(bx, 0.25, bz);
      this.scene.add(bucket);
      this.physics.addDynamicProp({
        id: `bucket_${i}`,
        mesh: bucket,
        x: bx,
        y: 0.25,
        z: bz,
        hx: 0.22,
        hy: 0.25,
        hz: 0.22,
        mass: 0.65,
        restitution: 0.45,
        kind: 'bucket',
      });
    }

    for (const [wx, wz] of [
      [-10.5, -12.0],
      [16.5, 12.8],
      [-21, -15.2],
    ]) {
      const wb = await this.assets.instantiate('/assets/models/props/WaterBottle.glb', 0.34);
      wb.scene.position.set(wx, 0.18, wz);
      this.scene.add(wb.scene);
      this.physics.addDynamicProp({
        id: `bottle_${wx}_${wz}`,
        mesh: wb.scene,
        x: wx,
        y: 0.18,
        z: wz,
        hx: 0.1,
        hy: 0.18,
        hz: 0.1,
        mass: 0.3,
        restitution: 0.5,
        kind: 'bottle',
      });
    }

    // Sabzi Mandi Interactive Baskets (knock over to launch rolling tomatoes & Sabzi IPL!)
    for (const [bx, bz] of [
      [18.5, 16.5],
      [24.5, 16.5],
      [20.8, 22.8],
    ]) {
      const basketMesh = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.32, 0.42, 12),
        new THREE.MeshStandardMaterial({ color: 0xc68642, roughness: 0.85 })
      );
      body.castShadow = true;
      const tom = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0xe53935, roughness: 0.4 })
      );
      tom.position.set(-0.12, 0.22, 0.05);
      const tom2 = tom.clone();
      tom2.position.set(0.14, 0.22, -0.06);
      basketMesh.add(body, tom, tom2);
      basketMesh.position.set(bx, 0.22, bz);
      this.scene.add(basketMesh);
      this.physics.addDynamicProp({
        id: `basket_${bx}_${bz}`,
        mesh: basketMesh,
        x: bx,
        y: 0.22,
        z: bz,
        hx: 0.42,
        hy: 0.22,
        hz: 0.42,
        mass: 0.75,
        restitution: 0.35,
        kind: 'basket',
      });
    }

    // Rolling Market Coconut prop!
    const coco = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0x4e342e, roughness: 0.85 })
    );
    coco.position.set(25.2, 0.2, 17.5);
    coco.castShadow = true;
    this.scene.add(coco);
    this.physics.addDynamicProp({
      id: 'market_coconut',
      mesh: coco,
      x: 25.2,
      y: 0.2,
      z: 17.5,
      hx: 0.2,
      hy: 0.2,
      hz: 0.2,
      mass: 0.45,
      restitution: 0.65,
      sphereRadius: 0.2,
      kind: 'produce',
    });
  }

  private createPlasticBucketMesh(color: number): THREE.Group {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.16, 0.46, 12),
      new THREE.MeshStandardMaterial({ color, roughness: 0.45 })
    );
    body.castShadow = true;
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.22, 0.02, 6, 14),
      new THREE.MeshStandardMaterial({ color: 0xfafafa, roughness: 0.5 })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.22;
    g.add(body, rim);
    return g;
  }

  private addSignBoard(
    x: number,
    y: number,
    z: number,
    title: string,
    subtitle: string,
    bg: string,
    fg: string
  ): void {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 160;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 512, 160);
      ctx.strokeStyle = fg;
      ctx.lineWidth = 8;
      ctx.strokeRect(8, 8, 496, 144);
      ctx.fillStyle = fg;
      ctx.font = 'bold 38px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(title, 256, 70);
      ctx.font = 'bold 21px sans-serif';
      ctx.fillText(subtitle, 256, 118);
    }
    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.MeshBasicMaterial({ map: tex });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 1.25), mat);
    sign.position.set(x, y, z);
    this.scene.add(sign);
  }

  private buildRainSystem(): void {
    const count = 420;
    const positions = new Float32Array(count * 3);
    this.rainVelocities = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 44;
      positions[i * 3 + 1] = Math.random() * 18;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 44;
      this.rainVelocities[i] = 14 + Math.random() * 6;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xcbe8ff,
      size: 0.14,
      transparent: true,
      opacity: 0.65,
    });
    this.rainPoints = new THREE.Points(geo, mat);
    this.rainPoints.visible = false;
    this.scene.add(this.rainPoints);
  }

  public setActiveRaceCheckpoint(activeIdx: number | null): void {
    for (let i = 0; i < this.raceCheckMeshes.length; i++) {
      this.raceCheckMeshes[i].visible = activeIdx !== null && activeIdx === i;
    }
  }

  public barkAtNearbyBiker(playerPos: THREE.Vector3): THREE.Vector3 | null {
    for (const v of this.vehicles) {
      if (v.kind !== 'scooter') continue;
      const vx = v.axis === 'x' ? v.pos : v.lanePos;
      const vz = v.axis === 'z' ? v.pos : v.lanePos;
      const d = distXZ(vx, vz, playerPos.x, playerPos.z);
      if (d < 8.5) {
        v.panicTimer = 3.2;
        this.audio.playScooterPass();
        if (!v.barkedChased) {
          v.barkedChased = true;
          return new THREE.Vector3(vx, 1.6, vz);
        }
        return new THREE.Vector3(vx, 1.6, vz);
      }
    }
    return null;
  }

  public barkAtNearbyVehicleHonk(playerPos: THREE.Vector3): THREE.Vector3 | null {
    for (const v of this.vehicles) {
      if (v.kind === 'scooter') continue;
      const vx = v.axis === 'x' ? v.pos : v.lanePos;
      const vz = v.axis === 'z' ? v.pos : v.lanePos;
      const d = distXZ(vx, vz, playerPos.x, playerPos.z);
      if (d < 7.5 && v.honkCooldown <= 0) {
        v.honkCooldown = 14.0;
        v.panicTimer = Math.max(v.panicTimer, 1.4);
        this.audio.playAutoHorn(false);
        return new THREE.Vector3(vx, 1.6, vz);
      }
    }
    return null;
  }

  public getScooterRoadDropPos(): THREE.Vector3 | null {
    const s = this.vehicles.find((v) => v.kind === 'scooter');
    if (!s) return null;
    const vx = s.axis === 'x' ? s.pos : s.lanePos;
    const vz = s.axis === 'z' ? s.pos : s.lanePos;
    s.panicTimer = 2.0;
    this.audio.playScooterPass();
    return new THREE.Vector3(vx, 0, vz);
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    weatherPref: 'auto' | WeatherMode,
    onAutoHonk: (vehicleWorldPos: THREE.Vector3) => void,
    onVehicleBump: (vehiclePos: THREE.Vector3) => void,
    roadObstaclePos: THREE.Vector3 | null = null,
    timePref: 'auto' | TimeOfDay = 'auto'
  ): void {
    // Relaxed day-night pace (~20 min full cycle in Auto) or smooth glide to chosen Day/Night preset
    if (timePref === 'auto') {
      this.timeCycle = (this.timeCycle + dt * 0.00085) % 1;
    } else {
      const targetCycle =
        timePref === 'morning'
          ? 0.14
          : timePref === 'afternoon'
          ? 0.34
          : timePref === 'evening'
          ? 0.54
          : 0.78;
      let diff = targetCycle - this.timeCycle;
      if (diff > 0.5) diff -= 1;
      if (diff < -0.5) diff += 1;
      this.timeCycle = (this.timeCycle + diff * Math.min(1, dt * 3.5) + 1) % 1;
    }

    const angle = this.timeCycle * Math.PI * 2;
    const sunY = Math.sin(angle);
    this.sunLight.position.set(Math.cos(angle) * 48, Math.max(8, sunY * 50 + 18), 26);

    let tgtSunInt = 1.5;
    let tgtHemiInt = 0.88;
    if (timePref !== 'auto') {
      this.timeOfDay = timePref;
    } else if (sunY > 0.35) {
      this.timeOfDay = this.timeCycle < 0.25 ? 'morning' : 'afternoon';
    } else if (sunY > -0.15) {
      this.timeOfDay = 'evening';
    } else {
      this.timeOfDay = 'night';
    }

    if (this.timeOfDay === 'morning') {
      this._tgtTop.set('#4c9be8');
      this._tgtHor.set('#ffe2b8');
      this._tgtSun.set('#ffeed1');
      tgtSunInt = 1.38;
      tgtHemiInt = 0.86;
    } else if (this.timeOfDay === 'afternoon') {
      this._tgtTop.set('#368ad2');
      this._tgtHor.set('#b8e2fc');
      this._tgtSun.set('#fff5e0');
      tgtSunInt = 1.5;
      tgtHemiInt = 0.9;
    } else if (this.timeOfDay === 'evening') {
      this._tgtTop.set('#5e4b8b');
      this._tgtHor.set('#f4a261');
      this._tgtSun.set('#ffb26b');
      tgtSunInt = 1.05;
      tgtHemiInt = 0.7;
    } else {
      this._tgtTop.set('#14213d');
      this._tgtHor.set('#30476e');
      this._tgtSun.set('#9ab3e6');
      tgtSunInt = 0.5;
      tgtHemiInt = 0.56;
    }

    if (weatherPref === 'auto') {
      this.weatherTimer -= dt;
      if (this.weatherTimer <= 0) {
        this.weather = this.weather === 'sunny' ? 'monsoon' : 'sunny';
        this.weatherTimer = this.weather === 'monsoon' ? 25 : 85;
      }
    } else {
      this.weather = weatherPref;
    }

    if (this.weather === 'monsoon') {
      this._tgtTop.lerp(this._monsoonTop, 0.65);
      this._tgtHor.lerp(this._monsoonHor, 0.65);
      this.groundMat.roughness = 0.32;
      this.roadMat.roughness = 0.22;
      this.audio.setRainLevel(1);
    } else {
      this.groundMat.roughness = 0.92;
      this.roadMat.roughness = 0.86;
      this.audio.setRainLevel(0);
    }

    const skyBlend = Math.min(1, dt * 2.2);
    this._topCol.lerp(this._tgtTop, skyBlend);
    this._horCol.lerp(this._tgtHor, skyBlend);
    this._sunCol.lerp(this._tgtSun, skyBlend);
    this.sunLight.color.copy(this._sunCol);
    this.sunLight.intensity += (tgtSunInt - this.sunLight.intensity) * skyBlend;
    this.hemiLight.intensity += (tgtHemiInt - this.hemiLight.intensity) * skyBlend;

    this.skyMat.uniforms.topColor.value.copy(this._topCol);
    this.skyMat.uniforms.horizonColor.value.copy(this._horCol);
    if (this.scene.fog && this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.copy(this._horCol);
    }

    const lampGlow = this.timeOfDay === 'night' ? 2.4 : this.timeOfDay === 'evening' ? 1.1 : 0;
    for (const pl of this.streetLights) {
      if (Math.abs(pl.intensity - lampGlow) > 0.01) {
        pl.intensity += (lampGlow - pl.intensity) * skyBlend;
      }
    }

    // Smoke puffs rising from Chai Kettle & Chicken Tandoor
    const nowSec = performance.now() * 0.001;
    for (const sp of this.smokePuffs) {
      const cycle = (nowSec * 0.65 + sp.phase) % 1;
      sp.mesh.position.set(
        sp.base.x + Math.sin(nowSec * 2 + sp.phase) * 0.14,
        sp.base.y + cycle * 1.4,
        sp.base.z
      );
      sp.mesh.scale.setScalar(0.8 + cycle * 0.9);
      (sp.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - cycle) * 0.34;
    }

    if (this.rainPoints && this.rainVelocities) {
      this.rainPoints.visible = this.weather === 'monsoon';
      if (this.rainPoints.visible) {
        this.rainPoints.position.set(playerPos.x, 0, playerPos.z);
        const posAttr = this.rainPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < this.rainVelocities.length; i++) {
          let y = posAttr.getY(i) - this.rainVelocities[i] * dt;
          if (y < 0) y = 18;
          posAttr.setY(i, y);
        }
        posAttr.needsUpdate = true;
      }
    }

    for (const v of this.vehicles) {
      v.honkCooldown = Math.max(0, v.honkCooldown - dt);
      v.panicTimer = Math.max(0, v.panicTimer - dt);
      const vx = v.axis === 'x' ? v.pos : v.lanePos;
      const vz = v.axis === 'z' ? v.pos : v.lanePos;
      const d = distXZ(vx, vz, playerPos.x, playerPos.z);
      const dObs = roadObstaclePos ? distXZ(vx, vz, roadObstaclePos.x, roadObstaclePos.z) : 999;

      const isBlocked = (v.kind === 'auto' || v.kind === 'truck') && (d < 3.6 || dObs < 4.5);
      const targetSpd = isBlocked ? 0 : v.panicTimer > 0 ? v.baseSpeed * 1.45 : v.baseSpeed;
      v.speed += (targetSpd - v.speed) * Math.min(1, dt * 6);

      if (v.panicTimer > 0) {
        v.mesh.rotation.z = Math.sin(performance.now() * 0.025) * 0.14;
      } else {
        v.mesh.rotation.z = 0;
        if (v.pos > 55 || v.pos < -55) v.barkedChased = false;
      }

      if (v.kind === 'scooter' && d < 2.2) {
        // Biker swerves slightly and speeds up if Chintu runs right into their lane
        v.panicTimer = Math.max(v.panicTimer, 0.8);
      }

      if (d < 1.65 && v.speed > 2.0) {
        onVehicleBump(new THREE.Vector3(vx, 0.5, vz));
      }

      if (isBlocked && v.honkCooldown <= 0) {
        v.honkCooldown = 14.0;
        this.audio.playAutoHorn(v.kind === 'scooter');
        onAutoHonk(new THREE.Vector3(vx, 1.5, vz));
      }

      v.pos += v.dir * v.speed * dt;
      if (v.pos > 62) v.pos = -62;
      if (v.pos < -62) v.pos = 62;

      if (v.axis === 'x') {
        v.mesh.position.set(v.pos, 0, v.lanePos);
        this.physics.updateKinematicBox(v.body, v.pos, v.halfH, v.lanePos, v.mesh.rotation.y);
      } else {
        v.mesh.position.set(v.lanePos, 0, v.pos);
        this.physics.updateKinematicBox(v.body, v.lanePos, v.halfH, v.pos, v.mesh.rotation.y);
      }
      for (const w of v.wheels) {
        w.rotation.x += v.speed * dt * 2.5;
      }
    }
  }
}
