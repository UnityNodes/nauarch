import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { modelUrl } from "./assetUrl";
import type { CalmIsle } from "./gerstner";
import { cellCenter } from "./grid";
import { useRuntime } from "./runtime";
import { glowSprite } from "./ships";

export const LIGHTHOUSE: CalmIsle = { x: 0, z: -7.6, r: 1.25 };
const LAMP_Y = 4.15;
const BEAM_RADIUS = 1.15;
const POOL_RADIUS = 1.05;
const IDLE_REACH = 15;
const IDLE_TURN = 0.35;
const FOLLOW = 6;
const STONE = "#46525a";
const WHITE = "#e4dccb";
const RED = "#8f2f2a";
const DARK = "#252b31";
const LAMP = "#ffd27a";
const GLASS_GLOW = 1.6;
const DOUSE_PER_S = 0.8;

const BEAM_VERTEX = `
varying float vAlong; varying vec3 vN; varying vec3 vV;
void main() {
  vAlong = uv.y;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const BEAM_FRAGMENT = `
uniform vec3 uColor; uniform float uPower;
varying float vAlong; varying vec3 vN; varying vec3 vV;
void main() {
  float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
  float a = mix(0.1, 0.62, pow(vAlong, 1.4)) * edge * uPower;
  gl_FragColor = vec4(uColor, a);
  #include <colorspace_fragment>
}`;

const POOL_FRAGMENT = `
uniform vec3 uColor; uniform float uPower;
varying vec2 vUv;
void main() {
  float r = length(vUv - 0.5) * 2.;
  float a = (1. - smoothstep(0.15, 1., r)) * 0.8 * uPower;
  gl_FragColor = vec4(uColor, a);
  #include <colorspace_fragment>
}`;

function tower(): THREE.Group {
  const g = new THREE.Group();
  const mat = (color: string, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true, ...extra });
  const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), mat(STONE));
  rock.scale.set(1.35, 0.5, 1.15);
  rock.position.y = 0.05;
  g.add(rock);
  const bands = 5;
  const height = 3.1;
  for (let i = 0; i < bands; i++) {
    const t0 = i / bands;
    const t1 = (i + 1) / bands;
    const r0 = THREE.MathUtils.lerp(0.58, 0.36, t0);
    const r1 = THREE.MathUtils.lerp(0.58, 0.36, t1);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, height / bands, 14), mat(i % 2 === 0 ? WHITE : RED));
    band.position.y = 0.35 + height * (t0 + t1) * 0.5;
    g.add(band);
  }
  const top = 0.35 + height;
  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.12, 16), mat(DARK));
  gallery.position.y = top + 0.06;
  g.add(gallery);
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.55, 10), mat(LAMP, { emissive: new THREE.Color(LAMP), emissiveIntensity: GLASS_GLOW, roughness: 0.3 }));
  glass.position.y = top + 0.4;
  g.add(glass);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.55, 10), mat(DARK));
  roof.position.y = top + 0.95;
  g.add(roof);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), mat(DARK));
  finial.position.y = top + 1.27;
  g.add(finial);
  return g;
}

function beamGeometry(): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(1, 1, 28, 1, true);
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0, 0.5);
  return g;
}

export function ChartLighthouse() {
  const { scene } = useGLTF(modelUrl("harbour/lighthouse"), false, true);
  const tower = useMemo(() => {
    const inner = scene.clone(true);
    inner.updateMatrixWorld(true);
    const lantern = inner.getObjectByName("lantern");
    const lamp = new THREE.Box3().setFromObject(lantern ?? inner).getCenter(new THREE.Vector3()).y;
    const g = new THREE.Group();
    g.add(inner);
    g.scale.setScalar(LAMP_Y / Math.max(lamp, 1e-3));
    g.position.set(LIGHTHOUSE.x, 0, LIGHTHOUSE.z);
    return g;
  }, [scene]);
  return <primitive object={tower} />;
}

export function Lighthouse({ cell, out, beam = true, gain = 1, tower: showTower = true }: { readonly cell: number | null; readonly out: boolean; readonly beam?: boolean; readonly gain?: number; readonly tower?: boolean }) {
  const { spy, storm, reduced, effects } = useRuntime();
  const parts = useMemo(() => {
    const body = tower();
    const beamMat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(LAMP) }, uPower: { value: 1 } },
      vertexShader: BEAM_VERTEX,
      fragmentShader: BEAM_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(beamGeometry(), beamMat);
    beam.position.set(0, LAMP_Y, 0);
    beam.renderOrder = 5;
    const poolMat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(LAMP) }, uPower: { value: 1 } },
      vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: POOL_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const pool = new THREE.Mesh(new THREE.CircleGeometry(POOL_RADIUS, 32), poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.renderOrder = 4;
    const { sprite, mat: glowMat } = glowSprite(LAMP);
    sprite.position.set(0, LAMP_Y, 0);
    sprite.scale.setScalar(2.4);
    const root = new THREE.Group();
    root.position.set(LIGHTHOUSE.x, 0, LIGHTHOUSE.z);
    root.add(body, beam, sprite);
    body.visible = showTower;
    const glassMat = (body.children.find((c) => c instanceof THREE.Mesh && (c.material as THREE.MeshStandardMaterial).emissiveIntensity > 1) as THREE.Mesh | undefined)?.material as THREE.MeshStandardMaterial | undefined;
    return { root, beam, beamMat, pool, poolMat, glowMat, glassMat, lit: { value: 1 }, aim: new THREE.Vector3(LIGHTHOUSE.x, 0.1, LIGHTHOUSE.z + IDLE_REACH) };
  }, [showTower]);

  useEffect(
    () => () => {
      parts.root.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
      parts.beamMat.dispose();
      parts.poolMat.dispose();
      parts.glowMat.dispose();
      parts.pool.geometry.dispose();
    },
    [parts],
  );

  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime;
    const target = cell === null ? null : cellCenter("mine", cell);
    const want = spy.on
      ? new THREE.Vector3(spy.x, 0.12, spy.z)
      : target
        ? new THREE.Vector3(target.x, 0.12, target.z)
        : new THREE.Vector3(LIGHTHOUSE.x + Math.sin(reduced ? 0.6 : t * IDLE_TURN) * IDLE_REACH, 0.12, LIGHTHOUSE.z + Math.abs(Math.cos(reduced ? 0.6 : t * IDLE_TURN)) * IDLE_REACH);
    parts.aim.lerp(want, Math.min(1, delta * FOLLOW));
    const lamp = new THREE.Vector3(LIGHTHOUSE.x, LAMP_Y, LIGHTHOUSE.z);
    const reach = lamp.distanceTo(parts.aim);
    parts.beam.lookAt(parts.aim);
    parts.beam.scale.set(BEAM_RADIUS, BEAM_RADIUS, reach);
    parts.pool.position.copy(parts.aim);
    parts.lit.value = THREE.MathUtils.clamp(parts.lit.value + (out ? -delta * DOUSE_PER_S : delta * DOUSE_PER_S), 0, 1);
    const lit = parts.lit.value;
    const power = (spy.on || target ? 1 : 0.5) * (0.7 + 0.6 * storm.level) * lit;
    parts.beam.visible = beam && lit > 0.01;
    parts.pool.visible = beam && lit > 0.01;
    if (parts.glassMat) parts.glassMat.emissiveIntensity = GLASS_GLOW * lit * gain;
    if (out && !reduced && Math.random() < delta * 6) effects.emitGlint(LIGHTHOUSE.x + (Math.random() - 0.5) * 0.3, LAMP_Y + 0.4, LIGHTHOUSE.z, "#4a4744");
    (parts.beamMat.uniforms.uPower as THREE.IUniform<number>).value = power * gain;
    (parts.poolMat.uniforms.uPower as THREE.IUniform<number>).value = power;
    parts.glowMat.opacity = (0.75 + 0.25 * Math.sin(t * 3)) * lit;
    parts.glowMat.color.set(LAMP).multiplyScalar(gain);
  });

  return (
    <>
      <primitive object={parts.root} />
      <primitive object={parts.pool} />
    </>
  );
}
