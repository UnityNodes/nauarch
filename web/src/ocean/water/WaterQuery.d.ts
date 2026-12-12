import type * as THREE from "three";
import type { OceanSurface } from "./OceanSurface.js";
export class WaterQuery {
  constructor(renderer: THREE.WebGLRenderer, surface: OceanSurface, capacity?: number);
  readonly capacity: number;
  readonly result: Float32Array;
  readonly resultCount: number;
  readonly resultTag: number;
  readonly resultTime: number;
  submit(xz: Float32Array, count: number, tag: number, time: number): void;
}
