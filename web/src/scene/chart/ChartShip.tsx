import { useGLTF } from "@react-three/drei";
import { forwardRef, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { applyFinish, paint } from "../ships";
import { fleetUrl } from "../assetUrl";
import type { ShipFinish, ShipLook } from "../types";
import type { WaveRider } from "../ultra/waveRider";

const RANK_CLASS: Readonly<Record<string, number>> = { Ensign: 1, Lieutenant: 2, Captain: 3, Commodore: 4, Admiral: 5 };
const CLASS_LENGTH: Readonly<Record<number, number>> = { 1: 22, 2: 30, 3: 38, 4: 48, 5: 56 };
const NAUARCH_CLASSES = 4;
const BEAM_SHARE = 0.27;
const DRAUGHT = 0.18;
const SAIL_LIFT = 0.16;
const SAIL = /sail/;
const FLAG = /flag/;
const PAINT = /paint/;

export function classForRank(rank: string | null | undefined): number {
  return (rank && RANK_CLASS[rank]) || 1;
}

export function shipLength(cls: number): number {
  return CLASS_LENGTH[cls] ?? CLASS_LENGTH[1] ?? 22;
}

export type Livery = "captain" | "nauarch";

const BLACK_FLAG = "#151012";

export const shipUrl = (cls: number, livery: Livery = "captain"): string => fleetUrl(livery === "nauarch" ? `fleet/nauarch-${Math.min(cls, NAUARCH_CLASSES)}` : `fleet/ship-${cls}`);

export interface ShipColours {
  readonly sail: string;
  readonly flag: string;
  readonly hull?: string;
  readonly finish?: ShipFinish;
}

export function coloursOf(look: ShipLook | null): ShipColours | null {
  return look ? { sail: look.sail, flag: look.flag, hull: look.hull, finish: look.finish } : null;
}


interface ChartShipProps {
  readonly cls: number;
  readonly colours: ShipColours | null;
  readonly rider: WaveRider | null;
  readonly onReady?: () => void;
  readonly livery?: Livery;
}

export const ChartShip = forwardRef<THREE.Group, ChartShipProps>(function ChartShip({ cls, colours, rider, onReady, livery = "captain" }, ref) {
  const { scene } = useGLTF(shipUrl(cls, livery), false, true);
  const float = useRef<THREE.Group>(null);
  const length = shipLength(cls);
  const model = useMemo(() => {
    const m = scene.clone(true);
    const mats: THREE.Material[] = [];
    const paints: THREE.MeshStandardMaterial[] = [];
    const sails: THREE.MeshStandardMaterial[] = [];
    m.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || Array.isArray(o.material)) return;
      o.castShadow = true;
      const mat = (o.material as THREE.Material).clone();
      mats.push(mat);
      o.material = mat;
      if (!(mat instanceof THREE.MeshStandardMaterial)) return;
      if (FLAG.test(o.name)) {
        if (livery === "nauarch") paint(mat, BLACK_FLAG);
        else if (colours) paint(mat, colours.flag);
      } else if (SAIL.test(o.name)) {
        if (colours) paint(mat, colours.sail);
        mat.emissive.copy(mat.color).multiplyScalar(SAIL_LIFT);
        sails.push(mat);
      } else if (PAINT.test(o.name) || PAINT.test(mat.name)) {
        if (colours?.hull) paint(mat, colours.hull);
        paints.push(mat);
      }
    });
    if (colours?.finish) applyFinish(paints, sails, colours.finish, new Map());
    const hull = m.getObjectByName("hull") ?? m;
    const box = new THREE.Box3().setFromObject(hull);
    const size = box.getSize(new THREE.Vector3());
    const scale = length / Math.max(size.x, 1e-3);
    m.scale.setScalar(scale);
    const c = box.getCenter(new THREE.Vector3());
    m.position.set(-c.x * scale, -box.min.y * scale - DRAUGHT * size.y * scale, -c.z * scale);
    m.userData.mats = mats;
    return m;
  }, [scene, length, colours, livery]);
  useEffect(() => () => (model.userData.mats as THREE.Material[]).forEach((m) => m.dispose()), [model]);
  useEffect(() => onReady?.(), [onReady]);
  useEffect(() => {
    const f = float.current;
    if (!rider || !f) return;
    return rider.track(f, length, length * BEAM_SHARE);
  }, [rider, length]);
  return (
    <group ref={ref}>
      <group ref={float}>
        <primitive object={model} />
      </group>
    </group>
  );
});
