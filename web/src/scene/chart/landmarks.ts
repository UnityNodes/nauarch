import type { ScanModel } from "./scans";
import { chartShape } from "./shape";
import type { Site } from "./sites";

export interface Fitted {
  readonly model: ScanModel;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly height: number;
}

type Spot = readonly [model: ScanModel, along: number, across: number, height: number, turn: number];

const TAVERN: readonly Spot[] = [
  ["garden_gnome", 2.5, -12.5, 13, 0.9],
  ["garden_gnome", 14.5, -4.2, 3.4, 0.2],
  ["garden_gnome", 14.2, 4.6, 3.1, -0.5],
  ["garden_gnome", -5.5, -10.5, 2.8, 2.4],
  ["garden_gnome", -9.5, 8.5, 3.2, -2.2],
  ["garden_gnome", 9.5, 9.8, 2.6, -1.4],
  ["wooden_picnic_table", -10.5, -5.5, 1.9, 0.4],
  ["wooden_picnic_table", -2.5, 11.5, 1.9, 1.3],
  ["wine_barrel_01", -5.5, 10.5, 2.2, 0],
  ["wine_barrel_01", -7, 9.6, 2.2, 0.7],
  ["wine_barrel_01", -6.2, 11.6, 2.2, 1.9],
  ["standing_chalkboard_01", 13.5, -8.5, 3.6, 0.3],
];

const BEACON: readonly Spot[] = [
  ["standing_chalkboard_01", 9.5, 0, 4.2, 0],
  ["standing_chalkboard_01", 8.2, -5, 4.2, -0.45],
  ["standing_chalkboard_01", 8.2, 5, 4.2, 0.45],
  ["lifebuoy", 6.5, 8.5, 1.6, 1.2],
  ["wooden_lantern_01", 10.5, 2.6, 1.6, 0],
  ["wooden_lantern_01", 10.5, -2.6, 1.6, 0],
];

const YARD: readonly Spot[] = [
  ["wooden_barrels_01", -6, -10.5, 2.4, 0.6],
  ["wooden_crate_01", -2.6, -12, 1.6, 0.2],
  ["wooden_crate_01", -1.2, -12.6, 1.3, 0.9],
  ["wine_barrel_01", 12, -9, 2.2, 0],
  ["wooden_crate_01", 13.5, -9.6, 1.4, 0.4],
  ["lifebuoy", 15, 6, 1.6, 0.3],
];

const HIDEOUT: readonly Spot[] = [
  ["treasure_chest", 1, -5.2, 1.8, 0.5],
  ["wooden_barrels_01", -1.5, 5.4, 2.4, 0.2],
  ["wooden_crate_01", 2.2, 5.8, 1.5, 0.8],
  ["wooden_crate_01", 3.4, 6.6, 1.2, 0.1],
  ["wooden_lantern_01", 3.6, -4, 1.4, 0],
];

const SPOTS: Partial<Record<Site["model"], readonly Spot[]>> = { tavern: TAVERN, yard: YARD, hideout: HIDEOUT };

const OFFSHORE_BUOYS = 3;
const BUOY_REACH = 46;

export function spotsFor(site: Site, beacon: boolean): readonly Spot[] {
  if (site.model === "lighthouse") return beacon ? BEACON : [];
  return SPOTS[site.model] ?? [];
}

export function fittedAround(site: Site, spots: readonly Spot[]): Fitted[] {
  const c = Math.cos(site.yaw);
  const n = Math.sin(site.yaw);
  return spots.map(([model, a, b, height, turn]) => {
    const x = site.x + a * c + b * n;
    const z = site.z - a * n + b * c;
    return { model, x, y: Math.max(site.y, chartShape(x, z)), z, yaw: site.yaw + turn, height };
  });
}

export function buoysOff(site: Site): Fitted[] {
  const out: Fitted[] = [];
  const face = -site.yaw;
  for (let k = 0; k < OFFSHORE_BUOYS; k++) {
    const a = face + (k - 1) * 0.5;
    for (let r = BUOY_REACH; r < BUOY_REACH * 4; r += 6) {
      const x = site.x + Math.cos(a) * r;
      const z = site.z + Math.sin(a) * r;
      if (chartShape(x, z) < -8) {
        out.push({ model: "ocean_buoy", x, y: -1.2, z, yaw: a, height: 5 });
        break;
      }
    }
  }
  return out;
}
