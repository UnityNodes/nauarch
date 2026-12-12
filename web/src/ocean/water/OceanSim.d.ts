import type * as THREE from "three";
export interface OceanParams { windSpeed: number; windDirection: number; waveScale: number; swellScale: number; choppiness: number; timeScale: number; [key: string]: number }
export function defaultOceanParams(): OceanParams;
export class OceanSim {
  constructor(renderer: THREE.WebGLRenderer, params?: OceanParams);
  params: OceanParams;
  dirty: boolean;
  update(dt: number, timer?: unknown): void;
  dispose?(): void;
}
