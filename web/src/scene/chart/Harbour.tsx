import { useGLTF } from "@react-three/drei";
import { useEffect, useMemo } from "react";
import type * as THREE from "three";
import { battleUrl, modelUrl } from "../assetUrl";
import type { UltraEngine } from "../ultra/UltraEngine";
import { buildHarbour, HARBOUR_MODELS, type HarbourModel } from "./props";
import { SCAN_MODELS, type ScanModel } from "./scans";
import { buildGroves, TREE_MODELS, type TreeModel } from "./groves";

const url = (m: HarbourModel): string => modelUrl(`harbour/${m}`);

export function Harbour({ engine, onReady }: { readonly engine: UltraEngine; readonly onReady?: () => void }) {
  const scenes = useGLTF(HARBOUR_MODELS.map(url), false, true);
  const scanScenes = useGLTF(SCAN_MODELS.map((m) => modelUrl(`ph/${m}`)), false, true);
  const hull = useGLTF(battleUrl("fleet/ship-2"), false, true);
  const treeScenes = useGLTF(TREE_MODELS.map((m) => modelUrl(`isles/${m}`)), false, true);
  const group = useMemo(() => {
    const protos = new Map<HarbourModel, THREE.Object3D>(HARBOUR_MODELS.map((m, i) => [m, (scenes[i] as { scene: THREE.Object3D }).scene] as const));
    const scans = new Map<ScanModel, THREE.Object3D>(SCAN_MODELS.map((m, i) => [m, (scanScenes[i] as { scene: THREE.Object3D }).scene] as const));
    const g = buildHarbour(protos, scans, hull.scene);
    const trees = new Map<TreeModel, THREE.Object3D>(TREE_MODELS.map((m, i) => [m, (treeScenes[i] as { scene: THREE.Object3D }).scene] as const));
    g.add(buildGroves(trees));
    return g;
  }, [scenes, scanScenes, hull, treeScenes]);
  useEffect(() => {
    engine.addProp(group);
    onReady?.();
    return () => engine.removeProp(group);
  }, [engine, group, onReady]);
  return null;
}
