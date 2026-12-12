import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useRuntime } from "./runtime";

const DROPS = 1600;
const DROPS_REDUCED = 500;
const SPAN_X = 52;
const SPAN_Z = 34;
const CENTER_Z = -2;
const HEIGHT = 20;
const FALL = 15;
const STREAK = 0.75;
const WIND = 0.28;
const RISE_PER_S = 0.7;
const FALL_PER_S = 0.45;
const FLASH_DECAY = 3.2;
const BOLT_MIN_S = 3.5;
const BOLT_SPREAD_S = 6;
const BOLT_LEVEL = 0.55;
const FLASH_LIGHT = 3.2;
const RAIN_OPACITY = 0.42;

const VERTEX = `
uniform float uTime; attribute float aTip;
varying float vTip;
void main() {
  vec3 p = position;
  p.y = mod(p.y - uTime * ${FALL.toFixed(1)}, ${HEIGHT.toFixed(1)}) - 0.5;
  p.x += aTip * ${WIND.toFixed(2)};
  p.y -= aTip * ${STREAK.toFixed(2)};
  vTip = aTip;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const FRAGMENT = `
uniform float uOpacity; uniform vec3 uColor;
varying float vTip;
void main() {
  gl_FragColor = vec4(uColor, uOpacity * (0.25 + 0.75 * vTip));
  #include <colorspace_fragment>
}`;

function rainGeometry(count: number): THREE.BufferGeometry {
  const pos = new Float32Array(count * 6);
  const tip = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const x = (Math.random() - 0.5) * SPAN_X;
    const y = Math.random() * HEIGHT;
    const z = CENTER_Z + (Math.random() - 0.5) * SPAN_Z;
    pos.set([x, y, z, x, y, z], i * 6);
    tip.set([0, 1], i * 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aTip", new THREE.BufferAttribute(tip, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, HEIGHT / 2, CENTER_Z), SPAN_X);
  return g;
}

export function Storm({ raging, intensity = 1 }: { readonly raging: boolean; readonly intensity?: number }) {
  const { storm, uniforms, reduced } = useRuntime();
  const geometry = useMemo(() => rainGeometry(reduced ? DROPS_REDUCED : DROPS), [reduced]);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 }, uColor: { value: new THREE.Color("#c3d0d6") } },
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        transparent: true,
        depthWrite: false,
      }),
    [],
  );
  const flashLight = useRef<THREE.AmbientLight>(null);
  const rain = useRef<THREE.LineSegments>(null);

  useEffect(() => {
    storm.target = raging ? intensity : 0;
  }, [raging, intensity, storm]);

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime;
    const step = storm.target > storm.level ? RISE_PER_S : FALL_PER_S;
    storm.level += Math.sign(storm.target - storm.level) * Math.min(Math.abs(storm.target - storm.level), step * delta);
    storm.flash = Math.max(0, storm.flash - delta * FLASH_DECAY);
    if (!reduced && storm.level > BOLT_LEVEL && t > storm.nextBolt) {
      storm.flash = 1;
      storm.nextBolt = t + BOLT_MIN_S + Math.random() * BOLT_SPREAD_S;
    }
    const flicker = storm.flash > 0.5 ? 1 : storm.flash * (0.6 + 0.4 * Math.sin(t * 90));
    uniforms.uStorm.value = storm.level;
    uniforms.uFlash.value = flicker;
    material.uniforms.uTime!.value = t;
    material.uniforms.uOpacity!.value = storm.level * RAIN_OPACITY;
    if (rain.current) rain.current.visible = storm.level > 0.01;
    if (flashLight.current) flashLight.current.intensity = flicker * FLASH_LIGHT;
  });

  return (
    <>
      <ambientLight ref={flashLight} color="#cfdcff" intensity={0} />
      <lineSegments ref={rain} geometry={geometry} material={material} frustumCulled={false} />
    </>
  );
}
