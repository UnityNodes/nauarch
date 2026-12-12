import * as THREE from "three";
import { describe, expect, test } from "vitest";
import { chartShape, ISLES, toChart } from "./shape";
import { battleSpot } from "./spot";

const BOARDS = { minX: -12, maxX: 12, minZ: -9, maxZ: 6 };
const SAMPLE = 0.5;

function landOnBoards(origin: THREE.Vector3, scale: number, yaw: number): number {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  let worst = -Infinity;
  for (let x = BOARDS.minX; x <= BOARDS.maxX; x += SAMPLE)
    for (let z = BOARDS.minZ; z <= BOARDS.maxZ; z += SAMPLE) {
      const p = new THREE.Vector3(x, 0, z).applyQuaternion(q).multiplyScalar(scale).add(origin);
      worst = Math.max(worst, chartShape(p.x, p.z));
    }
  return worst;
}

describe("battle spot", () => {
  test.each(ISLES.map((isle, n) => [n, isle] as const))("no land reaches the boards when a battle starts beside island %i", (_, isle) => {
    for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const at = toChart(isle.x + Math.cos(a) * isle.r * 1.6, isle.z + Math.sin(a) * isle.r * 1.6);
      const spot = battleSpot({ x: at.x, y: at.y, h: a + Math.PI });
      if (!spot) continue;
      expect(landOnBoards(spot.origin, spot.scale, spot.yaw)).toBeLessThan(-2);
    }
  });
});
