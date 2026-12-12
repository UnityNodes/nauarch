import type { ShipLook } from "@/scene/types";
import type { Viewer } from "./chain";
import { readCabin } from "./relics";
import type { KeyValue } from "./storage";

export interface SkinLook extends ShipLook {
  readonly title: string;
  readonly perks?: readonly string[];
}

const LOOKS: Readonly<Record<string, SkinLook>> = {
  brine: { title: "Brine", sail: "#e8f3f2", flag: "#3fb6c9", trail: "#cfe9ee" },
  coral: { title: "Coral", sail: "#f2a58e", flag: "#ff6a3d", hull: "#ffc2ae", trail: "#ff9a7a" },
  ghost: { title: "Ghost", perks: ["Spectral glow"], rig: "ghost", sail: "#c9d6dc", flag: "#f4f7f8", hull: "#9fb0b8", trail: "#e6f2f7" },
  "night-watch": {
    title: "Night watch",
    perks: ["Lanterns"],
    sail: "#2d4673",
    flag: "#ffb347",
    hull: "#9a6a48",
    trail: "#ffc46b",
    lights: { color: "#ffb347", at: ["lanterns"] },
  },
  gilded: {
    title: "Gilded",
    perks: ["Gold finish", "Gold glints"],
    sail: "#fff4d8",
    flag: "#b3123f",
    hull: "#f4d77a",
    trail: "#ffe08a",
    finish: { metal: 0.6, rough: 0.24, glow: "#6b5512", glowPower: 0.4, sailGlow: 0.1 },
    aura: { color: "#ffe08a", rate: 0.9 },
  },
  storm: {
    title: "Storm",
    perks: ["Steel finish", "St Elmo's fire"],
    sail: "#3e5566",
    flag: "#7fe0d0",
    hull: "#8aa0ad",
    trail: "#9ff0e0",
    finish: { metal: 0.45, rough: 0.35, glow: "#0d3a40", glowPower: 0.35 },
    lights: { color: "#7ff6e6", at: ["mastheads"], flicker: true },
    aura: { color: "#c6fbff", rate: 0.6 },
  },
  admiral: {
    title: "Admiral",
    perks: ["Lanterns", "Masthead lights", "Gold glow"],
    sail: "#9b1636",
    flag: "#ffcf5a",
    hull: "#8a4630",
    trail: "#ffcf5a",
    finish: { metal: 0.35, rough: 0.4, glow: "#7a4a00", glowPower: 0.4, sailGlow: 0.18 },
    lights: { color: "#ffd36b", at: ["lanterns", "mastheads"] },
    aura: { color: "#ffd36b", rate: 2.2 },
  },
  kraken: {
    title: "Kraken",
    perks: ["Green lanterns"],
    sail: "#3b2a4d",
    flag: "#9be15d",
    hull: "#2c3d3a",
    trail: "#b6f27a",
    lights: { color: "#9be15d", at: ["lanterns"], flicker: true },
  },
  ember: {
    title: "Ember",
    perks: ["Ember glow"],
    sail: "#ffd2a1",
    flag: "#ff3d2e",
    hull: "#5a2216",
    trail: "#ff7a3d",
    finish: { metal: 0.2, rough: 0.5, glow: "#7a1a00", glowPower: 0.45, sailGlow: 0.12 },
    aura: { color: "#ff8a3d", rate: 1.4 },
  },
  abyss: {
    title: "Abyss",
    perks: ["Steel finish", "Masthead lights", "Deep glow"],
    sail: "#0f2a3d",
    flag: "#56f0ff",
    hull: "#0b1720",
    trail: "#56f0ff",
    finish: { metal: 0.55, rough: 0.3, glow: "#004a5a", glowPower: 0.5, sailGlow: 0.2 },
    lights: { color: "#56f0ff", at: ["lanterns", "mastheads"], flicker: true },
    aura: { color: "#8ff6ff", rate: 1.8 },
  },
  "season-gold": { title: "Season gold", perks: ["Gold finish", "Laurel glow"], sail: "#ffe9a8", flag: "#d4a017", hull: "#8a5a1a", trail: "#ffe08a", finish: { metal: 0.65, rough: 0.22, glow: "#6b5512", glowPower: 0.45, sailGlow: 0.14 }, aura: { color: "#ffe08a", rate: 2 } },
  "season-silver": { title: "Season silver", perks: ["Silver finish"], sail: "#eef2f5", flag: "#9fb3c8", hull: "#5c6b78", trail: "#dfe8f0", finish: { metal: 0.6, rough: 0.25, glow: "#2a3640", glowPower: 0.35 }, aura: { color: "#e6f0ff", rate: 1.4 } },
  "season-bronze": { title: "Season bronze", perks: ["Bronze finish"], sail: "#f3c9a0", flag: "#b8733a", hull: "#5a3a22", trail: "#f0b27a", finish: { metal: 0.5, rough: 0.3, glow: "#4a2a10", glowPower: 0.3 }, aura: { color: "#f0b27a", rate: 1 } },
};

const SOURCES: Readonly<Record<string, string>> = {
  brine: "starter",
  coral: "starter",
  ghost: "starter",
  "night-watch": "Lieutenant",
  gilded: "Captain",
  storm: "Commodore",
  admiral: "Admiral",
  kraken: "shop",
  ember: "shop",
  abyss: "shop",
  "season-gold": "season",
  "season-silver": "season",
  "season-bronze": "season",
};

export function catalogSkins(): readonly string[] {
  return Object.keys(SOURCES);
}

export function skinSource(name: string): string | null {
  return SOURCES[name] ?? null;
}

function hueOf(name: string): number {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

export function skinLook(name: string): SkinLook {
  const known = LOOKS[name];
  if (known) return known;
  const h = hueOf(name);
  return { title: name.replace(/-/g, " "), sail: `hsl(${h} 45% 78%)`, flag: `hsl(${(h + 180) % 360} 70% 55%)` };
}

const slot = (accountId: string): string => `nauarch.skin.${accountId}`;

export function equippedSkin(store: KeyValue, accountId: string, owned: readonly string[]): string | null {
  const name = store.get(slot(accountId));
  return name && owned.includes(name) ? name : null;
}

export function equipSkin(store: KeyValue, accountId: string, name: string | null): void {
  try {
    if (name) store.set(slot(accountId), name);
    else store.remove(slot(accountId));
  } catch {
    return;
  }
}

export async function ownedSkins(viewer: Viewer, accountId: string): Promise<{ readonly all: string[]; readonly owned: string[]; readonly equipped: string | null; readonly tokens: Readonly<Record<string, string>> }> {
  const cabin = await readCabin(viewer, accountId);
  return { all: [...cabin.all], owned: [...cabin.owned], equipped: cabin.relics.equipped, tokens: cabin.tokens };
}
