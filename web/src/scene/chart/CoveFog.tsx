import { useFrame } from "@react-three/fiber";
import { Suspense, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { PLACES, type Helm } from "@/world/world";
import type { WaveRider } from "../ultra/waveRider";
import { ChartShip, type ShipColours } from "./ChartShip";
import { CHART_SCALE, ISLES, toGround } from "./shape";

const PUFFS = 22;
const PUFF_SIZE = 150;
const PUFF_SPREAD = 0.7;
const THICK = 0.82;
const THIN = 0.12;
const SEEN_THIN = 0.3;
const CLEAR_NEAR = 160;
const CLEAR_FAR = 520;
const DRIFT = 0.05;
const FOG_TONE = "#d9e1e4";
const SLOOP: ShipColours = { sail: "#34302b", flag: "#111111", hull: "#2a2320" };

function puffTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const c = canvas.getContext("2d");
  if (c) {
    const g = c.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.45, "rgba(255,255,255,0.55)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, size, size);
  }
  return new THREE.CanvasTexture(canvas);
}

function veiledIsle(): { readonly x: number; readonly z: number; readonly r: number; readonly face: number; readonly place: { x: number; y: number } } | null {
  const place = PLACES.find((p) => p.veiled);
  const isle = ISLES.find((i) => i.kind === "hideout");
  return place && isle ? { x: isle.x, z: isle.z, r: isle.r, face: isle.face, place } : null;
}

interface CoveFogProps {
  readonly helm: RefObject<Helm>;
  readonly unveiled: boolean;
  readonly rider: WaveRider | null;
}

export function CoveFog({ helm, unveiled, rider }: CoveFogProps) {
  const cove = useMemo(veiledIsle, []);
  const texture = useMemo(puffTexture, []);
  const material = useMemo(() => new THREE.SpriteMaterial({ map: texture, color: FOG_TONE, transparent: true, depthWrite: false, opacity: THICK }), [texture]);
  const puffs = useMemo(() => {
    if (!cove) return [];
    return Array.from({ length: PUFFS }, (_, k) => {
      const a = (k / PUFFS) * Math.PI * 2 + (k % 3) * 0.4;
      const r = cove.r * (0.4 + PUFF_SPREAD * ((k * 7) % 11) / 10);
      return { x: cove.x + Math.cos(a) * r, y: 14 + ((k * 5) % 7) * 6, z: cove.z + Math.sin(a) * r, s: PUFF_SIZE * (0.8 + ((k * 3) % 5) * 0.12), a };
    });
  }, [cove]);
  const group = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (!cove) return;
    const at = toGround(helm.current?.pos ?? { x: 0, y: 0 });
    const d = Math.hypot(at.x - toGround(cove.place).x, at.z - toGround(cove.place).z) / CHART_SCALE;
    const t = Math.min(1, Math.max(0, (d - CLEAR_NEAR) / (CLEAR_FAR - CLEAR_NEAR)));
    const far = unveiled ? SEEN_THIN : THICK;
    material.opacity = THIN + (far - THIN) * t;
    const g = group.current;
    if (g) g.rotation.y = Math.sin(state.clock.elapsedTime * DRIFT) * 0.08;
  });
  if (!cove) return null;
  return (
    <>
      <group ref={group} position={[cove.x, 0, cove.z]}>
        {puffs.map((p, k) => (
          <sprite key={k} material={material} position={[p.x - cove.x, p.y, p.z - cove.z]} scale={[p.s, p.s * 0.55, 1]} />
        ))}
      </group>
      <group position={[cove.x, 0, cove.z]} rotation={[0, -cove.face, 0]}>
        <Suspense fallback={null}>
          <ChartShip cls={1} colours={SLOOP} rider={rider} />
        </Suspense>
      </group>
    </>
  );
}
