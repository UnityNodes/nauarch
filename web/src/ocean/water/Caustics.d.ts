import type * as THREE from "three";
import type { OceanSim } from "./OceanSim.js";
export class WaveCaustics {
  constructor(renderer: THREE.WebGLRenderer, sim: OceanSim);
  uniforms: Record<string, THREE.IUniform>;
  update(sunDir: THREE.Vector3): void;
}
