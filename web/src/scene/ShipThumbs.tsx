import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useCallback, useRef, useState } from "react";
import { Ship, Water } from "./FlagshipViewer";
import type { ShipLook } from "./types";

const SETTLE_FRAMES = 4;
const WIDTH = 320;
const HEIGHT = 220;
const shots = new Map<string, string>();

export interface ThumbRequest {
  readonly name: string;
  readonly look: ShipLook;
  readonly rank?: string;
}

export function thumbKey(rank: string, name: string): string {
  return `${rank}|${name}`;
}

export function knownThumb(rank: string, name: string): string | null {
  return shots.get(thumbKey(rank, name)) ?? null;
}

function Capture({ onShot }: { readonly onShot: (url: string) => void }) {
  const gl = useThree((s) => s.gl);
  const frames = useRef(0);
  const done = useRef(false);
  useFrame(() => {
    if (done.current) return;
    frames.current += 1;
    if (frames.current < SETTLE_FRAMES) return;
    done.current = true;
    onShot(gl.domElement.toDataURL("image/webp", 0.85));
  });
  return null;
}

export default function ShipThumbs({ rank, wanted, onThumb }: { readonly rank: string; readonly wanted: readonly ThumbRequest[]; readonly onThumb: (name: string, url: string) => void }) {
  const todo = wanted.filter((w) => !shots.has(thumbKey(w.rank ?? rank, w.name)));
  const [, bump] = useState(0);
  const current = todo[0] ?? null;
  const shot = useCallback(
    (url: string) => {
      if (!current) return;
      shots.set(thumbKey(current.rank ?? rank, current.name), url);
      onThumb(current.name, url);
      bump((n) => n + 1);
    },
    [current, rank, onThumb],
  );
  if (!current) return null;
  return (
    <div aria-hidden style={{ position: "fixed", left: -10000, top: 0, width: WIDTH, height: HEIGHT, pointerEvents: "none" }}>
      <Canvas dpr={1} gl={{ alpha: true, preserveDrawingBuffer: true, antialias: true }} camera={{ fov: 30, position: [1.9, 1.5, -3.9] }} onCreated={({ camera }) => camera.lookAt(0, 0.95, 0)}>
        <hemisphereLight args={[0xdff4ff, 0x2b6b80, 1.4]} />
        <directionalLight color={0xfff1d6} intensity={2.4} position={[5, 9, -4]} />
        <Suspense fallback={null}>
          <Ship key={`${current.rank ?? rank}|${current.name}`} rank={current.rank ?? rank} look={current.look} reducedMotion />
          <Capture key={`c-${current.rank ?? rank}|${current.name}`} onShot={shot} />
        </Suspense>
        <Water />
      </Canvas>
    </div>
  );
}
