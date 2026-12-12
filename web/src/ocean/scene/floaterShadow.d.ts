import type * as THREE from "three";
export class FloaterShadow {
  constructor(size?: number);
  uniforms: Record<string, THREE.IUniform>;
  update(renderer: THREE.WebGLRenderer, root: THREE.Object3D, bodies: { pos: THREE.Vector3; radius: number }[], sunDir: THREE.Vector3): void;
}
