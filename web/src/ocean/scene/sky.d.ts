import type * as THREE from "three";
export interface SkyParams { elevation: number; azimuth: number; turbidity: number; rayleigh: number; cloudCoverage: number; sunIntensity: number }
export class SkySystem {
  constructor(renderer: THREE.WebGLRenderer);
  params: SkyParams;
  sunDir: THREE.Vector3;
  sunColor: THREE.Vector3;
  cube: THREE.Texture;
  background: THREE.Mesh;
  update(): void;
}
