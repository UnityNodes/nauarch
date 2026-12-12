import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { Mood } from "./moods";
import { useRuntime } from "./runtime";

const RADIUS = 240;

const VERTEX = `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0);
  gl_Position = p.xyww;
}`;

const FRAGMENT = `
uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uBottom; uniform vec3 uCloud; uniform vec3 uSun; uniform vec3 uSunDir;
uniform float uTime; uniform float uStorm; uniform float uFlash;
varying vec3 vDir;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y); }
float fbm(vec2 p) { float a = 0.5, s = 0.; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
void main() {
  vec3 d = normalize(vDir);
  float h = max(d.y, 0.);
  vec3 col = mix(uBottom, uMid, smoothstep(0., 0.22, h));
  col = mix(col, uTop, smoothstep(0.18, 0.75, h));
  float s = max(dot(d, uSunDir), 0.);
  col += uSun * (pow(s, 4.) * 0.22 + pow(s, 40.) * 0.45);
  vec2 uv = d.xz / (d.y + 0.18) * 1.2 + vec2(uTime * 0.012, uTime * 0.004);
  float c = fbm(uv);
  float cover = smoothstep(0.38 - 0.12 * uStorm, 0.62, c) * smoothstep(0.0, 0.12, d.y);
  float belly = smoothstep(0.45, 0.85, fbm(uv * 1.7 + 3.3));
  vec3 lit = mix(uCloud, mix(uBottom, vec3(1.), 0.35), 0.35 + 0.65 * pow(s, 2.));
  vec3 cloud = mix(lit, uCloud * 0.7, belly);
  float rim = smoothstep(0.55, 0.62, c) * (1. - smoothstep(0.62, 0.72, c));
  cloud += uSun * rim * pow(s, 3.) * 0.9;
  col = mix(col, cloud, cover * 0.92);
  col *= 1. - 0.3 * uStorm;
  col += vec3(0.7, 0.78, 0.95) * uFlash * (0.4 + 0.6 * cover);
  gl_FragColor = vec4(col, 1.);
  #include <colorspace_fragment>
}`;

export function SkyDome({ mood }: { readonly mood: Mood }) {
  const { storm } = useRuntime();
  const geometry = useMemo(() => new THREE.SphereGeometry(RADIUS, 32, 16), []);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTop: { value: new THREE.Color() },
          uMid: { value: new THREE.Color() },
          uBottom: { value: new THREE.Color() },
          uCloud: { value: new THREE.Color() },
          uStorm: { value: 0 },
          uFlash: { value: 0 },
          uSun: { value: new THREE.Color() },
          uSunDir: { value: new THREE.Vector3(0, 1, 0) },
          uTime: { value: 0 },
        },
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      }),
    [],
  );

  useEffect(() => {
    const u = material.uniforms;
    (u.uTop as THREE.IUniform<THREE.Color>).value.set(mood.sky[0]);
    (u.uMid as THREE.IUniform<THREE.Color>).value.set(mood.sky[1]);
    (u.uBottom as THREE.IUniform<THREE.Color>).value.set(mood.sky[2]);
    (u.uCloud as THREE.IUniform<THREE.Color>).value.set(mood.cloud);
    (u.uSun as THREE.IUniform<THREE.Color>).value.set(mood.sun);
    (u.uSunDir as THREE.IUniform<THREE.Vector3>).value.set(...mood.sunAt).normalize();
  }, [material, mood]);

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  useFrame(({ clock }) => {
    (material.uniforms.uTime as THREE.IUniform<number>).value = clock.elapsedTime;
    (material.uniforms.uStorm as THREE.IUniform<number>).value = storm.level;
    (material.uniforms.uFlash as THREE.IUniform<number>).value = storm.flash;
  });

  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={-1} />;
}
