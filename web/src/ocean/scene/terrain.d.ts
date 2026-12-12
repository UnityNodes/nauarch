import type * as THREE from "three";
export const heroRock: { x: number; z: number };
export function createTerrain(o: { sky: unknown; caustics: Record<string, THREE.IUniform>; floatShadow: Record<string, THREE.IUniform>; water: Record<string, THREE.IUniform>; absorption: THREE.Vector3; reflectionLayer?: number; detail?: { sand: THREE.Texture; grass: THREE.Texture; rock: THREE.Texture; cliff: THREE.Texture } | null; rocks?: boolean }): {
  group: THREE.Group;
  uniforms: Record<string, THREE.IUniform>;
  shoreRocks: { x: number; z: number; r: number }[];
  patchProp: (m: THREE.Material) => void;
};
