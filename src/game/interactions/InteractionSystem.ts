import * as THREE from 'three';
import { AreaId, ItemCategory } from '../../types/game';
import { distXZ } from '../../utils/math';
import { AssetManager } from '../assets/AssetManager';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import {
  MUD_PATCH_POS,
  NAP_SPOTS,
  SLIPPER_STASH_SPOTS,
  getWalkableSurfaceY,
} from '../world/ChintupuramWorld';

export interface WorldItem {
  id: string;
  label: string;
  category: ItemCategory;
  area: AreaId;
  mesh: THREE.Object3D;
  position: THREE.Vector3;
  homePosition: THREE.Vector3;
  scentColor: number;
  isFood: boolean;
  isStealable: boolean;
  ownerNpcId?: string;
  collected: boolean;
  carriedBy: 'none' | 'chintu' | 'dog';
  droppedByChintu?: boolean;
  thrownVel?: THREE.Vector3;
  dugUp?: boolean;
  raided?: boolean;
  respawnTimer: number;
  nutrition: number;
  healthBonus: number;
}

export class InteractionSystem {
  public items: WorldItem[] = [];
  private scentRings: THREE.Mesh[] = [];
  private storyBeacon: THREE.Group;
  private scene: THREE.Scene;
  private assets: AssetManager;
  private ringGeo = new THREE.TorusGeometry(0.45, 0.04, 6, 16);

  constructor(scene: THREE.Scene, assets: AssetManager) {
    this.scene = scene;
    this.assets = assets;

    // GTA-style glowing mission corona ring + vertical light beam
    this.storyBeacon = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1.25, 24),
      new THREE.MeshBasicMaterial({
        color: 0xffc82c,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.78,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.7, 0.95, 7, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffc82c,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beam.position.y = 3.5;
    this.storyBeacon.add(ring, beam);
    this.storyBeacon.visible = false;
    this.scene.add(this.storyBeacon);
  }

  public setMissionBeacon(pos?: [number, number]): void {
    if (!pos) {
      this.storyBeacon.visible = false;
      return;
    }
    this.storyBeacon.position.set(pos[0], 0, pos[1]);
    this.storyBeacon.visible = true;
  }

  public async populateItems(physics: PhysicsWorld): Promise<void> {
    // 1. Chicken legs on Babu Broiler counter (Stealable!)
    const chickenSpots: [number, number, number][] = [
      [14.8, 1.04, -12.6],
      [15.8, 1.04, -12.6],
      [16.8, 1.04, -12.6],
    ];
    for (let i = 0; i < chickenSpots.length; i++) {
      const [x, y, z] = chickenSpots[i];
      const m = await this.assets.instantiate('/assets/models/food/ChickenLeg.glb', 0.36);
      m.scene.position.set(x, y, z);
      m.scene.rotation.z = 0.25;
      this.scene.add(m.scene);
      this.registerItem({
        id: `chicken_${i}`,
        label: 'Tandoori Chicken Leg',
        category: 'chicken',
        area: 'chicken_centre',
        mesh: m.scene,
        pos: new THREE.Vector3(x, y, z),
        isFood: true,
        isStealable: true,
        ownerNpcId: 'babu',
        scentColor: 0xffb300,
        nutrition: 36,
        healthBonus: 24,
      });
    }

    // 1b. Babu Broiler Back-Alley Golden Tandoori Platter (Chicken Centre Story Chapter 2!)
    const platter = new THREE.Group();
    const plate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.35, 0.08, 14),
      new THREE.MeshStandardMaterial({ color: 0xffd54f, metalness: 0.45, roughness: 0.3 })
    );
    const leg1 = await this.assets.instantiate('/assets/models/food/ChickenLeg.glb', 0.38);
    leg1.scene.position.set(-0.1, 0.06, 0);
    const leg2 = await this.assets.instantiate('/assets/models/food/ChickenLeg.glb', 0.36);
    leg2.scene.position.set(0.12, 0.06, 0.05);
    leg2.scene.rotation.y = 1.4;
    platter.add(plate, leg1.scene, leg2.scene);
    platter.position.set(20.6, 0.72, -16.8);
    this.scene.add(platter);
    this.registerItem({
      id: 'golden_platter',
      label: 'Golden Tandoori Platter',
      category: 'golden_platter',
      area: 'chicken_centre',
      mesh: platter,
      pos: new THREE.Vector3(20.6, 0.72, -16.8),
      isFood: true,
      isStealable: true,
      ownerNpcId: 'babu',
      scentColor: 0xffd740,
      nutrition: 55,
      healthBonus: 40,
    });

    // 2. Biscuits at Raju Bhai Chai Bandi counter
    const biscuitSpots: [number, number, number][] = [
      [-9.6, 1.06, -12.6],
      [-8.8, 1.06, -12.6],
    ];
    for (let i = 0; i < biscuitSpots.length; i++) {
      const [x, y, z] = biscuitSpots[i];
      const mesh = this.createBiscuitMesh();
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      this.registerItem({
        id: `biscuit_${i}`,
        label: 'Osmania Biscuit',
        category: 'biscuit',
        area: 'chai_bandi',
        mesh,
        pos: new THREE.Vector3(x, y, z),
        isFood: true,
        isStealable: true,
        ownerNpcId: 'raju',
        scentColor: 0xffd54f,
        nutrition: 20,
        healthBonus: 12,
      });
    }

    // 3. Slippers outside Shanti Colony gates
    const slipperDefs: { x: number; z: number; color: number; label: string }[] = [
      { x: -18.5, z: 14.2, color: 0x1976d2, label: 'Blue Hawai Chappal' },
      { x: -27.5, z: 14.2, color: 0xd32f2f, label: 'Red Colony Slipper' },
      { x: -18.5, z: 27.5, color: 0x388e3c, label: 'Green Colony Slipper' },
    ];
    for (let i = 0; i < slipperDefs.length; i++) {
      const s = slipperDefs[i];
      const mesh = this.createSlipperMesh(s.color);
      mesh.position.set(s.x, 0.04, s.z);
      mesh.rotation.y = i * 0.6;
      this.scene.add(mesh);
      this.registerItem({
        id: `slipper_${i}`,
        label: s.label,
        category: 'slipper',
        area: 'colony',
        mesh,
        pos: new THREE.Vector3(s.x, 0.04, s.z),
        isFood: false,
        isStealable: true,
        scentColor: 0x4fc3f7,
        nutrition: 0,
        healthBonus: 0,
      });
    }

    // 4. Interactive Street Trash Cans (Raid & Tip Over for survival scraps!)
    const trashSpots: { x: number; z: number; area: AreaId }[] = [
      { x: -12.6, z: -13.5, area: 'chai_bandi' },
      { x: 11.4, z: -13.2, area: 'chicken_centre' },
      { x: 14.5, z: 12.2, area: 'market' },
      { x: 25.5, z: 19.5, area: 'market' },
      { x: -14.2, z: 13.5, area: 'colony' },
      { x: -23.5, z: -13.5, area: 'park' },
      { x: 6.2, z: 7.4, area: 'main_road' },
    ];
    for (let i = 0; i < trashSpots.length; i++) {
      const ts = trashSpots[i];
      const baseY = getWalkableSurfaceY(ts.x, ts.z);
      const tc = await this.assets.instantiate('/assets/models/props/Trashcan.glb', 0.92);
      tc.scene.position.set(ts.x, baseY, ts.z);
      this.scene.add(tc.scene);
      this.registerItem({
        id: `trash_${i}`,
        label: 'Street Trash Can',
        category: 'trashcan',
        area: ts.area,
        mesh: tc.scene,
        pos: new THREE.Vector3(ts.x, baseY, ts.z),
        isFood: false,
        isStealable: false,
        scentColor: 0x9ccc65,
        nutrition: 0,
        healthBonus: 0,
        raided: false,
      });
    }

    // 5. Missing Red Ball in Gully Park bushes
    const redBall = this.createBallMesh(0xe53935, 0.22);
    redBall.position.set(-39, 0.24, -33);
    this.scene.add(redBall);
    physics.addDynamicProp({
      id: 'missing_red_ball',
      mesh: redBall,
      x: -39,
      y: 0.24,
      z: -33,
      hx: 0.22,
      hy: 0.22,
      hz: 0.22,
      mass: 0.35,
      restitution: 0.78,
      sphereRadius: 0.22,
      kind: 'ball',
    });
    this.registerItem({
      id: 'missing_red_ball',
      label: "Munna's Red Ball",
      category: 'ball',
      area: 'park',
      mesh: redBall,
      pos: new THREE.Vector3(-39, 0.24, -33),
      isFood: false,
      isStealable: false,
      scentColor: 0xff5252,
      nutrition: 0,
      healthBonus: 0,
    });

    // 6. Loose street snacks (Bone, Tomato, Apple)
    const snacks: { model: string; label: string; x: number; y: number; z: number; area: AreaId; nut: number; hp: number }[] = [
      { model: '/assets/models/food/Bone.glb', label: 'Juicy Bone', x: -31, y: 0.16, z: -20, area: 'park', nut: 25, hp: 14 },
      { model: '/assets/models/food/Tomato.glb', label: 'Fallen Tomato', x: 22, y: 0.14, z: 18, area: 'market', nut: 14, hp: 8 },
      { model: '/assets/models/food/Apple.glb', label: 'Sweet Apple', x: 29, y: 0.14, z: 14, area: 'market', nut: 18, hp: 12 },
    ];
    for (let i = 0; i < snacks.length; i++) {
      const sn = snacks[i];
      const m = await this.assets.instantiate(sn.model, 0.28);
      m.scene.position.set(sn.x, sn.y, sn.z);
      this.scene.add(m.scene);
      this.registerItem({
        id: `snack_${i}`,
        label: sn.label,
        category: 'food',
        area: sn.area,
        mesh: m.scene,
        pos: new THREE.Vector3(sn.x, sn.y, sn.z),
        isFood: true,
        isStealable: false,
        scentColor: 0x8bc34a,
        nutrition: sn.nut,
        healthBonus: sn.hp,
      });
    }

    // 7. Hidden Food Cache behind Shanti Colony + Park Dig Mound
    const cacheMound = this.createDigMound(0x6d4c41, true);
    cacheMound.position.set(-35, 0.02, 31);
    this.scene.add(cacheMound);
    this.registerItem({
      id: 'hidden_food_cache',
      label: 'Secret Biryani Stash Mound',
      category: 'cache',
      area: 'colony',
      mesh: cacheMound,
      pos: new THREE.Vector3(-35, 0.02, 31),
      isFood: false,
      isStealable: false,
      scentColor: 0xffd740,
      nutrition: 50,
      healthBonus: 35,
      dugUp: false,
    });

    const parkDig = this.createDigMound(0x795548, false);
    parkDig.position.set(-25, 0.02, -31);
    this.scene.add(parkDig);
    this.registerItem({
      id: 'park_dig_1',
      label: 'Soft Dirt Mound',
      category: 'dig_spot',
      area: 'park',
      mesh: parkDig,
      pos: new THREE.Vector3(-25, 0.02, -31),
      isFood: false,
      isStealable: false,
      scentColor: 0xffab40,
      nutrition: 25,
      healthBonus: 18,
      dugUp: false,
    });

    // 8. Water drinking & splashing puddles
    const waterSpots: { id: string; x: number; z: number; area: AreaId; label: string }[] = [
      { id: 'water_chai', x: -5.5, z: -13.5, area: 'chai_bandi', label: 'Cool Matka Water Bowl' },
      { id: 'water_park', x: -29, z: -26, area: 'park', label: 'Park Tap Puddle' },
      { id: 'water_colony', x: -15.5, z: 19.5, area: 'colony', label: 'Colony Tap Puddle' },
    ];
    for (const w of waterSpots) {
      const puddle = new THREE.Mesh(
        new THREE.CircleGeometry(1.15, 18),
        new THREE.MeshStandardMaterial({
          color: 0x4fc3f7,
          roughness: 0.12,
          metalness: 0.25,
          transparent: true,
          opacity: 0.78,
        })
      );
      puddle.rotation.x = -Math.PI / 2;
      puddle.position.set(w.x, getWalkableSurfaceY(w.x, w.z) + 0.03, w.z);
      this.scene.add(puddle);
      this.registerItem({
        id: w.id,
        label: w.label,
        category: 'water',
        area: w.area,
        mesh: puddle,
        pos: new THREE.Vector3(w.x, getWalkableSurfaceY(w.x, w.z) + 0.03, w.z),
        isFood: false,
        isStealable: false,
        scentColor: 0x29b6f6,
        nutrition: 12,
        healthBonus: 12,
      });
    }

    // 9. Babu's Decoy Empty Plate (springs a hilarious prank after thefts!)
    const decoyMesh = new THREE.Group();
    const emptyPlate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.26, 0.06, 12),
      new THREE.MeshStandardMaterial({ color: 0xeceff1, metalness: 0.6, roughness: 0.3 })
    );
    const napkin = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.02, 0.14),
      new THREE.MeshStandardMaterial({ color: 0xffebee, roughness: 0.9 })
    );
    napkin.position.y = 0.04;
    decoyMesh.add(emptyPlate, napkin);
    decoyMesh.position.set(17.6, 1.0, -12.6);
    this.scene.add(decoyMesh);
    this.registerItem({
      id: 'decoy_plate',
      label: "Babu's 'Special' Covered Plate",
      category: 'decoy_plate',
      area: 'chicken_centre',
      mesh: decoyMesh,
      pos: new THREE.Vector3(17.6, 1.0, -12.6),
      isFood: false,
      isStealable: false,
      ownerNpcId: 'babu',
      scentColor: 0xffab40,
      nutrition: 0,
      healthBonus: 0,
    });

    // 10. Chai Bandi Story Items: Dropped Tea Cup & Rolling Biscuit Jar Lid
    const cupMesh = new THREE.Group();
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.08, 0.18, 10),
      new THREE.MeshStandardMaterial({ color: 0xeeeeee, transparent: true, opacity: 0.85, roughness: 0.2 })
    );
    cupMesh.add(cup);
    cupMesh.position.set(-11.8, 0.12, -10.2);
    this.scene.add(cupMesh);
    this.registerItem({
      id: 'chai_dropped_cup',
      label: 'Dropped Cutting Chai Glass',
      category: 'tea_cup',
      area: 'chai_bandi',
      mesh: cupMesh,
      pos: new THREE.Vector3(-11.8, 0.12, -10.2),
      isFood: false,
      isStealable: false,
      scentColor: 0xffca28,
      nutrition: 0,
      healthBonus: 0,
    });

    const lidMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.06, 14),
      new THREE.MeshStandardMaterial({ color: 0xd32f2f, roughness: 0.45 })
    );
    lidMesh.position.set(-6.6, 0.06, -11.4);
    this.scene.add(lidMesh);
    this.registerItem({
      id: 'chai_biscuit_lid',
      label: 'Runaway Biscuit Jar Lid',
      category: 'biscuit_lid',
      area: 'chai_bandi',
      mesh: lidMesh,
      pos: new THREE.Vector3(-6.6, 0.06, -11.4),
      isFood: false,
      isStealable: false,
      scentColor: 0xff7043,
      nutrition: 0,
      healthBonus: 0,
    });

    // 11. Park Challenge Scent Biscuit + Playable Blue Rubber Ball
    const scentBiscuit = this.createBiscuitMesh();
    scentBiscuit.scale.setScalar(1.3);
    scentBiscuit.position.set(-32.5, 0.1, -19.5);
    this.scene.add(scentBiscuit);
    this.registerItem({
      id: 'park_clue_biscuit',
      label: 'Hidden Gully Treat',
      category: 'biscuit',
      area: 'park',
      mesh: scentBiscuit,
      pos: new THREE.Vector3(-32.5, 0.1, -19.5),
      isFood: true,
      isStealable: false,
      scentColor: 0x00e676,
      nutrition: 20,
      healthBonus: 14,
    });

    const blueBall = this.createBallMesh(0x1e88e5, 0.21);
    blueBall.position.set(-24, 0.24, -17);
    this.scene.add(blueBall);
    physics.addDynamicProp({
      id: 'park_blue_ball',
      mesh: blueBall,
      x: -24,
      y: 0.24,
      z: -17,
      hx: 0.21,
      hy: 0.21,
      hz: 0.21,
      mass: 0.34,
      restitution: 0.8,
      sphereRadius: 0.21,
      kind: 'ball',
    });
    this.registerItem({
      id: 'park_blue_ball',
      label: 'Bouncy Blue Ball',
      category: 'ball',
      area: 'park',
      mesh: blueBall,
      pos: new THREE.Vector3(-24, 0.24, -17),
      isFood: false,
      isStealable: false,
      scentColor: 0x29b6f6,
      nutrition: 0,
      healthBonus: 0,
    });

    // 12. Lost Tiffin Lunchbox on MG Bazaar sidewalk (Chapter 8!)
    const tiffinMesh = new THREE.Group();
    const tBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.36, 12),
      new THREE.MeshStandardMaterial({ color: 0xb0bec5, metalness: 0.72, roughness: 0.25 })
    );
    const tHandle = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.025, 6, 12, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0x455a64, metalness: 0.6, roughness: 0.4 })
    );
    tHandle.position.y = 0.2;
    tiffinMesh.add(tBase, tHandle);
    const ty = getWalkableSurfaceY(3.2, 6.9) + 0.18;
    tiffinMesh.position.set(3.2, ty, 6.9);
    this.scene.add(tiffinMesh);
    this.registerItem({
      id: 'lost_tiffin',
      label: 'Warm Paneer Tiffin Box',
      category: 'tiffin',
      area: 'main_road',
      mesh: tiffinMesh,
      pos: new THREE.Vector3(3.2, ty, 6.9),
      isFood: false,
      isStealable: false,
      scentColor: 0xffa726,
      nutrition: 0,
      healthBonus: 0,
    });

    // 13. Fresh Sabzi Mandi Banana Greens (Chapter 9 Lakshmi Diplomacy) + Market Fish
    const greensMesh = new THREE.Group();
    for (let g = 0; g < 3; g++) {
      const leaf = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.05, 0.24),
        new THREE.MeshStandardMaterial({ color: 0x43a047, roughness: 0.7 })
      );
      leaf.rotation.y = (g - 1) * 0.45;
      leaf.position.y = g * 0.04;
      greensMesh.add(leaf);
    }
    greensMesh.position.set(20.0, 0.12, 15.6);
    this.scene.add(greensMesh);
    this.registerItem({
      id: 'lakshmi_greens',
      label: 'Fresh Banana Leaf Greens',
      category: 'food',
      area: 'market',
      mesh: greensMesh,
      pos: new THREE.Vector3(20.0, 0.12, 15.6),
      isFood: true,
      isStealable: false,
      scentColor: 0x66bb6a,
      nutrition: 10,
      healthBonus: 10,
    });

    const fishModel = await this.assets.instantiate('/assets/models/food/FishBone.glb', 0.34);
    fishModel.scene.position.set(23.5, 0.16, 15.2);
    this.scene.add(fishModel.scene);
    this.registerItem({
      id: 'market_fish',
      label: 'Smelly Market Fish',
      category: 'fish',
      area: 'market',
      mesh: fishModel.scene,
      pos: new THREE.Vector3(23.5, 0.16, 15.2),
      isFood: true,
      isStealable: false,
      scentColor: 0x26c6da,
      nutrition: 22,
      healthBonus: 12,
    });
  }

  public async spawnRollingTomatoes(origin: THREE.Vector3, physics: PhysicsWorld, count = 4): Promise<void> {
    for (let i = 0; i < count; i++) {
      const m = await this.assets.instantiate('/assets/models/food/Tomato.glb', 0.28);
      const sx = origin.x + (Math.random() - 0.5) * 1.6;
      const sz = origin.z + (Math.random() - 0.5) * 1.6;
      const sy = getWalkableSurfaceY(sx, sz) + 0.16;
      m.scene.position.set(sx, sy, sz);
      this.scene.add(m.scene);
      const p = physics.addDynamicProp({
        id: `tomato_roll_${Date.now()}_${i}`,
        mesh: m.scene,
        x: sx,
        y: sy,
        z: sz,
        hx: 0.15,
        hy: 0.15,
        hz: 0.15,
        mass: 0.24,
        restitution: 0.58,
        sphereRadius: 0.15,
        kind: 'produce',
      });
      p.body.applyImpulse(
        {
          x: (Math.random() - 0.5) * 3.8,
          y: 1.5,
          z: (Math.random() - 0.5) * 3.8,
        },
        true
      );
      this.registerItem({
        id: `rolling_tomato_${Date.now()}_${i}`,
        label: 'Runaway Tomato',
        category: 'tomato',
        area: 'market',
        mesh: m.scene,
        pos: new THREE.Vector3(sx, sy, sz),
        isFood: true,
        isStealable: false,
        scentColor: 0xef5350,
        nutrition: 12,
        healthBonus: 8,
      });
    }
  }

  public findNearestSlipperStash(pos: THREE.Vector3, hiddenCount: number): number {
    for (let i = 0; i < SLIPPER_STASH_SPOTS.length; i++) {
      if (distXZ(pos.x, pos.z, SLIPPER_STASH_SPOTS[i].x, SLIPPER_STASH_SPOTS[i].z) < 2.6) {
        return i + hiddenCount * 0;
      }
    }
    return -1;
  }

  public getContextualActions(params: {
    pos: THREE.Vector3;
    nearestItem: WorldItem | null;
    carriedItem: WorldItem | null;
    isWet: boolean;
    nearHuman: boolean;
    nearDog: boolean;
    nearCat: boolean;
    nearSlipperStash: boolean;
  }): { label: string; action: string }[] {
    const out: { label: string; action: string }[] = [];
    if (params.carriedItem) {
      if (params.carriedItem.category === 'slipper' && params.nearSlipperStash) {
        out.push({ label: 'Stash Chappal (E)', action: 'interact' });
      } else if (params.carriedItem.isFood) {
        out.push({ label: 'Eat / Interact (E)', action: 'interact' });
      }
      out.push({ label: 'Drop (X)', action: 'drop' });
    } else if (params.nearestItem) {
      const cat = params.nearestItem.category;
      if (cat === 'water') {
        out.push({ label: 'Drink Water (E)', action: 'interact' });
        if (params.isWet) out.push({ label: 'Shake Fur (5)', action: 'shake' });
      } else if (cat === 'trashcan') {
        out.push({ label: 'Raid Bin (E)', action: 'interact' });
      } else if (cat === 'dig_spot' || cat === 'cache') {
        out.push({ label: 'Dig Up (E / 6)', action: 'interact' });
      } else if (cat === 'decoy_plate') {
        out.push({ label: 'Inspect Plate (E)', action: 'interact' });
      } else {
        out.push({ label: `${params.nearestItem.isStealable ? 'Steal' : 'Grab'} (E)`, action: 'interact' });
      }
      out.push({ label: 'Sniff Scent (Q)', action: 'sniff' });
    }

    if (params.isWet && out.length < 3) {
      out.push({ label: 'Shake Fur (5)', action: 'shake' });
    }
    if (distXZ(params.pos.x, params.pos.z, MUD_PATCH_POS.x, MUD_PATCH_POS.z) < 2.6 && out.length < 4) {
      out.push({ label: 'Roll in Mud (3)', action: 'roll' });
    }
    if (NAP_SPOTS.some((n) => distXZ(params.pos.x, params.pos.z, n.pos.x, n.pos.z) < 2.6) && out.length < 4) {
      out.push({ label: 'Take Power Nap (2)', action: 'sleep' });
    }
    if (params.nearHuman && out.length < 4) {
      out.push({ label: 'Beg Cute (1)', action: 'beg' });
      out.push({ label: 'Sit Pose (7)', action: 'sit' });
    }
    if (params.nearDog && out.length < 4) {
      out.push({ label: 'Play Bow (8)', action: 'play' });
      out.push({ label: 'Group Howl (R)', action: 'howl' });
    }
    if (params.nearCat && out.length < 4) {
      out.push({ label: 'Sit Calmly (7)', action: 'sit' });
    }
    return out.slice(0, 4);
  }

  public async raidTrashCan(trashItem: WorldItem): Promise<{ spawnedFood: WorldItem | null }> {
    trashItem.raided = true;
    trashItem.respawnTimer = 40;
    // Tip over trash can visually
    trashItem.mesh.rotation.z = Math.PI * 0.48;
    trashItem.mesh.position.y = 0.25;

    const lootOptions = [
      { model: '/assets/models/food/FishBone.glb', label: 'Trash Fish Bone', nut: 20, hp: 10 },
      { model: '/assets/models/food/Bone.glb', label: 'Leftover Biryani Bone', nut: 28, hp: 16 },
      { model: '/assets/models/food/ChickenLeg.glb', label: 'Half-Eaten Chicken Leg', nut: 32, hp: 20 },
    ];
    const chosen = lootOptions[Math.floor(Math.random() * lootOptions.length)];
    const m = await this.assets.instantiate(chosen.model, 0.3);
    const sx = trashItem.position.x + (Math.random() - 0.5) * 1.1;
    const sz = trashItem.position.z + 0.9;
    m.scene.position.set(sx, 0.16, sz);
    this.scene.add(m.scene);

    const spawned: WorldItem = {
      id: `trash_loot_${Date.now()}_${Math.random()}`,
      label: chosen.label,
      category: 'food',
      area: trashItem.area,
      mesh: m.scene,
      position: new THREE.Vector3(sx, 0.16, sz),
      homePosition: new THREE.Vector3(sx, 0.16, sz),
      scentColor: 0x9ccc65,
      isFood: true,
      isStealable: false,
      collected: false,
      carriedBy: 'none',
      respawnTimer: 0,
      nutrition: chosen.nut,
      healthBonus: chosen.hp,
    };
    this.items.push(spawned);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x9ccc65, transparent: true, opacity: 0.85 });
    const ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.visible = false;
    this.scene.add(ring);
    this.scentRings.push(ring);

    return { spawnedFood: spawned };
  }

  public spawnThrownBiscuit(fromPos: THREE.Vector3, targetPos: THREE.Vector3): WorldItem {
    const mesh = this.createBiscuitMesh();
    mesh.scale.setScalar(1.3);
    const startPos = new THREE.Vector3(fromPos.x, 1.35, fromPos.z);
    mesh.position.copy(startPos);
    this.scene.add(mesh);

    const dx = targetPos.x - startPos.x;
    const dz = targetPos.z - startPos.z;
    const flightTime = 0.65;
    const vel = new THREE.Vector3(dx / flightTime, 3.8, dz / flightTime);

    const item: WorldItem = {
      id: `thrown_biscuit_${Date.now()}_${Math.random()}`,
      label: 'Tossed Parle Biscuit',
      category: 'biscuit',
      area: 'chai_bandi',
      mesh,
      position: startPos.clone(),
      homePosition: targetPos.clone(),
      scentColor: 0xffd54f,
      isFood: true,
      isStealable: false,
      collected: false,
      carriedBy: 'none',
      thrownVel: vel,
      respawnTimer: 0,
      nutrition: 24,
      healthBonus: 14,
    };
    this.items.push(item);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd54f, transparent: true, opacity: 0.85 });
    const ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.visible = false;
    this.scene.add(ring);
    this.scentRings.push(ring);
    return item;
  }

  public async spawnLootDrop(
    kind: 'bone' | 'biscuit' | 'slipper' | 'chicken',
    x: number,
    z: number,
    area: AreaId
  ): Promise<WorldItem> {
    let mesh: THREE.Object3D;
    let label = 'Dropped Bone';
    let category: ItemCategory = 'food';
    let nut = 22;
    let hp = 14;
    if (kind === 'biscuit') {
      mesh = this.createBiscuitMesh();
      label = 'Dropped Biscuit';
      category = 'biscuit';
      nut = 18;
      hp = 10;
    } else if (kind === 'chicken') {
      const m = await this.assets.instantiate('/assets/models/food/ChickenLeg.glb', 0.34);
      mesh = m.scene;
      label = 'Spilled Tandoori Leg';
      category = 'chicken';
      nut = 42;
      hp = 24;
    } else if (kind === 'slipper') {
      mesh = this.createSlipperMesh(0xe53935);
      label = 'Dropped Chappal';
      category = 'slipper';
      nut = 0;
      hp = 0;
    } else {
      const m = await this.assets.instantiate('/assets/models/food/Bone.glb', 0.3);
      mesh = m.scene;
      label = 'Turf Trophy Bone';
      nut = 30;
      hp = 20;
    }
    const surfY = getWalkableSurfaceY(x, z);
    mesh.position.set(x, surfY + 0.14, z);
    this.scene.add(mesh);
    return this.registerItem({
      id: `loot_${kind}_${Date.now()}_${Math.random()}`,
      label,
      category,
      area,
      mesh,
      pos: new THREE.Vector3(x, surfY + 0.14, z),
      isFood: kind !== 'slipper',
      isStealable: false,
      scentColor: kind === 'slipper' ? 0x4fc3f7 : kind === 'chicken' ? 0xff7043 : 0xffd54f,
      nutrition: nut,
      healthBonus: hp,
    });
  }

  public async spawnRandomDrop(
    kind: 'chicken' | 'parcel' | 'ball',
    x: number,
    z: number,
    area: AreaId
  ): Promise<void> {
    const model =
      kind === 'chicken' ? '/assets/models/food/ChickenLeg.glb' : '/assets/models/food/Bone.glb';
    const m = await this.assets.instantiate(model, 0.34);
    const sy = getWalkableSurfaceY(x, z) + 0.18;
    m.scene.position.set(x, sy, z);
    this.scene.add(m.scene);
    this.registerItem({
      id: `event_food_${Date.now()}`,
      label: kind === 'chicken' ? 'Runaway Chicken Leg' : 'Dropped Biryani Parcel',
      category: kind === 'chicken' ? 'chicken' : 'food',
      area,
      mesh: m.scene,
      pos: new THREE.Vector3(x, sy, z),
      isFood: true,
      isStealable: false,
      scentColor: 0xffb300,
      nutrition: 32,
      healthBonus: 20,
    });
  }

  private registerItem(cfg: {
    id: string;
    label: string;
    category: ItemCategory;
    area: AreaId;
    mesh: THREE.Object3D;
    pos: THREE.Vector3;
    isFood: boolean;
    isStealable: boolean;
    ownerNpcId?: string;
    scentColor: number;
    nutrition: number;
    healthBonus: number;
    dugUp?: boolean;
    raided?: boolean;
  }): WorldItem {
    const item: WorldItem = {
      id: cfg.id,
      label: cfg.label,
      category: cfg.category,
      area: cfg.area,
      mesh: cfg.mesh,
      position: cfg.pos.clone(),
      homePosition: cfg.pos.clone(),
      scentColor: cfg.scentColor,
      isFood: cfg.isFood,
      isStealable: cfg.isStealable,
      ownerNpcId: cfg.ownerNpcId,
      collected: false,
      carriedBy: 'none',
      dugUp: cfg.dugUp,
      raided: cfg.raided,
      respawnTimer: 0,
      nutrition: cfg.nutrition,
      healthBonus: cfg.healthBonus,
    };
    this.items.push(item);

    const ringMat = new THREE.MeshBasicMaterial({
      color: cfg.scentColor,
      transparent: true,
      opacity: 0.85,
    });
    const ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(cfg.pos.x, cfg.pos.y + 0.9, cfg.pos.z);
    ring.visible = false;
    this.scene.add(ring);
    this.scentRings.push(ring);
    return item;
  }

  public findNearestInteractable(pos: THREE.Vector3, maxDist = 2.3): WorldItem | null {
    let best: WorldItem | null = null;
    let bestDist = maxDist;
    for (const item of this.items) {
      if (item.collected || item.carriedBy !== 'none') continue;
      if ((item.category === 'dig_spot' || item.category === 'cache') && item.dugUp) continue;
      if (item.category === 'trashcan' && item.raided) continue;
      const d = distXZ(pos.x, pos.z, item.position.x, item.position.z);
      if (d < bestDist) {
        bestDist = d;
        best = item;
      }
    }
    return best;
  }

  public createCarriedMeshClone(item: WorldItem): THREE.Object3D {
    const clone = item.mesh.clone(true);
    clone.position.set(0, 0, 0);
    clone.rotation.set(0, 0, 0);
    return clone;
  }

  public dropItemAt(item: WorldItem, x: number, z: number): void {
    item.carriedBy = 'none';
    item.collected = false;
    item.position.set(x, getWalkableSurfaceY(x, z) + 0.14, z);
    item.mesh.position.copy(item.position);
    item.mesh.visible = true;
  }

  public consumeItem(item: WorldItem): void {
    item.carriedBy = 'none';
    item.collected = true;
    item.mesh.visible = false;
    if (
      item.category === 'chicken' ||
      item.category === 'biscuit' ||
      item.category === 'golden_platter' ||
      item.category === 'food'
    ) {
      item.respawnTimer = 28;
    }
  }

  public update(dt: number, sniffActive: boolean, timeSec: number): void {
    if (this.storyBeacon.visible) {
      const s = 1 + Math.sin(timeSec * 4) * 0.1;
      this.storyBeacon.scale.set(s, 1, s);
      this.storyBeacon.rotation.y += dt * 0.8;
    }

    for (let i = 0; i < this.items.length; i++) {
      const item = this.items[i];

      if (item.category === 'trashcan' && item.raided && item.respawnTimer > 0) {
        item.respawnTimer -= dt;
        if (item.respawnTimer <= 0) {
          item.raided = false;
          item.mesh.rotation.z = 0;
          item.mesh.position.copy(item.homePosition);
        }
      }

      if (item.collected && item.respawnTimer > 0) {
        item.respawnTimer -= dt;
        if (item.respawnTimer <= 0) {
          item.collected = false;
          item.carriedBy = 'none';
          item.position.copy(item.homePosition);
          item.mesh.position.copy(item.homePosition);
          item.mesh.visible = true;
        }
      }

      if (item.thrownVel) {
        item.position.addScaledVector(item.thrownVel, dt);
        item.thrownVel.y -= 14 * dt;
        item.mesh.rotation.y += dt * 10;
        const floorY = getWalkableSurfaceY(item.position.x, item.position.z) + 0.08;
        if (item.position.y <= floorY) {
          item.position.y = floorY;
          item.thrownVel = undefined;
        }
        item.mesh.position.copy(item.position);
      } else if (!item.collected && item.carriedBy === 'none' && item.category !== 'water') {
        item.position.copy(item.mesh.position);
      }

      const ring = this.scentRings[i];
      if (ring) {
        const show =
          sniffActive &&
          !item.collected &&
          item.carriedBy === 'none' &&
          !item.dugUp &&
          !item.raided &&
          (item.isFood ||
            item.category === 'trashcan' ||
            item.category === 'ball' ||
            item.category === 'cache' ||
            item.category === 'tea_cup' ||
            item.category === 'biscuit_lid' ||
            item.category === 'tiffin' ||
            item.category === 'fish' ||
            item.category === 'slipper' ||
            item.category === 'dig_spot');
        ring.visible = show;
        if (show) {
          ring.position.set(
            item.position.x,
            item.position.y + 0.85 + Math.sin(timeSec * 4 + i) * 0.16,
            item.position.z
          );
          const s = 1 + Math.sin(timeSec * 5 + i) * 0.18;
          ring.scale.setScalar(s);
        }
      }
    }
  }

  private createBiscuitMesh(): THREE.Group {
    const g = new THREE.Group();
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.05, 12),
      new THREE.MeshStandardMaterial({ color: 0xd99b43, roughness: 0.75 })
    );
    g.add(m);
    return g;
  }

  private createSlipperMesh(color: number): THREE.Group {
    const g = new THREE.Group();
    const sole = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.04, 0.34),
      new THREE.MeshStandardMaterial({ color: 0xfafafa, roughness: 0.7 })
    );
    const strap = new THREE.Mesh(
      new THREE.TorusGeometry(0.07, 0.018, 6, 12, Math.PI),
      new THREE.MeshStandardMaterial({ color, roughness: 0.5 })
    );
    strap.position.set(0, 0.02, 0.04);
    strap.rotation.y = Math.PI / 2;
    g.add(sole, strap);
    return g;
  }

  private createBallMesh(color: number, radius: number): THREE.Mesh {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 14, 12),
      new THREE.MeshStandardMaterial({ color, roughness: 0.35 })
    );
    mesh.castShadow = true;
    return mesh;
  }

  private createDigMound(color: number, goldenHint: boolean): THREE.Group {
    const g = new THREE.Group();
    const mound = new THREE.Mesh(
      new THREE.SphereGeometry(0.65, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
      new THREE.MeshStandardMaterial({ color, roughness: 0.95 })
    );
    mound.scale.set(1, 0.45, 1);
    g.add(mound);
    if (goldenHint) {
      const tip = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.08, 0.1),
        new THREE.MeshStandardMaterial({ color: 0xffe082, roughness: 0.4 })
      );
      tip.position.set(0.1, 0.22, 0);
      tip.rotation.z = 0.4;
      g.add(tip);
    }
    return g;
  }
}
