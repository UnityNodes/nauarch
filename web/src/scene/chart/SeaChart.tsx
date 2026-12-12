import { Html, OrbitControls, PerformanceMonitor } from "@react-three/drei";
import { warmBattle } from "../models";
import { flagshipFor } from "../flagship";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import * as THREE from "three";
import type { RankedCaptain } from "@/world/useMapCaptains";
import type { Encounter } from "@/world/encounter";
import { captainSlots, ENCOUNTER, ISLANDS, nearest, PATROLS, PLACES, patrolAt, START, type Helm, type Vec } from "@/world/world";
import type { ShipLook } from "../types";
import { DESKTOP, LITE, PHONE, UltraEngine, type Placement, type SeaWeather } from "../ultra/UltraEngine";
import { dprRange, stepDpr } from "../ultra/adaptiveDpr";
import { isLite, isPhone } from "../ultra/support";
import { WaveRider } from "../ultra/waveRider";
import { ChartShip, classForRank, coloursOf, shipLength } from "./ChartShip";
import { freeWater } from "./collide";
import { harbourFor, nextLeg, startCourse, waterGrid } from "./course";
import { placeNear } from "./harbours";
import { sail } from "./helm";
import { chartWorld, landmarkOf, toChart, toGround } from "./shape";
import { ChartLoading } from "./ChartLoading";
import { CoveFog } from "./CoveFog";
import { Harbour } from "./Harbour";
import { heightGrid, readyGrid, sampler, type HeightGrid } from "./heightGrid";
import { Minimap, moveMinimap, newMinimapHandles, type MinimapHandles } from "./Minimap";
import { readChartFix, writeChartFix } from "./spot";
import { PATROL_CLASS, tierOf } from "@/lib/ladder";
import type { TreasuryView } from "@/lib/views";

const PLACE_AT: Placement = {
  origin: new THREE.Vector3(0, 0, 0),
  scale: 1,
  yaw: 0,
};
const WEATHER: SeaWeather = {
  elevation: 36,
  azimuth: 170,
  clouds: 0.5,
  wind: 6,
  exposure: 1,
};
const PACE = 0.35;
const HELM_PACE = 0.6;
const SAVE_EVERY_S = 2;
const CAM_BACK = 250;
const CAM_UP = 70;
const TAP_SLOP = 8;
const CAM_FOLLOW = 2.2;
const CAPTAIN_REACH = 70;
const SUN_SHARE = 1.25;
const SEA_SIZE = 9000;
const TAG_LIFT = new THREE.Vector3(0, 28, 0);
const GATHER_WAY_S = 2.4;
const LOSE_WAY_S = 0.9;
const SLOW_RANGE = 160;
const LEAST_WAY = 0.3;
const BANK_PER_TURN = 0.07;
const BANK_LIMIT = 0.1;
const BANK_EASE_S = 0.5;
const LARGEST_CLASS = 4;
const TOP_CLASS = 4;

function savedHelm(): Helm {
  const fix = readChartFix();
  if (fix) return { pos: freeWater({ x: fix.x, y: fix.y }, fix.h, shipLength(LARGEST_CLASS)), heading: fix.h, target: null };
  const port = ISLANDS[0];
  return {
    pos: START,
    heading: port ? Math.atan2(port.y - START.y, port.x - START.x) : -Math.PI / 2,
    target: null,
  };
}

export interface SeaChartProps {
  readonly captains: readonly RankedCaptain[];
  readonly myLook: ShipLook | null;
  readonly myRank: string | null;
  readonly reducedMotion: boolean;
  readonly paused: boolean;
  readonly unveiled?: boolean;
  readonly onEncounter: (e: Encounter | null) => void;
  readonly treasury?: TreasuryView | null;
}

interface ChartLinks {
  readonly map: MinimapHandles;
  readonly sail: { current: ((to: Vec) => void) | null };
}

const CHART_FPS: [number, number] = [26, 45];

export function SeaChart(props: SeaChartProps) {
  const [hint, setHint] = useState(true);
  const [grid, setGrid] = useState<HeightGrid | null>(readyGrid);
  const range = useMemo(() => dprRange(isPhone(), isLite(), window.devicePixelRatio || 1), []);
  const [dpr, setDpr] = useState(range.start);
  const [warmed, setWarmed] = useState(false);
  const markWarm = useCallback(() => setWarmed(true), []);
  const [harbour, setHarbour] = useState(false);
  const markHarbour = useCallback(() => setHarbour(true), []);
  const [ship, setShip] = useState(false);
  const markShip = useCallback(() => setShip(true), []);
  const loaded = grid !== null && warmed && harbour && ship;
  const myHulls = props.myLook?.hulls ?? "brine";
  const myFlagship = flagshipFor(props.myRank);
  useEffect(() => {
    if (loaded) warmBattle([myHulls, "nauarch"], myFlagship);
  }, [loaded, myHulls, myFlagship]);
  useEffect(() => {
    let alive = true;
    void heightGrid().then((g) => alive && setGrid(g));
    return () => {
      alive = false;
    };
  }, []);
  const links = useMemo<ChartLinks>(() => ({ map: newMinimapHandles(), sail: { current: null } }), []);
  const slots = useMemo(() => captainSlots(props.captains.length).slice(0, props.captains.length), [props.captains.length]);
  return (
    <div className="fixed inset-0" onPointerDown={() => setHint(false)} onContextMenu={(e) => e.preventDefault()}>
      {grid && (
        <Canvas
          dpr={dpr}
          gl={{ antialias: false, powerPreference: "high-performance" }}
          camera={{
            fov: 50,
            near: 0.5,
            far: 20000,
            position: [0, CAM_UP, CAM_BACK],
          }}
          onCreated={({ gl }) => {
            gl.toneMapping = THREE.NoToneMapping;
          }}
          style={{ position: "absolute", inset: 0, touchAction: "none" }}
        >
          {warmed && <PerformanceMonitor bounds={() => CHART_FPS} onDecline={() => setDpr((d) => stepDpr(d, range, -1))} onIncline={() => setDpr((d) => stepDpr(d, range, 1))} flipflops={Infinity} />}
          <Suspense fallback={null}>
            <ChartWorld {...props} links={links} grid={grid} onWarm={markWarm} onHarbour={markHarbour} onShip={markShip} />
          </Suspense>
        </Canvas>
      )}
      <ChartLoading stages={{ grid: grid !== null, warmed, harbour, ship }} />
      {loaded && <Minimap handles={links.map} grid={grid} captains={slots} unveiled={props.unveiled ?? false} onSail={(to) => links.sail.current?.(to)} />}
      {hint && loaded && (
        <p className="pointer-events-none absolute top-[calc(84px+env(safe-area-inset-top))] left-1/2 m-0 -translate-x-1/2 rounded-full max-sm:top-[calc(112px+env(safe-area-inset-top))] max-sm:right-4 max-sm:left-auto max-sm:max-w-[calc(100vw-176px)] max-sm:translate-x-0 max-sm:rounded-xl bg-black/55 px-3 py-1.5 text-xs text-ink backdrop-blur-sm">
          {isPhone() ? "Tap anywhere to sail · tap a name to go there" : "Click anywhere to sail · click a name to go there"}
        </p>
      )}
    </div>
  );
}

function Tag({ text, tone, onPick }: { readonly text: string; readonly tone: "me" | "captain" | "enemy" | "place"; readonly onPick?: () => void }) {
  const cls = tone === "enemy" ? "bg-hit/85 text-ink" : tone === "me" ? "bg-brass text-[#241a05]" : tone === "place" ? "bg-black/60 text-brass" : "bg-black/60 text-ink";
  if (!onPick) return <span className={`pointer-events-none rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap backdrop-blur-sm ${cls}`}>{text}</span>;
  return (
    <button
      type="button"
      onClick={onPick}
      aria-label={`Sail to ${text}`}
      className={`pointer-events-auto cursor-pointer rounded-full px-2.5 py-1 text-[12px] font-semibold whitespace-nowrap ring-1 ring-white/15 backdrop-blur-sm transition-transform hover:scale-105 hover:ring-brass/70 active:scale-95 ${cls}`}
    >
      {text}
    </button>
  );
}

function ChartWorld({
  captains,
  myLook,
  myRank,
  reducedMotion,
  paused,
  unveiled = false,
  onEncounter,
  treasury = null,
  links,
  grid,
  onWarm,
  onHarbour,
  onShip,
}: SeaChartProps & { readonly links: ChartLinks; readonly grid: HeightGrid; readonly onWarm: () => void; readonly onHarbour: () => void; readonly onShip: () => void }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const width = useThree((s) => s.size.width);
  const height = useThree((s) => s.size.height);
  const dpr = useThree((s) => s.viewport.dpr);
  const engine = useMemo(() => new UltraEngine(gl, isLite() ? LITE : isPhone() ? PHONE : DESKTOP, chartWorld(isLite() || isPhone(), sampler(grid))), [gl, grid]);
  const light = useMemo(() => new THREE.DirectionalLight(0xffffff, 2), []);
  const rider = useMemo(() => new WaveRider(engine, PLACE_AT), [engine]);
  const warm = useRef(false);
  useEffect(() => {
    let alive = true;
    const start = window.setTimeout(() => {
      if (!(camera instanceof THREE.PerspectiveCamera)) return;
      void engine.warm(scene, camera, PLACE_AT).then(() => {
        if (!alive) return;
        warm.current = true;
        onWarm();
      });
    }, 0);
    return () => {
      alive = false;
      window.clearTimeout(start);
    };
  }, [engine, scene, camera, onWarm]);
  const helm = useRef<Helm>(savedHelm());
  const side = useRef(0);
  const legs = useRef<readonly Vec[]>([]);
  const plot = useCallback((to: Vec): void => {
    const course = startCourse(helm.current, to);
    helm.current = course.helm;
    legs.current = course.legs;
  }, []);
  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((fn: () => void) => window.setTimeout(fn, 1));
    const cancel = window.cancelIdleCallback ?? window.clearTimeout;
    const id = idle(() => waterGrid());
    return () => cancel(id);
  }, []);
  const me = useRef<THREE.Group>(null);
  const patrols = useRef<(THREE.Group | null)[]>([]);
  const time = useRef(0);
  const way = useRef(0);
  const bank = useRef(0);
  const saved = useRef(0);
  const met = useRef<string | null>(null);
  const controls = useRef<ComponentRef<typeof OrbitControls> | null>(null);
  const framed = useRef(false);
  const colours = useMemo(() => coloursOf(myLook), [myLook]);
  const myClass = classForRank(myRank);
  const fleet = useMemo(() => {
    const slots = captainSlots(captains.length);
    return captains.slice(0, slots.length).map((c, i) => ({ ...c, slot: i + 1, ...(slots[i] as Vec) }));
  }, [captains]);

  useEffect(() => () => writeChartFix({ ...helm.current.pos, h: helm.current.heading }), []);

  useEffect(() => {
    links.sail.current = (to: Vec): void => {
      if (!paused) plot(to);
    };
    return () => {
      links.sail.current = null;
    };
  }, [links, paused, plot]);

  useEffect(() => {
    scene.environment = engine.sky.cube;
    scene.background = null;
    scene.add(light, light.target);
    engine.setWeather(WEATHER);
    return () => {
      scene.environment = null;
      scene.remove(light, light.target);
      engine.dispose();
    };
  }, [engine, scene, light]);

  useEffect(() => engine.resize(width * dpr, height * dpr), [engine, width, height, dpr]);

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1);
    if (!paused) {
      time.current += dt * PACE;
      const goal = legs.current[legs.current.length - 1] ?? helm.current.target;
      const want = goal ? Math.min(1, Math.max(LEAST_WAY, Math.hypot(goal.x - helm.current.pos.x, goal.y - helm.current.pos.y) / SLOW_RANGE)) : 0;
      way.current += (want - way.current) * (1 - Math.exp(-dt / (want > way.current ? GATHER_WAY_S : LOSE_WAY_S)));
      const was = helm.current;
      const before = was.heading;
      const others = [
        ...PATROLS.map((p) => ({
          ...patrolAt(p, time.current).pos,
          len: shipLength(PATROL_CLASS[p.tier] ?? TOP_CLASS),
        })),
        ...fleet.map((c) => ({
          x: c.x,
          y: c.y,
          len: shipLength(classForRank(c.captain.rank)),
        })),
      ];
      const voyage = sail(was, dt * PACE * way.current, shipLength(myClass), others, side.current, dt * HELM_PACE);
      const course = voyage.stopped && !voyage.helm.target ? { helm: voyage.helm, legs: [] } : nextLeg({ helm: voyage.helm, legs: legs.current });
      helm.current = course.helm;
      legs.current = course.legs;
      side.current = voyage.side;
      if (voyage.stopped) way.current = 0;
      const turned = Math.atan2(Math.sin(helm.current.heading - before), Math.cos(helm.current.heading - before)) / Math.max(dt, 1e-3);
      const lean = Math.max(-BANK_LIMIT, Math.min(BANK_LIMIT, -turned * BANK_PER_TURN));
      bank.current += (lean - bank.current) * (1 - Math.exp(-dt / BANK_EASE_S));
      saved.current += dt;
      if (saved.current > SAVE_EVERY_S) {
        saved.current = 0;
        writeChartFix({ ...helm.current.pos, h: helm.current.heading });
      }
      const pos = helm.current.pos;
      const patrol = PATROLS.map((p) => ({
        id: p.id,
        ...patrolAt(p, time.current).pos,
      })).find((p) => Math.hypot(p.x - pos.x, p.y - pos.y) < ENCOUNTER);
      const captain = nearest(fleet, pos, () => CAPTAIN_REACH);
      const place = placeNear(pos);
      const key = patrol ? `patrol:${patrol.id}` : captain ? `captain:${captain.captain.account}` : place ? `place:${place.kind}` : null;
      if (key !== met.current) {
        met.current = key;
        if (patrol) onEncounter({ kind: "patrol", id: patrol.id });
        else if (captain)
          onEncounter({
            kind: "captain",
            captain: captain.captain,
            rank: captain.rank,
          });
        else if (place) onEncounter({ kind: "place", place });
        else onEncounter(null);
      }
    }
    const g = toGround(helm.current.pos);
    const heading = helm.current.heading;
    if (me.current) {
      me.current.position.set(g.x, 0, g.z);
      me.current.rotation.set(reducedMotion ? 0 : bank.current, -heading, 0, "YXZ");
    }
    PATROLS.forEach((p, i) => {
      const o = patrols.current[i];
      if (!o) return;
      const at = patrolAt(p, time.current);
      const pg = toGround(at.pos);
      o.position.set(pg.x, 0, pg.z);
      o.rotation.set(0, -at.heading, 0);
    });
    moveMinimap(
      links.map,
      helm.current.pos,
      heading,
      legs.current[legs.current.length - 1] ?? helm.current.target,
      PATROLS.map((p) => patrolAt(p, time.current).pos),
    );
    const orbit = controls.current;
    if (orbit) {
      if (!framed.current) {
        framed.current = true;
        const fx = Math.cos(heading);
        const fz = Math.sin(heading);
        camera.position.set(g.x - fx * CAM_BACK, CAM_UP, g.z - fz * CAM_BACK);
        orbit.target.set(g.x, 0, g.z);
      }
      const next = new THREE.Vector3(g.x, 0, g.z);
      const step = next.sub(orbit.target).multiplyScalar(Math.min(1, dt * CAM_FOLLOW * 2));
      orbit.target.add(step);
      camera.position.add(step);
      orbit.update();
    }
  });

  useFrame((_, dt) => {
    light.position.copy(engine.sky.sunDir).multiplyScalar(500);
    light.color.copy(engine.sun.color);
    light.intensity = engine.sun.intensity * SUN_SHARE;
    rider.update(Math.min(dt, 0.1), !reducedMotion);
    if (warm.current && camera instanceof THREE.PerspectiveCamera) engine.render(scene, camera, PLACE_AT, Math.min(dt, 0.1), true);
  }, 1);

  const press = useRef<{ x: number; y: number } | null>(null);
  const sailTo = (p: THREE.Vector3): void => {
    if (paused) return;
    plot(harbourFor(toChart(p.x, p.z), PLACES));
  };
  const onDown = (e: ThreeEvent<PointerEvent>): void => {
    press.current = { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY };
    if (e.nativeEvent.pointerType === "mouse" && e.nativeEvent.button === 0) sailTo(e.point);
  };
  const onUp = (e: ThreeEvent<PointerEvent>): void => {
    const p = press.current;
    press.current = null;
    if (e.nativeEvent.pointerType === "mouse" || !p) return;
    if (Math.hypot(e.nativeEvent.clientX - p.x, e.nativeEvent.clientY - p.y) < TAP_SLOP) sailTo(e.point);
  };

  return (
    <>
      <hemisphereLight args={["#cfe0ea", "#1d2a30", 0.6]} />
      <OrbitControls
        ref={controls}
        makeDefault
        enablePan={false}
        enableDamping
        minDistance={60}
        maxDistance={1200}
        maxPolarAngle={1.42}
        minPolarAngle={0.25}
        mouseButtons={{
          LEFT: THREE.MOUSE.PAN,
          MIDDLE: THREE.MOUSE.DOLLY,
          RIGHT: THREE.MOUSE.ROTATE,
        }}
        touches={{ ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }}
      />
      <mesh rotation-x={-Math.PI / 2} onPointerDown={onDown} onPointerUp={onUp}>
        <planeGeometry args={[SEA_SIZE, SEA_SIZE]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
      </mesh>
      <Suspense fallback={null}>
        <Harbour engine={engine} onReady={onHarbour} />
      </Suspense>
      <Suspense fallback={null}>
        <ChartShip ref={me} cls={myClass} colours={colours} rider={rider} onReady={onShip} />
      </Suspense>
      <CoveFog helm={helm} unveiled={unveiled} rider={rider} />
      <MyTag target={me} />
      {PATROLS.map((p, i) => (
        <group key={p.id}>
          <Suspense fallback={null}>
            <ChartShip
              ref={(o) => {
                patrols.current[i] = o;
              }}
              cls={PATROL_CLASS[p.tier] ?? TOP_CLASS}
              colours={null}
              livery="nauarch"
              rider={rider}
            />
          </Suspense>
          <PatrolTag index={i} refs={patrols} name={tierOf(treasury, p.tier).name} onPick={paused ? undefined : () => plot(patrolAt(p, time.current).pos)} />
        </group>
      ))}
      {fleet.map((c) => {
        const g = toGround(c);
        return (
          <group key={c.captain.account} position={[g.x, 0, g.z]} rotation={[0, c.slot * 1.3, 0]}>
            <Suspense fallback={null}>
              <ChartShip cls={classForRank(c.captain.rank)} colours={null} rider={rider} />
            </Suspense>
            <Html position={[0, 34, 0]} center zIndexRange={[5, 0]}>
              <Tag text={c.rank === null ? c.captain.name : `#${c.rank} ${c.captain.name}`} tone="captain" onPick={paused ? undefined : () => plot(c)} />
            </Html>
          </group>
        );
      })}
      {PLACES.map((p) => {
        const at = landmarkOf(p);
        return (
          <Html key={p.kind} position={[at.x, at.y, at.z]} center zIndexRange={[5, 0]}>
            <Tag text={p.veiled && !unveiled ? "Fog bank" : p.name} tone="place" onPick={paused ? undefined : () => plot(p)} />
          </Html>
        );
      })}
    </>
  );
}

function MyTag({ target }: { readonly target: React.RefObject<THREE.Group | null> }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    if (ref.current && target.current) ref.current.position.copy(target.current.position).add(TAG_LIFT);
  });
  return (
    <group ref={ref}>
      <Html center zIndexRange={[6, 0]}>
        <Tag text="You" tone="me" />
      </Html>
    </group>
  );
}

function PatrolTag({ index, refs, name, onPick }: { readonly index: number; readonly refs: React.RefObject<(THREE.Group | null)[]>; readonly name: string; readonly onPick?: () => void }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    const o = refs.current?.[index];
    if (ref.current && o) ref.current.position.copy(o.position).add(TAG_LIFT);
  });
  return (
    <group ref={ref}>
      <Html center zIndexRange={[5, 0]}>
        <Tag text={name} tone="enemy" onPick={onPick} />
      </Html>
    </group>
  );
}
