export type Status = "Playing" | "Revealing" | "Finished" | "Waiting";
export type ShotResult = "Pending" | "Hit" | "Miss";
export type ShotSource = "Player" | "Model" | "ModelFallback" | "Deterministic";

export interface GameView {
  id: number;
  mode: "VsNauarch" | "PvP";
  tier?: number;
  a: string;
  b: string;
  root_a: string | null;
  root_b: string | null;
  status: Status;
  turn: string;
  deadline_block: number;
  winner: string | null;
  finish_reason: string | null;
  hits_on_a: number;
  hits_on_b: number;
  shots: number;
  pending_index: number | null;
  revealed_a: boolean;
  revealed_b: boolean;
  fleet_a?: string | null;
  scored?: boolean;
  fleet_b?: string | null;
  created_block: number;
  stake: string;
}

export interface ShotView {
  n: number;
  by: string;
  index: number;
  result: ShotResult;
  block: number;
  source: ShotSource;
}

export interface PlayerView {
  account_id: string;
  nickname: string | null;
  display_name: string;
  gold: string;
  games_vs_nauarch: number;
  wins: number;
  losses: number;
  last_result: string | null;
  fav_zone: string | null;
  flagship: string;
  ladder: number;
}

export interface PublicMove {
  kind: string;
  source: string;
  line: string | null;
  tx: string | null;
  at: number;
}

export interface AnswerRow {
  idx: number;
  cell: number;
  salt: string;
  proof: string[];
  tx: string | null;
}

export interface ProofsView {
  game: GameView;
  history: ShotView[];
  nauarch: {
    root: string | null;
    answers: AnswerRow[];
    reveal: { cells: string; salts: string[]; tx: string | null } | null;
    moves: PublicMove[];
    sunk: number[][];
    aims: AimRow[];
  };
}

export interface AimRow {
  cell: number;
  plan: "finish" | "chart" | "profile" | "density";
  share: number;
  at: number;
}

export const SHIP_CELLS = 20;

export interface TierView {
  tier: number;
  title: string;
  name: string;
  entry: string;
  bounty: string;
}

export interface TreasuryView {
  account: string;
  balance: string;
  entry: string;
  bounty: string;
  threshold: string;
  tiers?: TierView[];
  cove_finders?: number;
}

export interface AdmiraltyView {
  heat: number[];
  boards_counted: number;
  day: number;
}

export interface ShipStatsView {
  token_id: string;
  owner_id: string;
  captain: string;
  class: string;
  rank: string;
  xp: number;
  next_rank_xp: number | null;
  wins: number;
  losses: number;
  sunk: number;
  frozen: boolean;
}

export interface EconomySettings {
  base_entry: string;
  entry_threshold: string;
  bounty_bps: number;
  bounty_cap: string;
}

export interface ConfigView {
  owner: string;
  nauarch: string;
  games: number;
  players: number;
  settings: EconomySettings & Record<string, unknown>;
}
