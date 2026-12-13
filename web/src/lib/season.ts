import type { Viewer } from "./chain";

export interface Standing {
  readonly account: string;
  readonly name: string;
  readonly xp: number;
  readonly duel_wins: number;
  readonly bounties: number;
  readonly battles: number;
}

import type { PrizeFields } from "./prize";

export interface SeasonView extends PrizeFields {
  readonly season: number;
  readonly current: number;
  readonly height: number;
  readonly starts_at: number;
  readonly ends_at: number;
  readonly podium: readonly string[];
  readonly by_xp: readonly Standing[];
  readonly by_duels: readonly Standing[];
  readonly claimed?: readonly string[];
}

export interface BountyView {
  readonly kind: string;
  readonly title: string;
  readonly note: string;
  readonly gold: number;
  readonly xp: number;
  readonly done_in: number | null;
  readonly paid_gold?: number | null;
}

export interface BountyBoard {
  readonly day: number;
  readonly height: number;
  readonly ends_at: number;
  readonly bounties: readonly BountyView[];
}

export function readSeason(viewer: Viewer, season?: number): Promise<SeasonView> {
  return viewer.view<SeasonView>("season", season === undefined ? {} : { season });
}

export function readBounties(viewer: Viewer, accountId: string): Promise<BountyBoard> {
  return viewer.view<BountyBoard>("bounties", { account_id: accountId });
}

export function daysLeft(s: { readonly height: number; readonly starts_at: number; readonly ends_at: number }, days: number): number {
  const span = s.ends_at - s.starts_at;
  if (span <= 0) return 0;
  return Math.max(0, ((s.ends_at - s.height) / span) * days);
}

export function timeLeftText(days: number): string {
  const minutes = Math.max(1, Math.round(days * 24 * 60));
  const d = Math.floor(minutes / (24 * 60));
  const h = Math.floor((minutes % (24 * 60)) / 60);
  const m = minutes % 60;
  if (d >= 1) return `${d}d ${h}h left`;
  return h >= 1 ? `${h}h ${m}m left` : `${m}m left`;
}

export function podiumPlace(s: SeasonView, accountId: string): number {
  const i = s.by_xp.findIndex((x) => x.account === accountId);
  return i >= 0 && i < s.podium.length ? i : -1;
}

export function boardTimeLeft(board: BountyBoard): string {
  return timeLeftText(daysLeft({ height: board.height, starts_at: board.day * (board.ends_at / (board.day + 1)), ends_at: board.ends_at }, 1));
}

export function jobMode(kind: string | null | undefined): "friend" | "nauarch" {
  return kind === "duel" ? "friend" : "nauarch";
}

export function barkeepJob(board: BountyBoard): BountyView | null {
  const open = board.bounties.filter((b) => b.done_in === null);
  const pool = open.length > 0 ? open : board.bounties;
  return pool[board.day % Math.max(1, pool.length)] ?? null;
}

const DAY_MS = 86_400_000;

export function seasonSpan(s: { readonly height: number; readonly starts_at: number; readonly ends_at: number }, days: number, nowMs: number): string {
  const span = s.ends_at - s.starts_at;
  if (span <= 0) return "";
  const msPerBlock = (days * DAY_MS) / span;
  const fmt = (h: number): string => new Date(nowMs + (h - s.height) * msPerBlock).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return `${fmt(s.starts_at)} – ${fmt(s.ends_at)}`;
}
