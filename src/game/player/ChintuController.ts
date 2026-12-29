import * as THREE from 'three';
import { COAT_OPTIONS } from '../../data/comedy';
import { DogAnimState, DogCosmetics, DogEmote } from '../../types/game';
import { clamp, lerp, lerpAngle } from '../../utils/math';
import { AssetManager } from '../assets/AssetManager';
import { AudioManager } from '../audio/AudioManager';
import { InputSnapshot } from '../input/InputManager';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { getWalkableSurfaceY } from '../world/ChintupuramWorld';
import { TextureFactory } from '../world/TextureFactory';

export interface CarriedVisual {
  label: string;
  mesh: THREE.Object3D;
}

export class ChintuController {
  public root = new THREE.Group();
  public modelPivot = new THREE.Group();
  public position = new THREE.Vector3(-12, 0.05, 8);
  public velocity = new THREE.Vector3();
  public facingYaw = 0;
  public animState: DogAnimState = 'idle';

  public health = 100;
  public hunger = 80;
  public stamina = 100;
  public isWet = false;
  public isDirty = false;
  public wetTimer = 0;
  public sniffTimer = 0;
  public isSneaking = false;
  public grounded = true;
  public damageFlash = 0;
  public isKnockedOut = false;
  private sleepPoseId: DogCosmetics['sleepPoseId'] = 'curl';
  private raceBoostTimer = 0;

  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<string, THREE.AnimationAction>();
  private currentClipKey = '';
  private bones: {
    head?: THREE.Object3D;
    neck?: THREE.Object3D;
    earL?: THREE.Object3D;
    earR?: THREE.Object3D;
    tail?: THREE.Object3D;
    torso?: THREE.Object3D;
    frontLegL?: THREE.Object3D;
    frontLegR?: THREE.Object3D;
    backLegR?: THREE.Object3D;
  } = {};

  private mouthSocket = new THREE.Group();
  private collarMesh: THREE.Group | null = null;
  private crownMesh: THREE.Object3D | null = null;
  private hatTopiMesh: THREE.Group | null = null;
  private hatFlowerMesh: THREE.Group | null = null;
  private hatOfficerMesh: THREE.Group | null = null;
  private carriedVisual: CarriedVisual | null = null;
  private contactShadow: THREE.Mesh;
  private barkRing: THREE.Mesh;
  private barkRingTimer = 0;

  private verticalVel = 0;
  private knockbackVel = new THREE.Vector3();
  private horizontalSpeed = 0;
  private moveDir = new THREE.Vector3();
  private stepAccum = 0;
  private actionTimer = 0;
  private timedState: DogAnimState | null = null;
  private persistentEmote: DogEmote | null = null;
  private emoteTime = 0;
  private jumpWasAirborne = false;
  private wagBoost = 0;
  private coatMaterials: THREE.MeshStandardMaterial[] = [];
  private markingTimer = 0;

  private assets: AssetManager;
  private audio: AudioManager;

  constructor(assets: AssetManager, audio: AudioManager) {
    this.assets = assets;
    this.audio = audio;
    this.root.add(this.modelPivot);
    this.root.position.copy(this.position);

    this.contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 1.15),
      new THREE.MeshBasicMaterial({
        map: TextureFactory.createContactShadowTexture(),
        transparent: true,
        depthWrite: false,
      })
    );
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.y = 0.02;
    this.root.add(this.contactShadow);

    this.barkRing = new THREE.Mesh(
      new THREE.RingGeometry(0.4, 0.56, 24),
      new THREE.MeshBasicMaterial({
        color: 0xffc82c,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    this.barkRing.rotation.x = -Math.PI / 2;
    this.barkRing.position.y = 0.06;
    this.barkRing.visible = false;
    this.root.add(this.barkRing);
  }

  public async init(cosmetics: DogCosmetics): Promise<void> {
    const loaded = await this.assets.instantiate('/assets/models/animals/ShibaInu.glb', 0.68, {
      castShadow: true,
      receiveShadow: true,
    });

    this.modelPivot.add(loaded.scene);

    loaded.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map((m) => this.cloneTintedMat(m));
        } else if (mesh.material) {
          mesh.material = this.cloneTintedMat(mesh.material);
        }
      }

      const name = obj.name;
      if (name === 'Head') this.bones.head = obj;
      else if (name === 'Neck1') this.bones.neck = obj;
      else if (name === 'Ear1L') this.bones.earL = obj;
      else if (name === 'Ear1R') this.bones.earR = obj;
      else if (name === 'Torso') this.bones.torso = obj;
      else if (name.includes('Tail') && !this.bones.tail) this.bones.tail = obj;
      else if (name === 'FrontUpperLegL') this.bones.frontLegL = obj;
      else if (name === 'FrontUpperLegR') this.bones.frontLegR = obj;
      else if (name === 'BackUpperLegR') this.bones.backLegR = obj;
    });

    if (this.bones.head) {
      this.mouthSocket.position.set(0, 0.01, 0.015);
      this.bones.head.add(this.mouthSocket);
    } else {
      this.mouthSocket.position.set(0, 0.45, 0.48);
      this.modelPivot.add(this.mouthSocket);
    }

    this.buildAccessories();
    await this.loadCrownAccessory();
    this.applyCosmetics(cosmetics);

    if (loaded.animations.length > 0) {
      this.mixer = new THREE.AnimationMixer(loaded.scene);
      for (const clip of loaded.animations) {
        const short = clip.name.includes('|') ? clip.name.split('|')[1] : clip.name;
        const action = this.mixer.clipAction(clip);
        this.actions.set(short, action);
      }
      this.playClip('Idle', 0.1, 1.0);
    }
  }

  private cloneTintedMat(mat: THREE.Material): THREE.Material {
    const cloned = mat.clone();
    if ((cloned as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
      const std = cloned as THREE.MeshStandardMaterial;
      std.roughness = Math.max(0.6, std.roughness);
      const hsl = { h: 0, s: 0, l: 0 };
      std.color.getHSL(hsl);
      if (hsl.l > 0.15) {
        this.coatMaterials.push(std);
      }
    }
    return cloned;
  }

  private buildAccessories(): void {
    this.collarMesh = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.022, 8, 18),
      new THREE.MeshStandardMaterial({ color: 0xd32f2f, roughness: 0.5 })
    );
    ring.rotation.x = Math.PI * 0.42;
    const tag = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.028, 0.01, 10),
      new THREE.MeshStandardMaterial({ color: 0xffd54f, metalness: 0.5, roughness: 0.3 })
    );
    tag.position.set(0, -0.07, 0.09);
    tag.rotation.x = Math.PI * 0.5;
    this.collarMesh.add(ring, tag);
    this.collarMesh.position.set(0, 0.44, 0.18);
    this.modelPivot.add(this.collarMesh);
  }

  private async loadCrownAccessory(): Promise<void> {
    const crown = await this.assets.instantiate('/assets/models/props/Crown.glb', 0.18, {
      castShadow: false,
      receiveShadow: false,
    });
    this.crownMesh = crown.scene;
    this.crownMesh.position.set(0, 0.72, 0.25);
    this.modelPivot.add(this.crownMesh);

    // Unlockable goofy comedic Hats!
    const topi = new THREE.Group();
    const capDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.115, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
      new THREE.MeshStandardMaterial({ color: 0x1976d2, roughness: 0.65 })
    );
    const capBrim = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.02, 0.12),
      new THREE.MeshStandardMaterial({ color: 0xffc107, roughness: 0.6 })
    );
    capBrim.position.set(0, 0.01, 0.1);
    topi.add(capDome, capBrim);
    topi.position.set(0, 0.65, 0.26);
    this.hatTopiMesh = topi;
    this.modelPivot.add(topi);

    const garland = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const pet = new THREE.Mesh(
        new THREE.SphereGeometry(0.036, 6, 6),
        new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0xffca28 : 0xff7043, roughness: 0.5 })
      );
      pet.position.set(Math.cos(a) * 0.095, 0, Math.sin(a) * 0.095);
      garland.add(pet);
    }
    garland.position.set(0, 0.66, 0.25);
    this.hatFlowerMesh = garland;
    this.modelPivot.add(garland);

    const offHat = new THREE.Group();
    const offBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.1, 0.06, 12),
      new THREE.MeshStandardMaterial({ color: 0x5d4037, roughness: 0.55 })
    );
    const badge = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.04, 0.02),
      new THREE.MeshStandardMaterial({ color: 0xffd54f, metalness: 0.7, roughness: 0.25 })
    );
    badge.position.set(0, 0.02, 0.105);
    offHat.add(offBase, badge);
    offHat.position.set(0, 0.67, 0.26);
    this.hatOfficerMesh = offHat;
    this.modelPivot.add(offHat);
  }

  public applyCosmetics(cosmetics: DogCosmetics): void {
    this.sleepPoseId = cosmetics.sleepPoseId ?? 'curl';
    const coatDef = COAT_OPTIONS.find((c) => c.id === cosmetics.coatId) ?? COAT_OPTIONS[0];
    const targetColor = new THREE.Color(coatDef.bodyHex);
    const bellyColor = new THREE.Color(coatDef.bellyHex);
    for (const mat of this.coatMaterials) {
      const hsl = { h: 0, s: 0, l: 0 };
      mat.color.getHSL(hsl);
      if (hsl.l > 0.74) {
        mat.color.copy(bellyColor);
      } else {
        mat.color.copy(targetColor);
      }
      if (this.isDirty) {
        mat.color.lerp(new THREE.Color('#4e342e'), 0.48);
      }
    }

    if (this.collarMesh) {
      const visibleCollar = cosmetics.collarId !== 'none';
      this.collarMesh.visible = visibleCollar;
      const ring = this.collarMesh.children[0] as THREE.Mesh | undefined;
      if (ring && (ring.material as THREE.MeshStandardMaterial).color) {
        const hex =
          cosmetics.collarId === 'turmeric_bandana'
            ? '#f2a900'
            : cosmetics.collarId === 'chai_tag'
            ? '#d4af37'
            : cosmetics.collarId === 'royal_crown'
            ? '#ff8f00'
            : '#d32f2f';
        (ring.material as THREE.MeshStandardMaterial).color.set(hex);
      }
    }

    if (this.crownMesh) {
      this.crownMesh.visible = cosmetics.collarId === 'royal_crown';
    }
    if (this.hatTopiMesh) {
      this.hatTopiMesh.visible = cosmetics.hatId === 'topi_cap';
    }
    if (this.hatFlowerMesh) {
      this.hatFlowerMesh.visible = cosmetics.hatId === 'flower_garland';
    }
    if (this.hatOfficerMesh) {
      this.hatOfficerMesh.visible = cosmetics.hatId === 'officer_hat';
    }
  }

  public setCarriedItem(label: string | null, mesh?: THREE.Object3D): void {
    if (this.carriedVisual) {
      this.mouthSocket.remove(this.carriedVisual.mesh);
      this.carriedVisual = null;
    }
    if (label && mesh) {
      mesh.scale.setScalar(0.0055);
      if (!this.bones.head) {
        mesh.scale.setScalar(0.55);
      }
      mesh.position.set(0, 0, 0.001);
      mesh.rotation.set(0, Math.PI * 0.5, 0);
      this.mouthSocket.add(mesh);
      this.carriedVisual = { label, mesh };
    }
  }

  public takeDamage(amount: number, fromPos?: THREE.Vector3): boolean {
    if (this.isKnockedOut || this.damageFlash > 0.2) return false;
    this.health = clamp(this.health - amount, 0, 100);
    this.damageFlash = 0.8;
    this.persistentEmote = null;
    this.timedState = 'startled';
    this.actionTimer = 0.45;
    this.verticalVel = 3.8;
    this.audio.playHurt();

    if (fromPos) {
      const dx = this.position.x - fromPos.x;
      const dz = this.position.z - fromPos.z;
      const d = Math.max(0.1, Math.hypot(dx, dz));
      this.knockbackVel.set((dx / d) * 9, 0, (dz / d) * 9);
    }

    if (this.health <= 0) {
      this.isKnockedOut = true;
      this.persistentEmote = 'sleep';
      return true;
    }
    return false;
  }

  public triggerBark(doubleBurst = false): void {
    this.persistentEmote = null;
    this.timedState = 'bark';
    this.actionTimer = 0.36;
    this.wagBoost = 1.5;
    this.barkRingTimer = 0.38;
    this.barkRing.visible = true;
    this.barkRing.scale.setScalar(1);
    this.knockbackVel.add(new THREE.Vector3(Math.sin(this.facingYaw) * 2.1, 0, Math.cos(this.facingYaw) * 2.1));
    this.audio.playBark(1.0, 0.9, doubleBurst);
    this.playClip('Attack', 0.05, 2.0);
  }

  public triggerPlay(): void {
    this.persistentEmote = null;
    this.timedState = 'play';
    this.actionTimer = 0.7;
    this.wagBoost = 2.8;
    this.knockbackVel.set(
      Math.sin(this.facingYaw) * 5.2,
      0,
      Math.cos(this.facingYaw) * 5.2
    );
    this.audio.playPlayfulYip();
    this.playClip('Idle_2', 0.08, 1.8);
  }

  public triggerStartleHop(fromPos?: THREE.Vector3): void {
    this.persistentEmote = null;
    this.timedState = 'startled';
    this.actionTimer = 0.55;
    this.damageFlash = 0.45;
    this.verticalVel = 3.2;
    this.audio.playWhine();
    if (fromPos) {
      const dx = this.position.x - fromPos.x;
      const dz = this.position.z - fromPos.z;
      const d = Math.max(0.1, Math.hypot(dx, dz));
      this.knockbackVel.set((dx / d) * 6.5, 0, (dz / d) * 6.5);
    }
  }

  public triggerRaceBoost(): void {
    this.raceBoostTimer = 2.2;
    this.stamina = Math.max(this.stamina, 90);
    this.wagBoost = 2.0;
  }

  public setDirty(dirty: boolean, cosmetics: DogCosmetics): void {
    if (this.isDirty === dirty) return;
    this.isDirty = dirty;
    this.applyCosmetics(cosmetics);
  }

  public triggerMark(): void {
    this.persistentEmote = null;
    this.markingTimer = 1.1;
    this.timedState = 'wag';
    this.actionTimer = 1.1;
    this.audio.playSplash();
  }

  public triggerHowl(): void {
    this.persistentEmote = null;
    this.timedState = 'howl';
    this.actionTimer = 1.2;
    this.audio.playHowl();
    this.playClip('Idle_2', 0.1, 0.8);
  }

  public triggerSniff(): void {
    this.persistentEmote = null;
    this.sniffTimer = 4.5;
    this.timedState = 'sniff';
    this.actionTimer = 0.9;
    this.playClip('Idle_2_HeadLow', 0.1, 1.3);
  }

  public triggerWag(): void {
    this.wagBoost = 2.5;
    if (!this.timedState && this.horizontalSpeed < 0.3) {
      this.timedState = 'wag';
      this.actionTimer = 1.4;
    }
  }

  public triggerEmote(emote: DogEmote): void {
    if (emote === 'sleep' || emote === 'sit') {
      this.persistentEmote = this.persistentEmote === emote ? null : emote;
      this.timedState = null;
      return;
    }
    this.persistentEmote = null;
    this.emoteTime = 0;
    if (emote === 'beg') {
      this.timedState = 'beg';
      this.actionTimer = 2.2;
      this.audio.playWhine();
    } else if (emote === 'play') {
      this.triggerPlay();
    } else if (emote === 'roll') {
      this.timedState = 'roll';
      this.actionTimer = 1.4;
    } else if (emote === 'scratch') {
      this.timedState = 'scratch';
      this.actionTimer = 1.8;
    } else if (emote === 'shake') {
      this.timedState = 'shake';
      this.actionTimer = 1.1;
      this.isWet = false;
      this.wetTimer = 0;
      this.audio.playSplash();
    } else if (emote === 'dig') {
      this.timedState = 'dig';
      this.actionTimer = 1.2;
      this.audio.playImpact('wood', 0.45);
    }
  }

  public setWet(): void {
    this.isWet = true;
    this.wetTimer = 16;
  }

  public feed(hungerGain = 28, healthGain = 14): void {
    this.hunger = clamp(this.hunger + hungerGain, 0, 100);
    this.health = clamp(this.health + healthGain, 0, 100);
    this.stamina = clamp(this.stamina + 30, 0, 100);
    this.wagBoost = 2.5;
    this.audio.playEat();
  }

  public updateMenu(dt: number): void {
    this.mixer?.update(dt);
    this.emoteTime += dt;
    this.playClip('Idle_2', 0.25, 1.0);
    this.applyProceduralBones(dt, 'wag');
  }

  public update(
    dt: number,
    input: InputSnapshot,
    cameraYaw: number,
    physics: PhysicsWorld
  ): { speed: number; moved: boolean } {
    this.emoteTime += dt;
    this.wagBoost = Math.max(0, this.wagBoost - dt);
    this.sniffTimer = Math.max(0, this.sniffTimer - dt);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 1.4);
    this.markingTimer = Math.max(0, this.markingTimer - dt);

    if (this.barkRingTimer > 0) {
      this.barkRingTimer = Math.max(0, this.barkRingTimer - dt);
      const p = 1 - this.barkRingTimer / 0.38;
      this.barkRing.scale.setScalar(1 + p * 4.5);
      (this.barkRing.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.72;
      if (this.barkRingTimer === 0) this.barkRing.visible = false;
    }

    if (this.wetTimer > 0) {
      this.wetTimer -= dt;
      if (this.wetTimer <= 0) this.isWet = false;
    }

    // Survival hunger & gentle nap healing
    this.hunger = clamp(this.hunger - dt * 0.28, 0, 100);
    if (this.hunger <= 0 && !this.isKnockedOut) {
      this.health = clamp(this.health - dt * 1.2, 1, 100);
    } else if (this.persistentEmote === 'sleep' && !this.isKnockedOut) {
      this.health = clamp(this.health + dt * 4.5, 0, 100);
    }

    if (this.isKnockedOut) {
      this.driveAnimation(dt);
      return { speed: 0, moved: false };
    }

    if (input.emotePressed) {
      this.triggerEmote(input.emotePressed);
    }

    const hasMoveInput = Math.abs(input.moveX) > 0.05 || Math.abs(input.moveZ) > 0.05;
    if (hasMoveInput && this.persistentEmote === 'sleep') {
      this.persistentEmote = null;
    }

    this.isSneaking = input.sneak;

    const forwardX = -Math.sin(cameraYaw);
    const forwardZ = -Math.cos(cameraYaw);
    const rightX = Math.cos(cameraYaw);
    const rightZ = -Math.sin(cameraYaw);

    const wishX = rightX * input.moveX + forwardX * -input.moveZ;
    const wishZ = rightZ * input.moveX + forwardZ * -input.moveZ;
    const wishLen = Math.hypot(wishX, wishZ);

    let targetSpeed = 0;
    const canSprint = input.sprint && this.stamina > 3 && !this.isSneaking;
    if (wishLen > 0.05) {
      this.moveDir.set(wishX / wishLen, 0, wishZ / wishLen);
      if (this.isSneaking) {
        targetSpeed = 2.8;
      } else if (canSprint) {
        targetSpeed = 11.2;
        this.stamina = clamp(this.stamina - dt * 20, 0, 100);
      } else if (wishLen < 0.55) {
        targetSpeed = 3.6;
      } else {
        targetSpeed = 7.0;
      }
    }

    if (!canSprint) {
      const regenRate = this.persistentEmote === 'sleep' ? 30 : hasMoveInput ? 11 : 22;
      this.stamina = clamp(this.stamina + dt * regenRate, 0, 100);
    }

    const accel = hasMoveInput ? 15 : 11;
    this.horizontalSpeed = lerp(this.horizontalSpeed, targetSpeed, 1 - Math.exp(-dt * accel));

    if (hasMoveInput && wishLen > 0.05) {
      const targetYaw = Math.atan2(this.moveDir.x, this.moveDir.z);
      this.facingYaw = lerpAngle(this.facingYaw, targetYaw, 1 - Math.exp(-dt * 12));
    }

    if (input.jumpPressed && this.grounded) {
      this.persistentEmote = null;
      this.timedState = null;
      this.verticalVel = 8.1;
      this.grounded = false;
      this.audio.playJump();
    }

    this.verticalVel = Math.max(-24, this.verticalVel - 21 * dt);
    this.knockbackVel.multiplyScalar(Math.exp(-dt * 7));

    const desiredDelta = new THREE.Vector3(
      (this.moveDir.x * this.horizontalSpeed + this.knockbackVel.x) * dt,
      this.verticalVel * dt,
      (this.moveDir.z * this.horizontalSpeed + this.knockbackVel.z) * dt
    );

    const movedRes = physics.movePlayer(desiredDelta);
    const surfY = getWalkableSurfaceY(movedRes.newPos.x, movedRes.newPos.z);
    this.position.copy(movedRes.newPos);
    if (this.position.y < surfY) {
      this.position.y = surfY;
    }
    const wasGrounded = this.grounded;
    this.grounded = movedRes.grounded || this.position.y <= surfY + 0.03;

    if (this.grounded && this.verticalVel < 0) {
      this.verticalVel = -0.5;
    }

    if (!wasGrounded && this.grounded && this.jumpWasAirborne) {
      this.jumpWasAirborne = false;
      this.timedState = 'land';
      this.actionTimer = 0.22;
      this.audio.playFootstep(this.isWet, true);
    } else if (!this.grounded && this.verticalVel > 0.5) {
      this.jumpWasAirborne = true;
    }

    this.position.x = clamp(this.position.x, -68, 68);
    this.position.z = clamp(this.position.z, -68, 68);

    this.root.position.copy(this.position);
    this.modelPivot.rotation.y = this.facingYaw;
    this.contactShadow.scale.setScalar(
      clamp(1 - Math.max(0, this.position.y - surfY) * 0.22, 0.45, 1)
    );

    if (this.actionTimer > 0) {
      this.actionTimer -= dt;
      if (this.actionTimer <= 0) {
        this.timedState = null;
      }
    }

    this.animState = this.resolveAnimState();
    this.driveAnimation(dt);

    if (this.grounded && this.horizontalSpeed > 0.8) {
      this.stepAccum += this.horizontalSpeed * dt;
      const stride = this.horizontalSpeed > 8 ? 1.55 : 1.25;
      if (this.stepAccum >= stride) {
        this.stepAccum = 0;
        this.audio.playFootstep(this.isWet, this.horizontalSpeed > 8);
      }
    }

    return { speed: this.horizontalSpeed, moved: hasMoveInput };
  }

  private resolveAnimState(): DogAnimState {
    if (this.persistentEmote === 'sleep') return 'sleep';
    if (this.persistentEmote === 'sit') return 'sit';
    if (!this.grounded && this.verticalVel > -8) return 'jump';
    if (this.timedState) return this.timedState;
    if (this.isSneaking && this.horizontalSpeed > 0.4) return 'sneak';
    if (this.carriedVisual && this.horizontalSpeed < 8.5 && this.horizontalSpeed > 0.4) return 'carry';
    if (this.horizontalSpeed > 8.8) return 'sprint';
    if (this.horizontalSpeed > 5.4) return 'run';
    if (this.horizontalSpeed > 3.1) return 'trot';
    if (this.horizontalSpeed > 0.45) return 'walk';
    if (this.sniffTimer > 0) return 'sniff';
    if (this.wagBoost > 0.1) return 'wag';
    return 'idle';
  }

  private driveAnimation(dt: number): void {
    switch (this.animState) {
      case 'sprint':
        this.playClip('Gallop', 0.1, this.raceBoostTimer > 0 ? 1.75 : 1.45);
        break;
      case 'run':
        this.playClip('Gallop', 0.12, 1.05);
        break;
      case 'trot':
        this.playClip('Walk', 0.12, 1.65);
        break;
      case 'walk':
      case 'carry':
        this.playClip('Walk', 0.14, 1.15);
        break;
      case 'sneak':
        this.playClip('Walk', 0.15, 0.72);
        break;
      case 'jump':
        this.playClip('Gallop_Jump', 0.08, 1.0);
        break;
      case 'land':
        this.playClip('Jump_ToIdle', 0.06, 1.5);
        break;
      case 'bark':
        this.playClip('Attack', 0.06, 1.8);
        break;
      case 'sniff':
      case 'dig':
        this.playClip('Idle_2_HeadLow', 0.12, this.animState === 'dig' ? 2.4 : 1.2);
        break;
      case 'sleep':
      case 'roll':
        this.playClip('Death', 0.2, 0.6);
        break;
      case 'startled':
        this.playClip('Idle_HitReact_Left', 0.05, 1.4);
        break;
      case 'beg':
      case 'sit':
      case 'play':
      case 'scratch':
      case 'wag':
      case 'howl':
      case 'shake':
        this.playClip('Idle_2', 0.14, 1.1);
        break;
      default:
        this.playClip('Idle', 0.2, 1.0);
        break;
    }

    this.mixer?.update(dt);
    this.applyProceduralBones(dt, this.animState);
  }

  private applyProceduralBones(dt: number, state: DogAnimState): void {
    this.raceBoostTimer = Math.max(0, this.raceBoostTimer - dt);
    this.modelPivot.rotation.z = 0;
    this.modelPivot.rotation.x = 0;
    this.modelPivot.scale.set(1, 1, 1);

    const t = this.emoteTime;

    if (this.markingTimer > 0) {
      this.modelPivot.rotation.z = -0.32;
      if (this.bones.backLegR) this.bones.backLegR.rotation.z += 0.9;
    } else if (state === 'sneak') {
      this.modelPivot.scale.set(1.04, 0.76, 1.04);
      if (this.bones.head) this.bones.head.rotation.x += 0.25;
    } else if (state === 'land') {
      this.modelPivot.scale.set(1.12, 0.82, 1.08);
    } else if (state === 'howl') {
      if (this.bones.neck) this.bones.neck.rotation.x -= 0.55;
      if (this.bones.head) this.bones.head.rotation.x -= 0.45;
    } else if (state === 'bark') {
      if (this.bones.head) this.bones.head.rotation.x -= Math.sin(t * 26) * 0.25;
    } else if (state === 'sit') {
      this.modelPivot.rotation.x = -0.26;
      this.modelPivot.position.y = -0.02;
      if (this.bones.head) this.bones.head.rotation.x += 0.22;
    } else if (state === 'play') {
      this.modelPivot.rotation.x = 0.28;
      this.modelPivot.position.y = 0.02;
      if (this.bones.frontLegL) this.bones.frontLegL.rotation.x -= 0.35;
      if (this.bones.frontLegR) this.bones.frontLegR.rotation.x -= 0.35;
    } else if (state === 'beg') {
      this.modelPivot.rotation.x = -0.48;
      this.modelPivot.position.y = 0.08;
      if (this.bones.frontLegL) this.bones.frontLegL.rotation.x += Math.sin(t * 12) * 0.4;
      if (this.bones.frontLegR) this.bones.frontLegR.rotation.x -= Math.sin(t * 12) * 0.4;
    } else if (state === 'roll') {
      this.modelPivot.rotation.z = t * Math.PI * 2.8;
      this.modelPivot.position.y = 0.22;
    } else if (state === 'shake') {
      this.modelPivot.rotation.z = Math.sin(t * 34) * 0.34;
      if (this.bones.head) this.bones.head.rotation.z += Math.sin(t * 36) * 0.45;
    } else if (state === 'scratch') {
      this.modelPivot.rotation.z = 0.22;
      if (this.bones.head) this.bones.head.rotation.z -= 0.35 + Math.sin(t * 18) * 0.2;
    } else if (state === 'dig') {
      this.modelPivot.rotation.x = 0.22;
      if (this.bones.frontLegL) this.bones.frontLegL.rotation.x += Math.sin(t * 22) * 0.65;
      if (this.bones.frontLegR) this.bones.frontLegR.rotation.x -= Math.sin(t * 22) * 0.65;
    } else if (state === 'sniff') {
      if (this.bones.head) {
        this.bones.head.rotation.y += Math.sin(t * 14) * 0.22;
        this.bones.head.rotation.x += 0.25;
      }
    } else if (state === 'sleep') {
      if (this.sleepPoseId === 'belly_up') {
        this.modelPivot.rotation.z = Math.PI;
        this.modelPivot.position.y = 0.22;
      } else if (this.sleepPoseId === 'king_stretch') {
        this.modelPivot.scale.set(1.16, 0.72, 1.16);
        this.modelPivot.position.y = -0.04;
      } else {
        this.modelPivot.position.y = -0.05;
        this.modelPivot.scale.set(1.06, 0.85, 0.96);
      }
    } else {
      this.modelPivot.position.y = 0;
    }

    if (state !== 'beg' && state !== 'roll' && state !== 'sleep' && state !== 'sit' && state !== 'play') {
      this.modelPivot.position.y = 0;
    }

    const wagFreq = state === 'wag' || state === 'beg' ? 16 : state === 'sprint' ? 14 : 7;
    const wagAmp = state === 'sleep' ? 0.02 : state === 'wag' || this.wagBoost > 0.1 ? 0.55 : 0.22;
    if (this.bones.tail) {
      this.bones.tail.rotation.y += Math.sin(t * wagFreq) * wagAmp;
    }
    if (this.bones.earL && this.bones.earR) {
      const flop = state === 'bark' || state === 'sniff' ? 0.25 : 0.18;
      this.bones.earL.rotation.z += flop + Math.sin(t * 8) * 0.06;
      this.bones.earR.rotation.z -= flop + Math.sin(t * 8) * 0.06;
    }
  }

  private playClip(key: string, fade = 0.15, speed = 1.0): void {
    const next = this.actions.get(key) ?? this.actions.get('Idle');
    if (!next) return;
    next.setEffectiveTimeScale(speed);
    if (this.currentClipKey === key) return;

    const prev = this.actions.get(this.currentClipKey);
    if (key === 'Death' || key === 'Jump_ToIdle') {
      next.setLoop(THREE.LoopOnce, 1);
      next.clampWhenFinished = true;
    } else {
      next.setLoop(THREE.LoopRepeat, Infinity);
    }
    next.reset().play();
    if (prev && prev !== next) {
      prev.crossFadeTo(next, fade, false);
    }
    this.currentClipKey = key;
  }
}
