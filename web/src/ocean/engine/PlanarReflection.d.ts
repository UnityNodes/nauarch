import type * as THREE from "three";
export class PlanarReflection {
  constructor(layer?: number);
  scale: number;
  target: THREE.WebGLRenderTarget;
  textureMatrix: THREE.Matrix4;
  setSize(w: number, h: number): void;
  render(renderer: THREE.WebGLRenderer, scene: THREE.Object3D, camera: THREE.Camera): void;
}
