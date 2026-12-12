import type * as THREE from "three";
import type { OceanSim } from "./OceanSim.js";
export class OceanSurface {
  constructor(sim: OceanSim, shore: unknown, sky: unknown, floatShadow: Record<string, THREE.IUniform>);
  uniforms: Record<string, THREE.IUniform>;
  mesh: THREE.Mesh;
  update(camera: THREE.PerspectiveCamera, time: number): void;
}
