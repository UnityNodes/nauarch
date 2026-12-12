import { useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Harbour } from "../chart/Harbour";
import * as THREE from "three";
import { BOARD_ORIGIN, cellCenter, SIZE } from "../grid";
import { useRuntime } from "../runtime";
import { OFF_BOARD } from "../seaMaterial";
import type { Side } from "../types";
import { DESKTOP, LITE, PHONE, UI_LAYER, UltraEngine, type Placement, type SeaWeather, type WorldShape } from "./UltraEngine";
import { isLite, isPhone } from "./support";

export { canUseUltra, isLite, isPhone } from "./support";

export const PLACEMENT: Placement = { origin: new THREE.Vector3(0, 0, 860), scale: 25, yaw: 0 };
const FAR = 3600;
const BOARD_LIFT = 0.16;
const BOARD_MARGIN = 0.4;
const OVERLAY_GAIN = 3.2;
const SUN_SHARE = 1.25;
const NO_SHIPS: readonly (readonly number[])[] = [];

interface UltraSeaProps {
  readonly weather: SeaWeather;
  readonly aiming: number | null;
  readonly myShips: readonly (readonly number[])[];
  readonly placement?: Placement;
  readonly shape?: WorldShape | null;
  readonly contentReady?: boolean;
  readonly onHarbour?: () => void;
  readonly onWarm?: () => void;
}

export function UltraSea({ weather, aiming, myShips, placement = PLACEMENT, shape = null, contentReady = true, onHarbour, onWarm }: UltraSeaProps) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const width = useThree((s) => s.size.width);
  const height = useThree((s) => s.size.height);
  const dpr = useThree((s) => s.viewport.dpr);
  const { uniforms, reveal } = useRuntime();
  const engine = useMemo(() => new UltraEngine(gl, isLite() ? LITE : isPhone() ? PHONE : DESKTOP, shape), [gl, shape]);
  const light = useMemo(() => new THREE.DirectionalLight(0xffffff, 2), []);

  useEffect(() => {
    scene.environment = engine.sky.cube;
    scene.background = null;
    scene.fog = null;
    scene.add(light, light.target);
    return () => {
      scene.environment = null;
      scene.remove(light, light.target);
      engine.dispose();
    };
  }, [engine, scene, light]);

  useEffect(() => engine.setWeather(weather), [engine, weather]);

  const warm = useRef(false);
  useEffect(() => {
    warm.current = false;
    if (!contentReady || !(camera instanceof THREE.PerspectiveCamera)) return;
    let alive = true;
    void engine.warm(scene, camera, placement).then(() => {
      if (!alive) return;
      warm.current = true;
      onWarm?.();
    });
    return () => {
      alive = false;
    };
  }, [engine, scene, camera, placement, contentReady, onWarm]);

  useEffect(() => {
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.far = FAR;
      camera.updateProjectionMatrix();
    }
  }, [camera]);

  useEffect(() => engine.resize(width * dpr, height * dpr), [engine, width, height, dpr]);

  useEffect(() => {
    if (aiming === null) {
      uniforms.uAim.value.set(OFF_BOARD, OFF_BOARD);
      return;
    }
    const c = cellCenter("enemy", aiming);
    uniforms.uAim.value.set(c.x, c.z);
  }, [aiming, uniforms]);

  useFrame(({ clock }, dt) => {
    uniforms.uTime.value = clock.elapsedTime;
    uniforms.uCam.value.copy(camera.position);
    uniforms.uFogReveal.value = reveal.progress < 0 ? -0.2 : reveal.progress;
    light.position.copy(engine.sky.sunDir).applyAxisAngle(new THREE.Vector3(0, 1, 0), -placement.yaw).multiplyScalar(50);
    light.color.copy(engine.sun.color);
    light.intensity = engine.sun.intensity * SUN_SHARE;
    if (warm.current && camera instanceof THREE.PerspectiveCamera) engine.render(scene, camera, placement, Math.min(dt, 0.1));
  }, 1);

  return (
    <>
      {shape && (
        <Suspense fallback={null}>
          <Harbour engine={engine} onReady={onHarbour} />
        </Suspense>
      )}
      <BoardOverlay side="mine" ships={myShips} />
      <BoardOverlay side="enemy" ships={NO_SHIPS} />
    </>
  );
}

const OVERLAY_VERT = `
varying vec3 vPos;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vPos = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const OVERLAY_FRAG = `
uniform vec2 uOrigin; uniform float uEnemy; uniform float uGain; uniform sampler2D uShips; uniform float uTime; uniform float uFogReveal; uniform vec2 uAim; uniform vec2 uHover;
varying vec3 vPos;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y); }
void main() {
  vec2 q = vPos.xz - uOrigin;
  vec3 col = vec3(0.);
  float a = 0.;
  vec3 ink = vec3(0.96, 0.93, 0.86) * uGain;
  if (q.x >= 0. && q.y >= 0. && q.x <= 10. && q.y <= 10.) {
    vec2 g = abs(fract(q) - 0.5);
    float line = smoothstep(0.455, 0.5, max(g.x, g.y));
    float edge = smoothstep(9.88, 10., max(q.x, q.y)) + (1. - smoothstep(0., 0.12, min(q.x, q.y)));
    float l = clamp(line * 0.8 + edge, 0., 1.);
    float own = uEnemy > 0.5 ? 0. : texture2D(uShips, (floor(q) + 0.5) / 10.).r;
    vec3 base = mix(vec3(0.012, 0.035, 0.055), vec3(0.95, 0.62, 0.22) * uGain * 0.35, own);
    col = mix(base, ink, l);
    a = max(0.34 + own * 0.2, l * 0.95);
  }
  vec2 hov = abs(vPos.xz - uHover);
  if (hov.x < 0.5 && hov.y < 0.5) { col = mix(col, ink, 0.45); a = max(a, 0.5); }
  vec2 aim = abs(vPos.xz - uAim);
  if (aim.x < 0.5 && aim.y < 0.5) { col = vec3(1.0, 0.78, 0.3) * uGain; a = max(a, 0.5 + 0.2 * sin(uTime * 6.)); }
  if (uEnemy > 0.5 && q.x > -0.4 && q.y > -0.4 && q.x < 10.4 && q.y < 10.4) {
    float e = q.x - uFogReveal * 12.;
    float mist = smoothstep(-0.8, 0.8, e) * (0.6 + 0.35 * noise(vPos.xz * 0.9 + vec2(uTime * 0.15, 0.)));
    col = mix(col, vec3(0.13, 0.17, 0.2), mist);
    a = max(a, mist * 0.72);
  }
  gl_FragColor = vec4(col * uGain, a);
}`;

function shipMask(ships: readonly (readonly number[])[]): THREE.DataTexture {
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (const s of ships) for (const c of s) data[c * 4] = 255;
  const t = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  t.needsUpdate = true;
  return t;
}

function BoardOverlay({ side, ships }: { readonly side: Side; readonly ships: readonly (readonly number[])[] }) {
  const { uniforms } = useRuntime();
  const o = BOARD_ORIGIN[side];
  const mask = useMemo(() => shipMask(ships), [ships]);
  useEffect(() => () => mask.dispose(), [mask]);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uOrigin: { value: new THREE.Vector2(o.x, o.z) },
          uEnemy: { value: side === "enemy" ? 1 : 0 },
          uGain: { value: OVERLAY_GAIN },
          uShips: { value: null },
          uTime: uniforms.uTime,
          uFogReveal: uniforms.uFogReveal,
          uAim: uniforms.uAim,
          uHover: uniforms.uHover,
        },
        vertexShader: OVERLAY_VERT,
        fragmentShader: OVERLAY_FRAG,
        transparent: true,
        depthWrite: false,
        depthTest: false,
      }),
    [o.x, o.z, side, uniforms],
  );
  useEffect(() => {
    (material.uniforms.uShips as THREE.IUniform).value = mask;
  }, [material, mask]);
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(SIZE + BOARD_MARGIN * 2, SIZE + BOARD_MARGIN * 2);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  useEffect(() => () => {
    material.dispose();
    geometry.dispose();
  }, [material, geometry]);
  const ref = useRef<THREE.Mesh>(null);
  useLayoutEffect(() => {
    ref.current?.layers.set(UI_LAYER);
  }, []);
  return <mesh ref={ref} geometry={geometry} material={material} position={[o.x + SIZE / 2, BOARD_LIFT, o.z + SIZE / 2]} renderOrder={2} raycast={() => undefined} />;
}
