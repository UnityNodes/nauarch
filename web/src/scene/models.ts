import { useGLTF } from "@react-three/drei";
import type * as THREE from "three";
import { useMemo } from "react";
import { battleUrl } from "./assetUrl";
import { FLAGSHIP_LENGTH } from "./flagship";
import type { Hullset } from "./types";

const SHIPS = { 4: "fleet/ship-4", 3: "fleet/ship-3", 2: "fleet/ship-2", 1: "fleet/ship-1" } as const;
const NAUARCH = { 4: "fleet/nauarch-4", 3: "fleet/nauarch-3", 2: "fleet/nauarch-2", 1: "fleet/nauarch-1" } as const;

const HULLSETS: Readonly<Record<Hullset, Readonly<Record<number, string>>>> = {
  brine: SHIPS,
  pirate: SHIPS,
  nauarch: NAUARCH,
};

export function useFlagshipProto(model: string | null, set: Hullset): { readonly length: number; readonly proto: THREE.Object3D } {
  const fallback = HULLSETS[set][FLAGSHIP_LENGTH] ?? SHIPS[FLAGSHIP_LENGTH];
  const { scene } = useGLTF(url(model ?? fallback), false, true);
  return useMemo(() => ({ length: FLAGSHIP_LENGTH, proto: scene }), [scene]);
}

export const BAKED_LIVERY: ReadonlySet<Hullset> = new Set<Hullset>(["nauarch"]);

const url = (name: string): string => battleUrl(name);

export function battleModels(hulls: readonly Hullset[], flagship: string | null): readonly string[] {
  const ships = hulls.flatMap((set) => Object.values(HULLSETS[set]));
  return [...new Set([...ships, ...(flagship ? [flagship] : [])])];
}

export function warmBattle(hulls: readonly Hullset[], flagship: string | null): void {
  for (const n of battleModels(hulls, flagship)) useGLTF.preload(url(n), false, true);
}

export function useShipProtos(set: Hullset = "brine"): ReadonlyMap<number, THREE.Object3D> {
  const entries = Object.entries(HULLSETS[set]);
  const scenes = useGLTF(entries.map(([, name]) => url(name)), false, true);
  return useMemo(() => new Map(entries.flatMap(([len], i) => (scenes[i]?.scene ? [[Number(len), scenes[i].scene] as const] : []))), [scenes, set]);
}
