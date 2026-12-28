import * as THREE from 'three';
import { clamp, lerp } from '../../utils/math';
import { StaticBoxBound } from '../physics/PhysicsWorld';

export class ThirdPersonCamera {
  public yaw = Math.PI * 0.12;
  public pitch = 0.3;
  public distance = 5.4;
  private currentPos = new THREE.Vector3(0, 3, 6);
  private currentLookAt = new THREE.Vector3(0, 0.7, 0);
  private shakeTime = 0;
  private shakeStrength = 0;
  private menuAngle = 0;
  private cutCamPos = new THREE.Vector3();
  private cutLookAt = new THREE.Vector3();
  private isCutscene = false;
  private _focus = new THREE.Vector3();
  private _desired = new THREE.Vector3();
  private _dir = new THREE.Vector3();
  private _menuDesired = new THREE.Vector3();

  public triggerShake(strength: number, duration = 0.25): void {
    this.shakeStrength = Math.max(this.shakeStrength, strength);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  public updateStoryShot(
    camera: THREE.PerspectiveCamera,
    camPos: THREE.Vector3,
    lookAt: THREE.Vector3,
    dt: number
  ): void {
    const blend = 1 - Math.exp(-dt * (this.isCutscene ? 3.8 : 5.5));
    if (!this.isCutscene) {
      this.cutCamPos.copy(camera.position);
      this.cutLookAt.copy(this.currentLookAt);
      this.isCutscene = true;
    }
    this.cutCamPos.lerp(camPos, blend);
    this.cutLookAt.lerp(lookAt, blend);
    camera.position.copy(this.cutCamPos);
    camera.lookAt(this.cutLookAt);
  }

  public endStoryShot(): void {
    if (this.isCutscene) {
      this.currentPos.copy(this.cutCamPos);
      this.currentLookAt.copy(this.cutLookAt);
      this.isCutscene = false;
    }
  }

  public updateMenuOrbit(
    camera: THREE.PerspectiveCamera,
    target: THREE.Vector3,
    dt: number
  ): void {
    this.menuAngle += dt * 0.28;
    const radius = 3.5;
    const cx = target.x + Math.sin(this.menuAngle) * radius;
    const cz = target.z + Math.cos(this.menuAngle) * radius;
    const cy = target.y + 1.2 + Math.sin(this.menuAngle * 0.7) * 0.12;
    this._menuDesired.set(cx, cy, cz);
    camera.position.lerp(this._menuDesired, 1 - Math.exp(-dt * 4));
    camera.lookAt(target.x, target.y + 0.45, target.z);
  }

  public updateGameplay(
    camera: THREE.PerspectiveCamera,
    targetPos: THREE.Vector3,
    lookDeltaX: number,
    lookDeltaY: number,
    zoomDelta: number,
    sensitivity: number,
    playerSpeed: number,
    dt: number,
    bounds: StaticBoxBound[],
    shakeEnabled: boolean
  ): void {
    const sens = 0.0038 * sensitivity;
    this.yaw -= lookDeltaX * sens;
    this.pitch = clamp(this.pitch + lookDeltaY * sens, -0.1, 1.08);
    if (zoomDelta !== 0) {
      this.distance = clamp(this.distance + zoomDelta * 0.004, 2.8, 10.5);
    }

    // Dynamic FOV sprint sensation
    const targetFov = playerSpeed > 8.5 ? 65 : 59;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = lerp(camera.fov, targetFov, 1 - Math.exp(-dt * 6));
      camera.updateProjectionMatrix();
    }

    const focus = this._focus.set(targetPos.x, targetPos.y + 0.78, targetPos.z);
    const horiz = Math.cos(this.pitch) * this.distance;
    const vert = Math.sin(this.pitch) * this.distance;

    const desired = this._desired.set(
      focus.x + Math.sin(this.yaw) * horiz,
      Math.max(0.45, focus.y + vert),
      focus.z + Math.cos(this.yaw) * horiz
    );

    const dir = this._dir.copy(desired).sub(focus);
    const len = dir.length();
    if (len > 0.01) {
      dir.normalize();
      let safeDist = len;
      const steps = 10;
      for (let i = 1; i <= steps; i++) {
        const d = (len * i) / steps;
        const px = focus.x + dir.x * d;
        const py = focus.y + dir.y * d;
        const pz = focus.z + dir.z * d;
        let hit = false;
        for (let b = 0; b < bounds.length; b++) {
          const box = bounds[b];
          if (
            px >= box.minX - 0.25 &&
            px <= box.maxX + 0.25 &&
            py >= box.minY &&
            py <= box.maxY + 0.25 &&
            pz >= box.minZ - 0.25 &&
            pz <= box.maxZ + 0.25
          ) {
            hit = true;
            break;
          }
        }
        if (hit) {
          safeDist = Math.max(1.3, d - 0.35);
          break;
        }
      }
      desired.copy(focus).addScaledVector(dir, safeDist);
    }

    const smooth = 1 - Math.exp(-dt * 13);
    this.currentPos.lerp(desired, smooth);
    this.currentLookAt.lerp(focus, smooth);

    camera.position.copy(this.currentPos);

    if (this.shakeTime > 0 && shakeEnabled) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const s = this.shakeStrength * (this.shakeTime / 0.25);
      camera.position.x += (Math.random() - 0.5) * s;
      camera.position.y += (Math.random() - 0.5) * s * 0.7;
      if (this.shakeTime === 0) this.shakeStrength = 0;
    } else {
      this.shakeTime = 0;
    }

    camera.lookAt(this.currentLookAt);
  }

  public snapTo(targetPos: THREE.Vector3): void {
    this.currentLookAt.set(targetPos.x, targetPos.y + 0.78, targetPos.z);
    this.currentPos.set(
      targetPos.x + Math.sin(this.yaw) * this.distance,
      targetPos.y + 2.2,
      targetPos.z + Math.cos(this.yaw) * this.distance
    );
  }

  public resetBehind(facingYaw: number): void {
    this.yaw = lerp(this.yaw, facingYaw + Math.PI, 0.5);
  }
}
