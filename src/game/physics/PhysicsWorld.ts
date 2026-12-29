import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';

export interface DynamicPropBody {
  id: string;
  mesh: THREE.Object3D;
  body: RAPIER.RigidBody;
  kind: 'bucket' | 'bottle' | 'box' | 'chair' | 'ball' | 'trashcan' | 'slipper' | 'basket' | 'produce';
  knockedOver: boolean;
  initialY: number;
  onKnockOver?: () => void;
}

export interface StaticBoxBound {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export class PhysicsWorld {
  public world!: RAPIER.World;
  private controller!: RAPIER.KinematicCharacterController;
  public playerBody!: RAPIER.RigidBody;
  private playerCollider!: RAPIER.Collider;
  public dynamicProps: DynamicPropBody[] = [];
  public staticBounds: StaticBoxBound[] = [];
  private kinematicVehicles = new Map<
    RAPIER.RigidBody,
    { x: number; y: number; z: number; hx: number; hy: number; hz: number; yaw: number }
  >();
  private initialized = false;

  public async init(startPos: THREE.Vector3): Promise<void> {
    await RAPIER.init();
    this.world = new RAPIER.World({ x: 0, y: -22.0, z: 0 });

    // Ground collider (covers whole Chintupuram + perimeter safety)
    const groundDesc = RAPIER.ColliderDesc.cuboid(120, 0.5, 120).setTranslation(0, -0.5, 0);
    groundDesc.setFriction(0.9);
    this.world.createCollider(groundDesc);

    // Chintu kinematic character body + capsule
    const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
      startPos.x,
      startPos.y,
      startPos.z
    );
    this.playerBody = this.world.createRigidBody(bodyDesc);
    const colliderDesc = RAPIER.ColliderDesc.capsule(0.18, 0.28).setTranslation(0, 0.46, 0);
    this.playerCollider = this.world.createCollider(colliderDesc, this.playerBody);

    this.controller = this.world.createCharacterController(0.03);
    this.controller.enableAutostep(0.34, 0.2, true);
    this.controller.enableSnapToGround(0.3);
    this.controller.setMaxSlopeClimbAngle((48 * Math.PI) / 180);
    this.initialized = true;
  }

  public addStaticBox(
    cx: number,
    cy: number,
    cz: number,
    hx: number,
    hy: number,
    hz: number,
    includeCamBounds = true
  ): void {
    if (!this.initialized) return;
    const desc = RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(cx, cy, cz);
    this.world.createCollider(desc);
    if (includeCamBounds) {
      this.staticBounds.push({
        minX: cx - hx,
        maxX: cx + hx,
        minY: cy - hy,
        maxY: cy + hy,
        minZ: cz - hz,
        maxZ: cz + hz,
      });
    }
  }

  public addKinematicBox(
    cx: number,
    cy: number,
    cz: number,
    hx: number,
    hy: number,
    hz: number
  ): RAPIER.RigidBody | null {
    if (!this.initialized) return null;
    const rbDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(cx, cy, cz);
    const body = this.world.createRigidBody(rbDesc);
    const colDesc = RAPIER.ColliderDesc.cuboid(hx, hy, hz).setFriction(0.7);
    this.world.createCollider(colDesc, body);
    this.kinematicVehicles.set(body, { x: cx, y: cy, z: cz, hx, hy, hz, yaw: 0 });
    return body;
  }

  public updateKinematicBox(
    body: RAPIER.RigidBody | null,
    x: number,
    y: number,
    z: number,
    yaw: number
  ): void {
    if (!body || !this.initialized) return;
    body.setNextKinematicTranslation({ x, y, z });
    const half = yaw * 0.5;
    body.setNextKinematicRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) });
    const entry = this.kinematicVehicles.get(body);
    if (entry) {
      entry.x = x;
      entry.y = y;
      entry.z = z;
      entry.yaw = yaw;
    }
  }

  public addDynamicProp(params: {
    id: string;
    mesh: THREE.Object3D;
    x: number;
    y: number;
    z: number;
    hx: number;
    hy: number;
    hz: number;
    mass: number;
    restitution?: number;
    kind: DynamicPropBody['kind'];
    sphereRadius?: number;
    onKnockOver?: () => void;
  }): DynamicPropBody {
    const rbDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(params.x, params.y, params.z)
      .setLinearDamping(1.1)
      .setAngularDamping(1.3);
    const body = this.world.createRigidBody(rbDesc);

    const colDesc = params.sphereRadius
      ? RAPIER.ColliderDesc.ball(params.sphereRadius)
      : RAPIER.ColliderDesc.cuboid(params.hx, params.hy, params.hz);

    colDesc
      .setMass(params.mass)
      .setRestitution(params.restitution ?? 0.35)
      .setFriction(0.65);

    this.world.createCollider(colDesc, body);

    const entry: DynamicPropBody = {
      id: params.id,
      mesh: params.mesh,
      body,
      kind: params.kind,
      knockedOver: false,
      initialY: params.y,
      onKnockOver: params.onKnockOver,
    };
    this.dynamicProps.push(entry);
    return entry;
  }

  public movePlayer(desiredDelta: THREE.Vector3): {
    newPos: THREE.Vector3;
    grounded: boolean;
  } {
    if (!this.initialized) {
      return { newPos: new THREE.Vector3(), grounded: true };
    }
    const cur = this.playerBody.translation();

    // Only collide character controller against FIXED static terrain/buildings so dynamic balls/buckets
    // or moving vehicles never eject or teleport Chintu across the map!
    this.controller.computeColliderMovement(
      this.playerCollider,
      desiredDelta,
      RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC | RAPIER.QueryFilterFlags.EXCLUDE_KINEMATIC
    );
    const raw = this.controller.computedMovement();

    let cx = Number.isFinite(raw.x) ? raw.x : desiredDelta.x;
    let cy = Number.isFinite(raw.y) ? raw.y : desiredDelta.y;
    let cz = Number.isFinite(raw.z) ? raw.z : desiredDelta.z;

    // Anti-teleport velocity guard: prevent Rapier depenetration spikes from ever snapping Chintu far away
    const maxHorizStep = Math.hypot(desiredDelta.x, desiredDelta.z) + 0.35;
    const rawHoriz = Math.hypot(cx, cz);
    if (rawHoriz > maxHorizStep && rawHoriz > 0.001) {
      const scale = maxHorizStep / rawHoriz;
      cx *= scale;
      cz *= scale;
    }
    const maxVertStep = Math.max(0.45, Math.abs(desiredDelta.y) + 0.35);
    if (Math.abs(cy) > maxVertStep) {
      cy = Math.sign(cy) * maxVertStep;
    }

    const resolved = new THREE.Vector3(cur.x + cx, Math.max(0, cur.y + cy), cur.z + cz);

    // Smooth bounded separation from moving kinematic vehicles (never deep-warp!)
    for (const v of this.kinematicVehicles.values()) {
      if (resolved.y > v.y + v.hy + 0.15) continue;
      const dx = resolved.x - v.x;
      const dz = resolved.z - v.z;
      const cos = Math.cos(v.yaw);
      const sin = Math.sin(v.yaw);
      // Right-handed Y-up inverse transform: local = rotY(-yaw) * world
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      const pad = 0.28;
      const bx = v.hx + pad;
      const bz = v.hz + pad;
      if (Math.abs(lx) < bx && Math.abs(lz) < bz) {
        const pushX = bx - Math.abs(lx);
        const pushZ = bz - Math.abs(lz);
        let plx = 0;
        let plz = 0;
        if (pushX < pushZ) {
          plx = Math.sign(lx || 1) * Math.min(0.42, pushX);
        } else {
          plz = Math.sign(lz || 1) * Math.min(0.42, pushZ);
        }
        // Right-handed Y-up forward transform: world = rotY(+yaw) * local
        resolved.x += plx * cos + plz * sin;
        resolved.z += -plx * sin + plz * cos;
      }
    }

    // Keep kinematic playerBody authoritative immediately every render frame (prevents >60Hz rubber-band!)
    this.playerBody.setTranslation({ x: resolved.x, y: resolved.y, z: resolved.z }, true);
    return {
      newPos: resolved,
      grounded: this.controller.computedGrounded(),
    };
  }

  public teleportPlayer(pos: THREE.Vector3): void {
    if (!this.initialized) return;
    this.resolveStaticOverlap(pos);
    this.playerBody.setTranslation({ x: pos.x, y: pos.y, z: pos.z }, true);
  }

  public resolveStaticOverlap(pos: THREE.Vector3, margin = 0.45): void {
    for (const b of this.staticBounds) {
      if (pos.y > b.maxY + 0.2) continue;
      const minX = b.minX - margin;
      const maxX = b.maxX + margin;
      const minZ = b.minZ - margin;
      const maxZ = b.maxZ + margin;
      if (pos.x > minX && pos.x < maxX && pos.z > minZ && pos.z < maxZ) {
        const dLeft = pos.x - minX;
        const dRight = maxX - pos.x;
        const dBack = pos.z - minZ;
        const dFront = maxZ - pos.z;
        const minD = Math.min(dLeft, dRight, dBack, dFront);
        if (minD === dLeft) pos.x = minX - 0.1;
        else if (minD === dRight) pos.x = maxX + 0.1;
        else if (minD === dBack) pos.z = minZ - 0.1;
        else pos.z = maxZ + 0.1;
      }
    }
  }

  public pushNearbyProps(
    origin: THREE.Vector3,
    radius: number,
    impulseStrength: number,
    upLift = 2.6,
    onImpact?: (prop: DynamicPropBody) => void
  ): void {
    for (const p of this.dynamicProps) {
      const t = p.body.translation();
      const dx = t.x - origin.x;
      const dz = t.z - origin.z;
      const dist = Math.hypot(dx, dz);
      if (dist < radius && dist > 0.01) {
        const falloff = 1 - dist / radius;
        const nx = dx / dist;
        const nz = dz / dist;
        p.body.wakeUp();
        p.body.applyImpulse(
          {
            x: nx * impulseStrength * falloff,
            y: upLift * falloff,
            z: nz * impulseStrength * falloff,
          },
          true
        );
        p.body.applyTorqueImpulse(
          {
            x: (Math.random() - 0.5) * impulseStrength * 0.45,
            y: (Math.random() - 0.5) * 0.4,
            z: (Math.random() - 0.5) * impulseStrength * 0.45,
          },
          true
        );
        if (!p.knockedOver) {
          p.knockedOver = true;
          p.onKnockOver?.();
        }
        onImpact?.(p);
      }
    }
  }

  public step(playerPos: THREE.Vector3, playerSpeed: number, onImpact?: (prop: DynamicPropBody) => void): void {
    if (!this.initialized) return;
    this.world.step();

    // Player nudge interaction with lightweight props on contact
    if (playerSpeed > 0.6) {
      for (const p of this.dynamicProps) {
        const t = p.body.translation();
        const dx = t.x - playerPos.x;
        const dy = t.y - (playerPos.y + 0.4);
        const dz = t.z - playerPos.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < 0.72 && Math.abs(dy) < 0.9) {
          const d = Math.max(0.1, Math.sqrt(dSq));
          p.body.wakeUp();
          const force = Math.min(4.2, 1.0 + playerSpeed * 0.35);
          p.body.applyImpulse(
            {
              x: (dx / d) * force,
              y: 1.2 + Math.random() * 0.8,
              z: (dz / d) * force,
            },
            true
          );
          p.body.applyTorqueImpulse(
            { x: (Math.random() - 0.5) * 1.4, y: 0.2, z: (Math.random() - 0.5) * 1.4 },
            true
          );
          if (!p.knockedOver) {
            p.knockedOver = true;
            p.onKnockOver?.();
            onImpact?.(p);
          }
        }
      }
    }

    // Sync Three.js meshes
    for (const p of this.dynamicProps) {
      if (p.body.isSleeping()) continue;
      const t = p.body.translation();
      const r = p.body.rotation();
      p.mesh.position.set(t.x, t.y, t.z);
      p.mesh.quaternion.set(r.x, r.y, r.z, r.w);

      // Check tilt for knock-over state
      if (!p.knockedOver) {
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(p.mesh.quaternion);
        if (up.y < 0.62) {
          p.knockedOver = true;
          p.onKnockOver?.();
          onImpact?.(p);
        }
      }
    }
  }
}
