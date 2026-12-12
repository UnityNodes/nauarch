import * as THREE from "three";
import { fbm, ridged } from "@/ocean/scene/noise.js";

const SEGMENTS = 360;
const RADIUS = 5200;
const DEPTH_OUT = 900;
const DEPTH_IN = 700;
const BASE = -30;
const PEAK = 760;
const ROCK = "#55606a";

function heightAt(theta: number): number {
  const cx = Math.cos(theta) * 3;
  const cz = Math.sin(theta) * 3;
  const ridge = ridged(cx + 11, cz - 4, 5, 21);
  const mass = fbm(cx * 0.6 + 2, cz * 0.6 + 7, 3, 22);
  const open = THREE.MathUtils.smoothstep(mass, 0.32, 0.55);
  return 60 + (PEAK * ridge * 0.8 + 140 * mass) * open;
}

export function horizonRange(): THREE.Mesh {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= SEGMENTS; i++) {
    const t = (i / SEGMENTS) * Math.PI * 2;
    const c = Math.cos(t);
    const s = Math.sin(t);
    const h = heightAt(t);
    pos.push(c * (RADIUS + DEPTH_OUT), BASE, s * (RADIUS + DEPTH_OUT));
    pos.push(c * RADIUS, h, s * RADIUS);
    pos.push(c * (RADIUS - DEPTH_IN), BASE, s * (RADIUS - DEPTH_IN));
    if (i < SEGMENTS) {
      const a = i * 3;
      const b = a + 3;
      idx.push(a, b, a + 1, b, b + 1, a + 1, a + 1, b + 1, a + 2, b + 1, b + 2, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: ROCK, roughness: 0.95, side: THREE.DoubleSide }));
  m.frustumCulled = false;
  return m;
}
