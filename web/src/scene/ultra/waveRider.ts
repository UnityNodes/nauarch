import * as THREE from "three";
import type { Placement, UltraEngine } from "./UltraEngine";

const PROBES_PER_HULL = 4;
const MAX_HULLS = 60;
const SETTLE_S = 0.35;
const TILT_LIMIT = 0.32;

interface Hull {
  readonly float: THREE.Object3D;
  readonly length: number;
  readonly beam: number;
  y: number;
  pitch: number;
  roll: number;
}

const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _yaw = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

export class WaveRider {
  readonly #engine: UltraEngine;
  readonly #at: Placement;
  readonly #hulls: Hull[] = [];
  readonly #points = new Float32Array(MAX_HULLS * PROBES_PER_HULL * 2);
  #layout = 0;
  #sent: Hull[] = [];
  #sentTag = -1;

  constructor(engine: UltraEngine, at: Placement) {
    this.#engine = engine;
    this.#at = at;
  }

  track(float: THREE.Object3D, length: number, beam: number): () => void {
    const hull: Hull = { float, length, beam, y: 0, pitch: 0, roll: 0 };
    this.#hulls.push(hull);
    this.#layout++;
    return () => {
      const i = this.#hulls.indexOf(hull);
      if (i >= 0) this.#hulls.splice(i, 1);
      this.#layout++;
    };
  }

  #toWater(v: THREE.Vector3): THREE.Vector3 {
    const at = this.#at;
    _yaw.setFromAxisAngle(UP, at.yaw);
    return v.applyQuaternion(_yaw).multiplyScalar(at.scale).add(at.origin);
  }

  update(dt: number, tilt = true): void {
    this.#ingest(dt, tilt);
    const hulls = this.#hulls.filter((h) => h.float.parent).slice(0, MAX_HULLS);
    let k = 0;
    for (const h of hulls) {
      const parent = h.float.parent as THREE.Object3D;
      parent.updateWorldMatrix(true, false);
      parent.matrixWorld.decompose(_pos, _q, _scale);
      const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(_q).setY(0).normalize();
      const side = new THREE.Vector3(-fwd.z, 0, fwd.x);
      const half = h.length / 2;
      const beam = h.beam / 2;
      const marks = [fwd.clone().multiplyScalar(half), fwd.clone().multiplyScalar(-half), side.clone().multiplyScalar(beam), side.clone().multiplyScalar(-beam)];
      for (const m of marks) {
        const w = this.#toWater(m.add(_pos).setY(0));
        this.#points[k++] = w.x;
        this.#points[k++] = w.z;
      }
    }
    this.#sent = hulls;
    this.#sentTag = this.#layout;
    this.#engine.probeWater(this.#points, k / 2, this.#layout);
  }

  #ingest(dt: number, tilt: boolean): void {
    const got = this.#engine.waterHeights;
    if (got.tag !== this.#sentTag || got.count < this.#sent.length * PROBES_PER_HULL) return;
    const ease = 1 - Math.exp(-dt / SETTLE_S);
    const scale = this.#at.scale;
    this.#sent.forEach((h, i) => {
      const at = (j: number): number => (got.data[(i * PROBES_PER_HULL + j) * 4] ?? 0) / scale;
      const bow = at(0);
      const stern = at(1);
      const port = at(2);
      const star = at(3);
      const y = (bow + stern + port + star) / 4;
      const pitch = THREE.MathUtils.clamp(Math.atan2(bow - stern, h.length), -TILT_LIMIT, TILT_LIMIT);
      const roll = THREE.MathUtils.clamp(-Math.atan2(port - star, h.beam), -TILT_LIMIT, TILT_LIMIT);
      h.y += (y - h.y) * ease;
      h.pitch += (pitch - h.pitch) * ease;
      h.roll += (roll - h.roll) * ease;
      h.float.position.y = h.y;
      h.float.rotation.set(tilt ? h.roll : 0, 0, tilt ? h.pitch : 0, "YXZ");
    });
  }
}
