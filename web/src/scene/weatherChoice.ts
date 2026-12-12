import type { MoodName } from "./moods";

export const SEA_DAYS: readonly MoodName[] = ["squall", "sunbreak", "gale", "nightfall", "squall", "squall", "sunbreak", "squall"];

export function randomSeaDay(rng: () => number = Math.random): number {
  return Math.floor(rng() * SEA_DAYS.length) % SEA_DAYS.length;
}

export function seaDayForBattle(gameId: number | null, pick: number): number {
  if (gameId === null) return pick;
  return ((gameId % SEA_DAYS.length) + SEA_DAYS.length) % SEA_DAYS.length;
}

export function moodFor(day: number | null): MoodName {
  const i = day === null ? 0 : Math.abs(Math.trunc(day)) % SEA_DAYS.length;
  return SEA_DAYS[i] ?? "squall";
}
