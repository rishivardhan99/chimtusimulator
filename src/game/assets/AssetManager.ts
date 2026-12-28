import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

export interface LoadedModelAsset {
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
}

export class AssetManager {
  private loader = new GLTFLoader();
  private cache = new Map<string, Promise<GLTF | null>>();

  private loadRaw(url: string): Promise<GLTF | null> {
    const existing = this.cache.get(url);
    if (existing) return existing;

    const promise = new Promise<GLTF | null>((resolve) => {
      this.loader.load(
        url,
        (gltf) => resolve(gltf),
        undefined,
        () => resolve(null)
      );
    });
    this.cache.set(url, promise);
    return promise;
  }

  public async instantiate(
    url: string,
    targetHeight: number,
    options?: { castShadow?: boolean; receiveShadow?: boolean }
  ): Promise<LoadedModelAsset> {
    const gltf = await this.loadRaw(url);
    if (!gltf) {
      return {
        scene: this.createFallbackBox(targetHeight),
        animations: [],
      };
    }

    const cloned = cloneSkinned(gltf.scene);
    // Normalize scale & align feet/base to y = 0 inside a clean wrapper group
    cloned.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(cloned);
    const size = new THREE.Vector3();
    box.getSize(size);
    const maxDim = Math.max(size.y, 0.0001);
    const scale = targetHeight / maxDim;

    const wrapper = new THREE.Group();
    cloned.scale.multiplyScalar(scale);
    cloned.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(cloned);
    const center = new THREE.Vector3();
    scaledBox.getCenter(center);
    cloned.position.x -= center.x;
    cloned.position.z -= center.z;
    cloned.position.y -= scaledBox.min.y;

    const cast = options?.castShadow ?? true;
    const recv = options?.receiveShadow ?? true;
    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = cast;
        obj.receiveShadow = recv;
      }
    });

    wrapper.add(cloned);
    return {
      scene: wrapper,
      animations: gltf.animations ?? [],
    };
  }

  private createFallbackBox(height: number): THREE.Object3D {
    const group = new THREE.Group();
    const geo = new THREE.BoxGeometry(height * 0.6, height, height * 0.6);
    const mat = new THREE.MeshStandardMaterial({ color: 0xc87d3b, roughness: 0.7 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = height * 0.5;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return group;
  }
}
