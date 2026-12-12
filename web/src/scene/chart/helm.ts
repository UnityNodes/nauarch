import { steer, type Helm, type Vec } from "@/world/world";
import { aground, holdCourse, rams, type Hull } from "./collide";

const DETOUR_STEP = Math.PI / 12;
const DETOUR_TRIES = 10;
const TURN_RATE = 3.2;

export interface Voyage {
  readonly helm: Helm;
  readonly side: number;
  readonly stopped: boolean;
}

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

function blocked(from: Vec, to: Vec, heading: number, length: number, others: readonly Hull[], was: number): boolean {
  return aground(from, to, heading, length, was) || rams(from, to, length, others);
}

function detour(h: Helm, target: Vec, stride: number, dt: number, length: number, others: readonly Hull[], side: number): Voyage | null {
  const bearing = Math.atan2(target.y - h.pos.y, target.x - h.pos.x);
  const sides = side === 0 ? [1, -1] : [side, -side];
  for (let k = 1; k <= DETOUR_TRIES; k++) {
    for (const s of sides) {
      const a = bearing + s * k * DETOUR_STEP;
      const to = { x: h.pos.x + Math.cos(a) * stride, y: h.pos.y + Math.sin(a) * stride };
      const turn = wrap(a - h.heading);
      const heading = h.heading + Math.max(-TURN_RATE * dt, Math.min(TURN_RATE * dt, turn));
      if (blocked(h.pos, to, a, length, others, h.heading) || aground(h.pos, to, heading, length, h.heading)) continue;
      return { helm: { pos: to, heading, target }, side: s, stopped: false };
    }
  }
  return null;
}

export function sail(h: Helm, dt: number, length: number, others: readonly Hull[], side = 0, turnDt = dt): Voyage {
  const moved = steer(h, dt, [], turnDt);
  if (moved.pos === h.pos ? !aground(h.pos, h.pos, moved.heading, length, h.heading) : !blocked(h.pos, moved.pos, moved.heading, length, others, h.heading)) return { helm: moved, side: 0, stopped: false };
  const target = h.target;
  const stride = Math.hypot(moved.pos.x - h.pos.x, moved.pos.y - h.pos.y);
  const around = target ? detour(h, target, stride, turnDt, length, others, side) : null;
  if (around) return around;
  const keep = target && holdCourse(h.pos, target, length, others) ? target : null;
  const heading = aground(h.pos, h.pos, moved.heading, length, h.heading) ? h.heading : moved.heading;
  return { helm: { pos: h.pos, heading, target: keep }, side: 0, stopped: true };
}
