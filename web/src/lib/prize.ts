export interface PrizeRow {
  readonly account: string;
  readonly name: string;
  readonly points: number;
  readonly wins: number;
}

export interface PrizeWinner {
  readonly account: string;
  readonly name: string;
  readonly ugnot: number;
}

export interface PrizeFields {
  readonly prize?: number;
  readonly prize_paid?: boolean;
  readonly prize_returned?: number;
  readonly prize_fund?: number;
  readonly prize_min_wins?: number;
  readonly prize_winners?: readonly PrizeWinner[];
  readonly by_prize?: readonly PrizeRow[];
}

const UGNOT = 1_000_000;

export function gnotText(ugnot: number): string {
  const whole = Math.floor(ugnot / UGNOT);
  const frac = String(ugnot % UGNOT).padStart(6, "0").replace(/0+$/, "");
  return `${whole.toLocaleString("en-US")}${frac ? `.${frac}` : ""} GNOT`;
}

export function prizeHeadline(s: PrizeFields): string | null {
  if (s.prize === undefined) return null;
  if (s.prize <= 0) return s.prize_fund ? `No GNOT prize is set for this season. The open prize fund holds ${gnotText(s.prize_fund)}.` : "No GNOT prize is set for this season.";
  if (s.prize_paid) return `This season's ${gnotText(s.prize)} prize is settled.`;
  return `${gnotText(s.prize)} prize, fixed before the season began.`;
}

export function prizeRules(s: PrizeFields): string {
  return `Split 50/30/20 among the top three by prize points. Points come only from wins against the Nauarch's side with a fleet the realm proved legal: that win's XP times the rung (Brack 1, Hale 2, Sorn 3, the Nauarch 4). A captain needs ${s.prize_min_wins ?? 3} such wins. Duels and losses earn none, playing costs no GNOT, and a place nobody takes goes back to the fund.`;
}
