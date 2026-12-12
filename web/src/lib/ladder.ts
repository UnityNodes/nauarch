import type { TierView, TreasuryView } from "./views";

export const TOP_TIER = 3;

const FALLBACK: readonly TierView[] = [
  { tier: 0, title: "Lieutenant", name: "Lieutenant Brack", entry: "", bounty: "" },
  { tier: 1, title: "Commodore", name: "Commodore Hale", entry: "", bounty: "" },
  { tier: 2, title: "Vice-Admiral", name: "Vice-Admiral Sorn", entry: "", bounty: "" },
  { tier: 3, title: "Nauarch", name: "The Nauarch", entry: "", bounty: "" },
];

const BLURB: readonly string[] = [
  "The youngest captain in his navy. Fires wide and panics when hit, but his gold is real.",
  "Fights by regulation and hunts from the Admiralty map.",
  "The Nauarch's right hand. Reads the map and your own habits.",
  "The admiral himself. Everything his captains know, and the treasury behind them.",
];

export const PATROL_CLASS: readonly number[] = [2, 3, 4, 4];

export function tiersOf(t: TreasuryView | null): readonly TierView[] {
  return t?.tiers && t.tiers.length === FALLBACK.length ? t.tiers : FALLBACK;
}

export function tierOf(t: TreasuryView | null, tier: number): TierView {
  const all = tiersOf(t);
  return all[Math.max(0, Math.min(all.length - 1, tier))] as TierView;
}

export function blurbOf(tier: number): string {
  return BLURB[Math.max(0, Math.min(BLURB.length - 1, tier))] as string;
}

export function unlocked(ladder: number, tier: number): boolean {
  return tier <= ladder;
}

export function lockNote(t: TreasuryView | null, tier: number): string {
  return `Beat ${tierOf(t, tier - 1).name} first`;
}
