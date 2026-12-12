export const WORLD_W = 3600;
export const WORLD_H = 2400;
const SHIP_SPEED = 170;
const TURN_RATE = 3.2;
const ARRIVE = 8;
export const ENCOUNTER = 95;
const PATROL_SPEED = 0.22;
const SHORE_CLEAR = 1.2;

export interface Vec {
  readonly x: number;
  readonly y: number;
}

export interface Island {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly size: number;
}

export type PlaceKind = "port" | "admiralty" | "treasury" | "tavern" | "wreck" | "gnomes" | "beacon" | "shipyard" | "smugglers";

export interface Place {
  readonly kind: PlaceKind;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly reach: number;
  readonly veiled?: boolean;
}

interface Patrol {
  readonly id: number;
  readonly cx: number;
  readonly cy: number;
  readonly r: number;
  readonly phase: number;
  readonly tier: number;
}

const OUTER_ISLANDS: readonly Island[] = [
  { x: 420, y: 400, radius: 140, size: 320 },
  { x: 1000, y: 230, radius: 70, size: 160 },
  { x: 1750, y: 260, radius: 90, size: 210 },
  { x: 2700, y: 330, radius: 120, size: 280 },
  { x: 3250, y: 560, radius: 130, size: 300 },
  { x: 300, y: 1250, radius: 110, size: 250 },
  { x: 560, y: 2000, radius: 85, size: 200 },
  { x: 1350, y: 2150, radius: 125, size: 290 },
  { x: 2150, y: 2080, radius: 80, size: 190 },
  { x: 3020, y: 2000, radius: 145, size: 330 },
  { x: 3360, y: 1250, radius: 90, size: 210 },
  { x: 2950, y: 960, radius: 60, size: 140 },
];


export const ISLANDS: readonly Island[] = [
  { x: 1280, y: 1420, radius: 150, size: 340 },
  { x: 2290, y: 900, radius: 110, size: 250 },
  { x: 2380, y: 1530, radius: 125, size: 290 },
  { x: 1660, y: 850, radius: 95, size: 215 },
  { x: 1980, y: 1360, radius: 55, size: 125 },
  { x: 1120, y: 900, radius: 60, size: 140 },
  ...OUTER_ISLANDS,
  { x: 780, y: 1420, radius: 115, size: 260 },
  { x: 2660, y: 700, radius: 85, size: 200 },
  { x: 1760, y: 1930, radius: 120, size: 280 },
  { x: 3300, y: 1660, radius: 110, size: 250 },
];


export const PLACES: readonly Place[] = [
  { kind: "port", name: "Port Brine", x: 1460, y: 1360, reach: 70 },
  { kind: "admiralty", name: "The Admiralty", x: 2160, y: 960, reach: 80 },
  { kind: "treasury", name: "The Nauarch's Keep", x: 2230, y: 1610, reach: 80 },
  { kind: "tavern", name: "Captains' Cay", x: 1780, y: 900, reach: 75 },
  { kind: "wreck", name: "Wreck Shoals", x: 1885, y: 1170, reach: 70 },
  { kind: "gnomes", name: "The Gnome Tavern", x: 950, y: 1350, reach: 80 },
  { kind: "beacon", name: "Bounty Light", x: 2560, y: 820, reach: 75 },
  { kind: "shipyard", name: "Shipwrights' Yard", x: 1880, y: 1780, reach: 80 },
  { kind: "smugglers", name: "Smugglers' Cove", x: 3420, y: 1790, reach: 80, veiled: true },
];

export const PATROLS: readonly Patrol[] = [
  { id: 1, cx: 2000, cy: 1020, r: 150, phase: 0, tier: 0 },
  { id: 2, cx: 1620, cy: 1580, r: 130, phase: 2.1, tier: 0 },
  { id: 3, cx: 2460, cy: 1220, r: 110, phase: 4.2, tier: 1 },
  { id: 4, cx: 760, cy: 760, r: 150, phase: 1.0, tier: 1 },
  { id: 5, cx: 2980, cy: 1560, r: 140, phase: 3.1, tier: 2 },
  { id: 6, cx: 900, cy: 1950, r: 120, phase: 5.2, tier: 2 },
];


export const START: Vec = { x: 1500, y: 1300 };

export function patrolAt(p: Patrol, t: number): { pos: Vec; heading: number } {
  const a = p.phase + t * PATROL_SPEED;
  return { pos: { x: p.cx + Math.cos(a) * p.r, y: p.cy + Math.sin(a) * p.r }, heading: a + Math.PI / 2 };
}

function clampToWorld(v: Vec, margin = 30): Vec {
  return { x: Math.min(WORLD_W - margin, Math.max(margin, v.x)), y: Math.min(WORLD_H - margin, Math.max(margin, v.y)) };
}

export function outOfIslands(v: Vec, islands: readonly Island[] = ISLANDS): Vec {
  for (const i of islands) {
    const dx = v.x - i.x;
    const dy = v.y - i.y;
    const d = Math.hypot(dx, dy);
    const reach = i.radius * SHORE_CLEAR;
    if (d < reach) {
      if (d === 0) return { x: i.x + reach, y: i.y };
      return { x: i.x + (dx / d) * reach, y: i.y + (dy / d) * reach };
    }
  }
  return v;
}

function wrapAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

export interface Helm {
  readonly pos: Vec;
  readonly heading: number;
  readonly target: Vec | null;
}

export function steer(h: Helm, dt: number, islands: readonly Island[] = ISLANDS, turnDt = dt): Helm {
  if (!h.target) return h;
  const dx = h.target.x - h.pos.x;
  const dy = h.target.y - h.pos.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= ARRIVE) return { pos: h.pos, heading: h.heading, target: null };
  const want = Math.atan2(dy, dx);
  const turn = wrapAngle(want - h.heading);
  const maxTurn = TURN_RATE * turnDt;
  const heading = h.heading + Math.max(-maxTurn, Math.min(maxTurn, turn));
  const throttle = Math.max(0.25, Math.cos(Math.min(Math.abs(turn), Math.PI / 2)));
  const step = Math.min(dist, SHIP_SPEED * dt * throttle);
  const next = outOfIslands(clampToWorld({ x: h.pos.x + Math.cos(heading) * step, y: h.pos.y + Math.sin(heading) * step }), islands);
  const blocked = Math.hypot(next.x - h.pos.x, next.y - h.pos.y) < step * 0.2;
  return { pos: next, heading, target: blocked ? null : h.target };
}

export function nearest<T extends Vec>(items: readonly T[], at: Vec, within: (item: T) => number): T | null {
  let best: T | null = null;
  let bestD = Infinity;
  for (const it of items) {
    const d = Math.hypot(it.x - at.x, it.y - at.y);
    if (d <= within(it) && d < bestD) {
      best = it;
      bestD = d;
    }
  }
  return best;
}

const SLOT_SPACINGS = [200, 160, 130, 105] as const;
const SLOT_MARGIN = 120;
const SLOT_CLEAR = 70;
const SLOT_START_CLEAR = 170;
const SLOT_PATROL_BAND = 80;

function slotFree(p: Vec): boolean {
  if (ISLANDS.some((i) => Math.hypot(p.x - i.x, p.y - i.y) < i.radius + SLOT_CLEAR)) return false;
  if (PLACES.some((pl) => Math.hypot(p.x - pl.x, p.y - pl.y) < pl.reach + SLOT_CLEAR)) return false;
  if (PATROLS.some((pa) => Math.abs(Math.hypot(p.x - pa.cx, p.y - pa.cy) - pa.r) < SLOT_PATROL_BAND)) return false;
  return Math.hypot(p.x - START.x, p.y - START.y) >= SLOT_START_CLEAR;
}

function slotsAt(spacing: number): Vec[] {
  const out: Vec[] = [];
  const rowH = spacing * 0.866;
  for (let row = 0, y = SLOT_MARGIN; y <= WORLD_H - SLOT_MARGIN; row++, y += rowH)
    for (let x = SLOT_MARGIN + (row % 2) * (spacing / 2); x <= WORLD_W - SLOT_MARGIN; x += spacing) {
      const p = { x: Math.round(x), y: Math.round(y) };
      if (slotFree(p)) out.push(p);
    }
  return out.sort((a, b) => Math.hypot(a.x - START.x, a.y - START.y) - Math.hypot(b.x - START.x, b.y - START.y));
}

const slotCache = new Map<number, Vec[]>();

export function captainSlots(n: number): Vec[] {
  for (const spacing of SLOT_SPACINGS) {
    const slots = slotCache.get(spacing) ?? slotsAt(spacing);
    slotCache.set(spacing, slots);
    if (slots.length >= n) return slots.slice(0, n);
  }
  return slotCache.get(SLOT_SPACINGS.at(-1) ?? 0) ?? [];
}
