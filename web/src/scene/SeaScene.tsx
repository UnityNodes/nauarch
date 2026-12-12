import { Canvas, useFrame } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import { dprRange, stepDpr } from "./ultra/adaptiveDpr";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { CameraRig } from "./CameraRig";
import { Effects } from "./Effects";
import { Fleet } from "./Fleet";
import { clearWater } from "@/lib/sunk";
import { Spyglass } from "./Spyglass";
import { REVEAL_END, sunkShips } from "./grid";
import { Labels } from "./Labels";
import { warmBattle } from "./models";
import { Picker } from "./Picker";
import { createRuntime, RuntimeContext, useRuntime, type SceneRuntime } from "./runtime";
import { Storm } from "./Storm";
import { ChartLighthouse, Lighthouse } from "./Lighthouse";
import { moodFor } from "./weatherChoice";
import { NeedsWebGL } from "@/ui/NeedsWebGL";
import { PerfProbe } from "@/perf/PerfProbe";
import { perfEnabled } from "@/perf/store";
import { MOODS, type Mood } from "./moods";
import type { Hullset, Mark, SeaSceneProps, ShipLook, Side } from "./types";
import { useMarkFlights } from "./useMarkFlights";
import { canUseUltra, isLite, isPhone, PLACEMENT, UltraSea } from "./ultra/UltraSea";
import { chartWorld } from "./chart/shape";
import { heightGrid, readyGrid, sampler, type HeightGrid } from "./chart/heightGrid";
import { VoyageLoading } from "./chart/ChartLoading";
import { battleSpot, readChartFix } from "./chart/spot";
import { UI_LAYER, type SeaWeather } from "./ultra/UltraEngine";
import { useReveal } from "./useReveal";

const EXPOSURE = 1.25;
const LABEL_GAIN = 3;
const LAMP_GAIN = 4;
const ULTRA_FPS: [number, number] = [22, 40];
const NO_SHIPS: readonly (readonly number[])[] = [];
const NO_CELLS: ReadonlySet<number> = new Set();
const SETTLE_MS = 2500;

interface Readiness {
  readonly grid: HeightGrid | null;
  readonly models: boolean;
  readonly harbour: boolean;
  readonly onModels: () => void;
  readonly onFleet: () => void;
  readonly onHarbour: () => void;
  readonly onWarm: () => void;
}

function Landed({ onReady }: { readonly onReady: () => void }) {
  useEffect(() => onReady(), [onReady]);
  return null;
}

const WEATHER: Readonly<Record<string, SeaWeather>> = {
  squall: { elevation: 32, azimuth: 200, clouds: 0.6, wind: 5.5, exposure: 1 },
  sunbreak: { elevation: 46, azimuth: 150, clouds: 0.35, wind: 5, exposure: 1 },
  gale: { elevation: 26, azimuth: 230, clouds: 0.72, wind: 6.5, exposure: 1 },
  nightfall: { elevation: 18, azimuth: 250, clouds: 0.45, wind: 4.5, exposure: 1 },
};

function SeaTint({ mood }: { readonly mood: Mood }) {
  const { uniforms } = useRuntime();
  useEffect(() => {
    uniforms.uDeep.value.set(mood.deep);
    uniforms.uShallow.value.set(mood.shallow);
    uniforms.uFoam.value.set(mood.foam);
    uniforms.uCrest.value.set(mood.crest);
    uniforms.uSunColor.value.set(mood.sun);
    uniforms.uSunDir.value.set(...mood.sunAt).normalize();
    uniforms.uFogColor.value.set(mood.fog);
  }, [mood, uniforms]);
  return null;
}

interface BoardProps {
  readonly side: Side;
  readonly ships: readonly (readonly number[])[];
  readonly marks: ReadonlyMap<number, Mark>;
  readonly look?: ShipLook | null;
  readonly hulls?: Hullset;
  readonly wrecks?: readonly (readonly number[])[] | null;
  readonly aiming?: number | null;
  readonly aimDelayMs?: number;
  readonly flagship?: string | null;
}

const ONE_SUNK: readonly boolean[] = [true];

function Board({ side, ships, marks, look = null, hulls = "brine", wrecks = null, aiming = null, aimDelayMs = 0, flagship = null }: BoardProps) {
  const { effects } = useRuntime();
  const landed = useMarkFlights(side, marks, aiming, aimDelayMs);
  useEffect(() => {
    const flagship = ships.reduce<readonly number[] | null>((best, s) => (!best || s.length > best.length ? s : best), null);
    effects.setOrigin(side, flagship);
  }, [effects, side, ships]);
  useEffect(() => {
    if (side === "mine") effects.setTrail(look?.trail ?? null);
  }, [effects, side, look]);
  const sunk = useMemo(() => sunkShips(ships, landed), [ships, landed]);
  const struck = useMemo(() => (wrecks ?? []).filter((w) => w.every((c) => landed.get(c) === "hit")), [wrecks, landed]);
  const drowned = useMemo(() => (wrecks ? struck : ships.filter((_, i) => sunk[i])), [wrecks, struck, ships, sunk]);
  useEffect(() => {
    effects.setClear(side, clearWater(drowned, landed));
  }, [effects, side, drowned, landed]);
  useEffect(() => () => effects.setClear(side, NO_CELLS), [effects, side]);
  return (
    <>
      <Fleet side={side} ships={ships} sunk={sunk} look={look} hulls={hulls} flagship={flagship} />
      {struck.map((w) => (
        <Suspense key={w.join("-")} fallback={null}>
          <Fleet side={side} ships={[w]} sunk={ONE_SUNK} look={look} hulls={hulls} surfaced />
        </Suspense>
      ))}
    </>
  );
}

const SHAKE_DECAY = 5;
const SHAKE_AMPLITUDE = 0.28;

function Shaker({ children }: { readonly children: React.ReactNode }) {
  const { shake } = useRuntime();
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }, delta) => {
    const g = ref.current;
    if (!g) return;
    shake.energy = Math.max(0, shake.energy - delta * SHAKE_DECAY * Math.max(shake.energy, 0.2));
    const e = shake.energy * shake.energy * SHAKE_AMPLITUDE;
    const t = clock.elapsedTime * 60;
    g.position.set(Math.sin(t * 1.3) * e, Math.sin(t * 1.9 + 1) * e * 0.6, Math.cos(t * 1.1) * e);
  });
  return <group ref={ref}>{children}</group>;
}

function World(props: SeaSceneProps & { readonly ready: Readiness }) {
  const { ready } = props;
  const runtime = useRuntime();
  useReveal(props.enemyShips !== null);
  const { onLaunch, onLand, onQueued } = props;
  const moodName = moodFor(props.seaDay ?? null);
  const mood = MOODS[moodName];
  const weather = WEATHER[moodName] ?? (WEATHER.squall as SeaWeather);
  const site = useMemo(() => {
    const fix = readChartFix();
    const spot = fix ? battleSpot(fix) : null;
    return spot ? { placement: spot, shape: chartWorld(isLite() || isPhone(), ready.grid ? sampler(ready.grid) : undefined) } : { placement: PLACEMENT, shape: null };
  }, [ready.grid]);
  const { onHarbour } = ready;
  useEffect(() => {
    if (!site.shape) onHarbour();
  }, [site.shape, onHarbour]);
  useEffect(() => {
    runtime.hooks.launch = onLaunch ?? null;
    runtime.hooks.land = onLand ?? null;
    runtime.hooks.queued = onQueued ?? null;
    return () => {
      runtime.hooks.launch = null;
      runtime.hooks.land = null;
      runtime.hooks.queued = null;
    };
  }, [runtime, onLaunch, onLand, onQueued]);
  return (
    <>
      <SeaTint mood={mood} />
      <hemisphereLight args={[mood.hemiSky, mood.hemiGround, mood.hemi * 0.8]} />
      <UltraSea weather={weather} aiming={props.aiming ?? null} myShips={props.myShips} placement={site.placement} shape={site.shape} contentReady={ready.models && ready.harbour} onHarbour={ready.onHarbour} onWarm={ready.onWarm} />
      <CameraRig reduced={runtime.reduced} focus={props.focus ?? null} harbour={props.harbour ?? false} />
      <Storm raging={props.storm ?? false} />
      <Shaker>
        <Labels enemy={props.enemyLabel ?? "The Nauarch"} mine={props.myLabel} gain={LABEL_GAIN} layer={UI_LAYER} />
        {props.spyglass && props.spyglass.length > 0 && <Spyglass cells={props.spyglass} locked={props.spyglassLocked ?? false} active={props.spyglassOn ?? true} reducedMotion={runtime.reduced} />}
        <Picker marks={props.enemyMarks} aiming={props.aiming} canFire={props.canFire} onFire={props.onFire} blocked={props.enemyClear ?? NO_CELLS} />
        <Lighthouse cell={props.beamAt ?? null} out={props.beaconOut ?? false} beam={false} gain={LAMP_GAIN} tower={false} />
        <Suspense fallback={null}>
          <Effects />
          <ChartLighthouse />
          <Suspense fallback={null}>
            <Board side="mine" ships={props.myShips} marks={props.myMarks} look={props.myLook ?? null} hulls={props.myLook?.hulls ?? "brine"} aimDelayMs={props.aimDelayMs ?? 0} flagship={props.myFlagship ?? null} />
            <Board side="enemy" ships={props.enemyShips ?? NO_SHIPS} marks={props.enemyMarks} look={props.enemyLook ?? null} hulls={props.enemyHulls ?? "nauarch"} wrecks={props.enemyShips === null ? props.enemyWrecks : null} aiming={props.aiming ?? null} />
            <Landed onReady={ready.onFleet} />
          </Suspense>
          <Landed onReady={ready.onModels} />
        </Suspense>
      </Shaker>
    </>
  );
}

export function SeaScene(props: SeaSceneProps) {
  const reducedAtMount = useRef(props.reducedMotion);
  const revealedAtMount = useRef(props.enemyShips !== null);
  const [runtime, setRuntime] = useState<SceneRuntime | null>(null);

  useEffect(() => {
    const r = createRuntime(reducedAtMount.current, true);
    if (revealedAtMount.current) r.reveal.progress = REVEAL_END;
    setRuntime(r);
    return () => r.effects.dispose();
  }, []);

  const myHulls = props.myLook?.hulls ?? "brine";
  const enemyHulls = props.enemyHulls ?? "nauarch";
  const myFlagship = props.myFlagship ?? null;
  const atSea = !props.harbour;
  useEffect(() => {
    if (atSea) warmBattle([myHulls, enemyHulls], myFlagship);
  }, [atSea, myHulls, enemyHulls, myFlagship]);

  const [webgl] = useState(() => canUseUltra());
  const range = useMemo(() => dprRange(isPhone(), isLite(), window.devicePixelRatio || 1), []);
  const [dpr, setDpr] = useState(range.start);
  const needsGrid = useMemo(() => webgl && readChartFix() !== null, [webgl]);
  const [grid, setGrid] = useState<HeightGrid | null>(readyGrid);
  useEffect(() => {
    if (!needsGrid || grid) return;
    let alive = true;
    void heightGrid().then((g) => alive && setGrid(g));
    return () => {
      alive = false;
    };
  }, [needsGrid, grid]);
  const [modelsIn, setModelsIn] = useState(false);
  const [harbour, setHarbour] = useState(false);
  const [warmed, setWarmed] = useState(false);
  const [fleetIn, setFleetIn] = useState(false);
  const models = modelsIn && (props.harbour === true || fleetIn);
  const onModels = useCallback(() => setModelsIn(true), []);
  const onFleet = useCallback(() => setFleetIn(true), []);
  const onHarbour = useCallback(() => setHarbour(true), []);
  const onWarm = useCallback(() => setWarmed(true), []);
  const gridReady = !needsGrid || grid !== null;
  const loaded = runtime !== null && gridReady && models && harbour && warmed;
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (!loaded) return;
    const t = window.setTimeout(() => setSettled(true), SETTLE_MS);
    return () => window.clearTimeout(t);
  }, [loaded]);
  const ready = useMemo<Readiness>(() => ({ grid, models, harbour, onModels, onFleet, onHarbour, onWarm }), [grid, models, harbour, onModels, onFleet, onHarbour, onWarm]);
  const overlay = props.harbour ? null : (
    <VoyageLoading
      title="Clearing for action"
      note="Both fleets take to the water. A moment, captain."
      stages={[
        { label: "Sounding the depths", done: gridReady && runtime !== null, weight: 0.15 },
        { label: "Raising the fleets", done: models && harbour, weight: 0.6, models: true },
        { label: "Lighting the lamps", done: warmed, weight: 0.25 },
      ]}
    />
  );

  if (!webgl) return <NeedsWebGL />;
  if (!runtime || !gridReady) return overlay;

  return (
    <>
      <Canvas
        dpr={dpr}
        gl={{ antialias: false, powerPreference: "high-performance" }}
        camera={{ fov: 42, near: 0.1, far: 300, position: [0, 17, 19] }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.NoToneMapping;
          gl.toneMappingExposure = EXPOSURE;
        }}
        style={{ position: "absolute", inset: 0, touchAction: "none" }}
      >
        {settled && <PerformanceMonitor bounds={() => ULTRA_FPS} onDecline={() => setDpr((d) => stepDpr(d, range, -1))} onIncline={() => setDpr((d) => stepDpr(d, range, 1))} flipflops={Infinity} />}
        <RuntimeContext.Provider value={runtime}>
          <World {...props} ready={ready} />
        </RuntimeContext.Provider>
        {perfEnabled() && <PerfProbe source="battle" />}
      </Canvas>
      {overlay}
    </>
  );
}
