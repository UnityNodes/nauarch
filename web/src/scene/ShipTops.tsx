import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { BOARD_ORIGIN } from "./grid";
import { BAKED_LIVERY, useFlagshipProto, useShipProtos } from "./models";
import { ShipActor } from "./ships";
import type { Hullset, ShipLook } from "./types";

const LONGEST = 4;
const CELL_PX = 96;
const SETTLE_FRAMES = 3;
const LENGTHS = [1, 2, 3, 4] as const;
const CAMERA_HEIGHT = 30;
const tops = new Map<string, ReadonlyMap<number, string>>();

export type ShipTopMap = ReadonlyMap<number, string>;

function keyOf(look: ShipLook | null, flagship: string | null, hulls: Hullset): string {
  return `${hulls}|${flagship ?? ""}|${JSON.stringify(look)}`;
}

function crop(src: HTMLCanvasElement, length: number): string {
  const w = Math.round((src.width * length) / LONGEST);
  const out = document.createElement("canvas");
  out.width = w;
  out.height = src.height;
  out.getContext("2d")?.drawImage(src, 0, 0, w, src.height, 0, 0, w, src.height);
  return out.toDataURL("image/webp", 0.9);
}

function Frame() {
  const camera = useThree((s) => s.camera);
  useLayoutEffect(() => {
    if (!(camera instanceof THREE.OrthographicCamera)) return;
    const cx = BOARD_ORIGIN.mine.x + LONGEST / 2;
    const cz = BOARD_ORIGIN.mine.z + 0.5;
    camera.left = -LONGEST / 2;
    camera.right = LONGEST / 2;
    camera.top = 0.5;
    camera.bottom = -0.5;
    camera.near = 0.1;
    camera.far = CAMERA_HEIGHT * 2;
    camera.zoom = 1;
    camera.up.set(0, 0, -1);
    camera.position.set(cx, CAMERA_HEIGHT, cz);
    camera.lookAt(cx, 0, cz);
    camera.updateProjectionMatrix();
  }, [camera]);
  return null;
}

interface ShotsProps {
  readonly look: ShipLook | null;
  readonly flagship: string | null;
  readonly hulls: Hullset;
  readonly onDone: (tops: ShipTopMap) => void;
}

function Shots({ look, flagship, hulls, onDone }: ShotsProps) {
  const gl = useThree((s) => s.gl);
  const protos = useShipProtos(hulls);
  const flag = useFlagshipProto(flagship, hulls);
  const [step, setStep] = useState(0);
  const frames = useRef(0);
  const shots = useRef(new Map<number, string>());
  const length = LENGTHS[step] ?? null;
  const actor = useMemo(() => {
    if (length === null) return null;
    const proto = flagship && length === flag.length ? flag.proto : protos.get(length);
    if (!proto) return null;
    const cells = Array.from({ length }, (_, i) => i);
    const a = new ShipActor(proto, cells, "mine", true, look?.rig ?? "plain", BAKED_LIVERY.has(hulls));
    if (look) a.setLook(look);
    a.hideFoam();
    return a;
  }, [length, flagship, flag, protos, look, hulls]);
  useEffect(() => () => actor?.dispose(), [actor]);
  useFrame(() => {
    if (length === null) return;
    frames.current += 1;
    if (frames.current < SETTLE_FRAMES) return;
    frames.current = 0;
    if (actor) shots.current.set(length, crop(gl.domElement, length));
    if (step + 1 >= LENGTHS.length) onDone(new Map(shots.current));
    setStep(step + 1);
  });
  return actor ? <primitive object={actor.root} /> : null;
}

function Studio(props: ShotsProps) {
  return (
    <div aria-hidden style={{ position: "fixed", left: -10000, top: 0, width: LONGEST * CELL_PX, height: CELL_PX, pointerEvents: "none" }}>
      <Canvas orthographic dpr={2} gl={{ alpha: true, preserveDrawingBuffer: true, antialias: true }} camera={{ manual: true }}>
        <Frame />
        <hemisphereLight args={[0xe8f4ff, 0x35505a, 1.7]} />
        <directionalLight color={0xfff1d6} intensity={2.2} position={[-6, 12, -9]} />
        <Suspense fallback={null}>
          <Shots {...props} />
        </Suspense>
      </Canvas>
    </div>
  );
}

export function useShipTops(look: ShipLook | null, flagship: string | null = null, hulls: Hullset = "brine"): { readonly tops: ShipTopMap | null; readonly studio: ReactNode } {
  const key = keyOf(look, flagship, hulls);
  const [, bump] = useState(0);
  const ready = tops.get(key) ?? null;
  const studio = ready ? null : (
    <Studio
      key={key}
      look={look}
      flagship={flagship}
      hulls={hulls}
      onDone={(m) => {
        tops.set(key, m);
        bump((n) => n + 1);
      }}
    />
  );
  return { tops: ready, studio };
}

export function ShipTop({ src, length, vertical, className }: { readonly src: string | null | undefined; readonly length: number; readonly vertical: boolean; readonly className?: string }) {
  if (!src) return <span className={`block size-full rounded-full border border-brass/50 bg-brass/25 ${className ?? ""}`} aria-hidden />;
  if (!vertical) return <img src={src} alt="" draggable={false} className={`block size-full object-fill ${className ?? ""}`} />;
  return (
    <span className={`relative block size-full ${className ?? ""}`}>
      <img
        src={src}
        alt=""
        draggable={false}
        className="absolute top-1/2 left-1/2 max-w-none object-fill"
        style={{ width: `${length * 100}%`, height: `${100 / length}%`, transform: "translate(-50%, -50%) rotate(90deg)" }}
      />
    </span>
  );
}
