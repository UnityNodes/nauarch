import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useState } from "react";
import * as THREE from "three";
import { PerfProbe } from "@/perf/PerfProbe";
import { perfEnabled } from "@/perf/store";
import { LIGHTHOUSE, Lighthouse } from "./Lighthouse";
import { MOODS } from "./moods";
import { createRuntime, RuntimeContext, useRuntime, type SceneRuntime } from "./runtime";
import { Sea } from "./Sea";
import { FOG_FAR, FOG_NEAR, OFF_BOARD, setIsleUniforms } from "./seaMaterial";
import { SkyDome } from "./SkyDome";
import { Storm } from "./Storm";

const MOOD = MOODS.squall;
const ORBIT = 15;
const ORBIT_SPEED = 0.025;
const EYE_HEIGHT = 2.4;
const LOOK_HEIGHT = 3.2;
const RAIN = 0.62;
const WIDE = 900;
const SHIFT = 6.5;
const SHIFT_NARROW = 2;

const UP = new THREE.Vector3(0, 1, 0);
const tower = new THREE.Vector3(LIGHTHOUSE.x, LOOK_HEIGHT, LIGHTHOUSE.z);
const side = new THREE.Vector3();

function Rig({ still }: { readonly still: boolean }) {
  useFrame(({ camera, clock, size }) => {
    const a = -0.9 + (still ? 0 : clock.elapsedTime * ORBIT_SPEED);
    camera.position.set(LIGHTHOUSE.x + Math.sin(a) * ORBIT, EYE_HEIGHT + Math.sin(clock.elapsedTime * 0.3) * (still ? 0 : 0.15), LIGHTHOUSE.z + Math.cos(a) * ORBIT);
    side.subVectors(tower, camera.position).cross(UP).normalize().multiplyScalar(size.width >= WIDE ? SHIFT : SHIFT_NARROW);
    camera.lookAt(tower.x - side.x, LOOK_HEIGHT, tower.z - side.z);
  });
  return null;
}

function Waters() {
  const { uniforms } = useRuntime();
  useEffect(() => {
    uniforms.uDeep.value.set(MOOD.deep);
    uniforms.uShallow.value.set(MOOD.shallow);
    uniforms.uFoam.value.set(MOOD.foam);
    uniforms.uCrest.value.set(MOOD.crest);
    uniforms.uFogColor.value.set(MOOD.fog);
    uniforms.uSunColor.value.set(MOOD.sun);
    uniforms.uSunDir.value.set(...MOOD.sunAt).normalize();
    uniforms.uBoardA.value.set(OFF_BOARD, OFF_BOARD);
    uniforms.uBoardB.value.set(OFF_BOARD, OFF_BOARD);
    setIsleUniforms(uniforms, [LIGHTHOUSE]);
  }, [uniforms]);
  return <Sea aiming={null} />;
}

export function StormBackdrop() {
  const [runtime, setRuntime] = useState<SceneRuntime | null>(null);
  const [still] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const r = createRuntime(still);
    r.reveal.progress = 1.2;
    setRuntime(r);
    return () => r.effects.dispose();
  }, [still]);
  if (!runtime) return null;
  return (
    <Canvas
      dpr={1}
      frameloop={still ? "demand" : "always"}
      gl={{ antialias: false, powerPreference: "low-power" }}
      camera={{ fov: 50, near: 0.1, far: 300 }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.AgXToneMapping;
        gl.toneMappingExposure = 1.2;
      }}
      style={{ position: "fixed", inset: 0, pointerEvents: "none" }}
      aria-hidden
    >
      <RuntimeContext.Provider value={runtime}>
        <fog attach="fog" args={[MOOD.fog, FOG_NEAR, FOG_FAR]} />
        <SkyDome mood={MOOD} />
        <hemisphereLight args={[MOOD.hemiSky, MOOD.hemiGround, MOOD.hemi]} />
        <directionalLight color={MOOD.sun} intensity={MOOD.sunPower} position={[...MOOD.sunAt]} />
        <Rig still={still} />
        <Storm raging intensity={RAIN} />
        <Waters />
        <Lighthouse cell={null} out={false} />
        {perfEnabled() && <PerfProbe source="backdrop" />}
      </RuntimeContext.Provider>
    </Canvas>
  );
}
