import type * as THREE from "three";
export class PostFX {
  constructor(renderer: THREE.WebGLRenderer);
  params: { exposure: number; bloomStrength: number; bloomThreshold: number; autoExposure: boolean; contrast: number; saturation: number; droplets: number; [key: string]: number | boolean };
  setSize(w: number, h: number): void;
  render(hdr: THREE.Texture, dt?: number): void;
  dispose(): void;
}
