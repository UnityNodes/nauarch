export const ISLAND_SIZE: number;
export function islandHeight(x: number, z: number): number;
export function setIslandShape(fn: ((x: number, z: number) => number) | null, size?: number, segments?: number): void;
export const TERRAIN_SEGMENTS: number;
