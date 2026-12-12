import { CALM, CALM_FADE, CALM_HALF_X, CALM_HALF_Z, ISLE_CALM, ISLE_FADE, MAX_ISLES, type CalmIsle } from "./gerstner";
import * as THREE from "three";
import type { Wave } from "./gerstner";
import { BOARD_ORIGIN } from "./grid";

const SEA_FOG = "#5c6c70";
export const FOG_NEAR = 54;
export const FOG_FAR = 100;
export const OFF_BOARD = 999;

export type SeaUniforms = {
  uTime: THREE.IUniform<number>;
  uFogReveal: THREE.IUniform<number>;
  uAim: THREE.IUniform<THREE.Vector2>;
  uHover: THREE.IUniform<THREE.Vector2>;
  uWaves: THREE.IUniform<THREE.Vector4[]>;
  uSpeeds: THREE.IUniform<number[]>;
  uDeep: THREE.IUniform<THREE.Color>;
  uShallow: THREE.IUniform<THREE.Color>;
  uFoam: THREE.IUniform<THREE.Color>;
  uCrest: THREE.IUniform<THREE.Color>;
  uSunDir: THREE.IUniform<THREE.Vector3>;
  uSunColor: THREE.IUniform<THREE.Color>;
  uStorm: THREE.IUniform<number>;
  uFlash: THREE.IUniform<number>;
  uFogColor: THREE.IUniform<THREE.Color>;
  uCam: THREE.IUniform<THREE.Vector3>;
  uBoardA: THREE.IUniform<THREE.Vector2>;
  uBoardB: THREE.IUniform<THREE.Vector2>;
  uIsles: THREE.IUniform<THREE.Vector3[]>;
};

export function setIsleUniforms(u: SeaUniforms, list: readonly CalmIsle[]): void {
  u.uIsles.value.forEach((v, i) => {
    const isle = list[i];
    if (isle) v.set(isle.x, isle.z, isle.r);
    else v.set(OFF_BOARD, OFF_BOARD, 0);
  });
}

export function createSeaUniforms(waves: readonly Wave[]): SeaUniforms {
  return {
    uTime: { value: 0 },
    uFogReveal: { value: -0.2 },
    uAim: { value: new THREE.Vector2(OFF_BOARD, OFF_BOARD) },
    uHover: { value: new THREE.Vector2(OFF_BOARD, OFF_BOARD) },
    uWaves: { value: waves.map((w) => new THREE.Vector4(w.dx, w.dz, w.k, w.a)) },
    uSpeeds: { value: waves.map((w) => w.c) },
    uDeep: { value: new THREE.Color("#0b2630") },
    uShallow: { value: new THREE.Color("#1d5a60") },
    uFoam: { value: new THREE.Color("#eef3ec") },
    uCrest: { value: new THREE.Color("#3fa59c") },
    uSunDir: { value: new THREE.Vector3(-0.5, 0.8, 0.4).normalize() },
    uSunColor: { value: new THREE.Color("#f6e7c2") },
    uStorm: { value: 0 },
    uFlash: { value: 0 },
    uFogColor: { value: new THREE.Color(SEA_FOG) },
    uCam: { value: new THREE.Vector3() },
    uBoardA: { value: new THREE.Vector2(BOARD_ORIGIN.mine.x, BOARD_ORIGIN.mine.z) },
    uBoardB: { value: new THREE.Vector2(BOARD_ORIGIN.enemy.x, BOARD_ORIGIN.enemy.z) },
    uIsles: { value: Array.from({ length: MAX_ISLES }, () => new THREE.Vector3(OFF_BOARD, OFF_BOARD, 0)) },
  };
}

const VERTEX = `
uniform float uTime; uniform vec4 uWaves[3]; uniform float uSpeeds[3]; uniform vec3 uIsles[${MAX_ISLES}];
varying vec3 vPos; varying vec3 vNormal; varying float vCrest;
float calm(vec2 q) {
  vec2 d = max(abs(q) - vec2(${CALM_HALF_X.toFixed(2)}, ${CALM_HALF_Z.toFixed(2)}), 0.);
  float s = clamp(length(d) / ${CALM_FADE.toFixed(2)}, 0., 1.);
  float f = ${CALM.toFixed(2)} + ${(1 - CALM).toFixed(2)} * s * s * (3. - 2. * s);
  for (int i = 0; i < ${MAX_ISLES}; i++) {
    vec3 isle = uIsles[i];
    float e = clamp(max(length(q - isle.xy) - isle.z, 0.) / ${ISLE_FADE.toFixed(2)}, 0., 1.);
    f = min(f, ${ISLE_CALM.toFixed(2)} + ${(1 - ISLE_CALM).toFixed(2)} * e * e * (3. - 2. * e));
  }
  return f;
}
void main() {
  vec3 p = position.xzy; p.z = -p.z;
  vec3 pos = p; vec3 tx = vec3(1.,0.,0.); vec3 tz = vec3(0.,0.,1.); float crest = 0.;
  float amp = calm(p.xz);
  for (int i = 0; i < 3; i++) {
    vec4 w = uWaves[i]; float f = w.z * (dot(w.xy, p.xz) - uSpeeds[i] * uTime);
    pos.y += amp * w.w * sin(f);
    pos.xz += w.xy * amp * w.w * cos(f) * 0.6;
    float d = amp * w.w * w.z * cos(f);
    tx.y += w.x * d; tz.y += w.y * d;
    crest += amp * sin(f) * w.w;
  }
  vNormal = normalize(cross(tz, tx));
  vPos = pos; vCrest = crest;
  gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.0);
}`;

const FRAGMENT = `
uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uFoam; uniform vec3 uCrest; uniform vec3 uFogColor; uniform vec3 uCam;
uniform vec3 uSunDir; uniform vec3 uSunColor; uniform float uStorm; uniform float uFlash; uniform vec3 uIsles[${MAX_ISLES}];
uniform float uTime; uniform float uFogReveal; uniform vec2 uAim; uniform vec2 uHover; uniform vec2 uBoardA; uniform vec2 uBoardB;
varying vec3 vPos; varying vec3 vNormal; varying float vCrest;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y); }
float board(vec2 p, vec2 o) {
  vec2 q = p - o; if (q.x < 0. || q.y < 0. || q.x > 10. || q.y > 10.) return 0.;
  vec2 g = abs(fract(q) - 0.5); float l = smoothstep(0.47, 0.5, max(g.x, g.y));
  float edge = smoothstep(9.93, 10., max(q.x, q.y)) + (1. - smoothstep(0., 0.07, min(q.x, q.y)));
  return clamp(l * 0.55 + edge, 0., 1.);
}
float shore(vec2 p) {
  float f = 0.;
  for (int i = 0; i < ${MAX_ISLES}; i++) {
    vec3 isle = uIsles[i];
    float d = length(p - isle.xy) - isle.z * 0.78;
    f = max(f, (1. - smoothstep(0., 0.55, d)) * smoothstep(-0.6, -0.2, d));
  }
  return f;
}
void main() {
  vec3 n = normalize(vNormal);
  vec3 v = normalize(uCam - vPos);
  vec3 sun = normalize(uSunDir);
  float fres = pow(1. - max(dot(n, v), 0.), 4.);
  float depth = clamp(0.62 - vCrest * 2.6, 0., 1.);
  vec3 col = mix(uShallow, uDeep, depth);
  float back = pow(max(dot(-v, sun) * 0.5 + 0.5, 0.), 2.);
  float lift = smoothstep(0.02, 0.2, vCrest);
  col = mix(col, uCrest, lift * (0.35 + 0.45 * back));
  col = mix(col, uFogColor * 0.9, fres * 0.55);
  vec3 r = reflect(-v, n);
  float sd = max(dot(r, sun), 0.);
  float glint = pow(sd, 90.) * 0.55 + pow(sd, 900.) * 2.2;
  col += uSunColor * glint * (1. - 0.6 * uStorm);
  float n1 = 0.55 * noise(vPos.xz * 2.4 + vec2(uTime * 0.16, uTime * 0.09)) + 0.45 * noise(vPos.xz * 6.1 - uTime * 0.25);
  float streak = noise(vec2(vPos.x * 0.6 + vPos.z * 2.4, vPos.z * 0.5 - uTime * 0.12));
  float foam = smoothstep(0.62, 0.82, n1) * smoothstep(0.07, 0.2, vCrest);
  foam = max(foam, smoothstep(0.82, 0.95, streak) * smoothstep(0.02, 0.14, vCrest) * 0.45);
  float sh = shore(vPos.xz);
  float lace = smoothstep(0.3, 0.6, noise(vPos.xz * 2.8 + uTime * 0.3));
  foam = max(foam, sh * lace * (0.7 + 0.3 * sin(uTime * 1.6 + sh * 6.)));
  col = mix(col, uFoam, clamp(foam, 0., 1.) * 0.8);
  float ga = board(vPos.xz, uBoardA);
  float gb = board(vPos.xz, uBoardB);
  col = mix(col, vec3(0.93, 0.9, 0.82), (ga + gb) * 0.55);
  vec2 hov = abs(vPos.xz - uHover);
  if (hov.x < 0.5 && hov.y < 0.5) col = mix(col, vec3(1.0), 0.28);
  vec2 aim = abs(vPos.xz - uAim);
  if (aim.x < 0.5 && aim.y < 0.5) col = mix(col, vec3(1.0, 0.82, 0.35), 0.35 + 0.2 * sin(uTime * 6.));
  vec2 q = vPos.xz - uBoardB;
  if (q.x > -0.4 && q.y > -0.4 && q.x < 10.4 && q.y < 10.4) {
    float edge = q.x - uFogReveal * 12.;
    float mist = smoothstep(-0.8, 0.8, edge) * (0.55 + 0.35 * noise(vPos.xz * 0.9 + vec2(uTime * 0.15, 0.)));
    col = mix(col, vec3(0.2, 0.26, 0.3), mist * 0.6);
  }
  col *= 1. - 0.28 * uStorm;
  col += vec3(0.55, 0.62, 0.75) * uFlash * (0.25 + 0.5 * fres);
  float d = length(uCam - vPos);
  col = mix(col, uFogColor * (1. - 0.25 * uStorm), smoothstep(${FOG_NEAR.toFixed(1)}, ${FOG_FAR.toFixed(1)}, d));
  gl_FragColor = vec4(col, 1.);
  #include <colorspace_fragment>
}`;

export function createSeaMaterial(uniforms: SeaUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT });
}
