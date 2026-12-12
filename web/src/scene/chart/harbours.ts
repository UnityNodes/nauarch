import { PLACES, type Place, type Vec } from "@/world/world";
import { CHART_SCALE, ISLES, PLACE_KIND, toChart } from "./shape";

const SHORE_SHARE = 1.25;
const SHORE_PAD = 30;

interface Harbour {
  readonly place: Place;
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

function harbourOf(place: Place): Harbour | null {
  const kind = PLACE_KIND[place.kind];
  const isles = ISLES.filter((i) => i.kind === kind).map((i) => ({ ...toChart(i.x, i.z), r: i.r / CHART_SCALE }));
  const isle = isles.reduce<(typeof isles)[number] | null>((a, b) => (a && Math.hypot(a.x - place.x, a.y - place.y) <= Math.hypot(b.x - place.x, b.y - place.y) ? a : b), null);
  return isle ? { place, x: isle.x, y: isle.y, r: isle.r * SHORE_SHARE + SHORE_PAD } : null;
}

const HARBOURS: readonly Harbour[] = PLACES.flatMap((p) => harbourOf(p) ?? []);

export function placeNear(at: Vec): Place | null {
  let best: Place | null = null;
  let bestGap = 0;
  const consider = (place: Place, d: number, r: number): void => {
    const gap = d / r - 1;
    if (gap <= bestGap) {
      best = place;
      bestGap = gap;
    }
  };
  for (const p of PLACES) consider(p, Math.hypot(p.x - at.x, p.y - at.y), p.reach);
  for (const h of HARBOURS) consider(h.place, Math.hypot(h.x - at.x, h.y - at.y), h.r);
  return best;
}
