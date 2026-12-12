import { useEffect, useState } from "react";
import { makeViewer } from "@/lib/chain";
import type { AppConfig } from "@/lib/config";
import type { ConfigView } from "@/lib/views";

export interface LeaveFacts {
  readonly duel: boolean;
  readonly answered: number;
  readonly scoredShots: number | null;
  readonly stake: string;
  readonly foe: string;
}

export function answeredShots(shots: number, pending: number | null): number {
  return Math.max(0, shots - (pending === null ? 0 : 1));
}

export function leaveText(f: LeaveFacts): string {
  const early = f.scoredShots !== null && f.answered < f.scoredShots;
  if (f.scoredShots === null) {
    return f.duel
      ? "Leaving strikes your colours. A duel that already counts is lost; a shorter one ends without a win or a loss."
      : `Leaving strikes your colours. A battle that already counts is lost and your ${f.stake} gold entry goes to his treasury; a shorter one ends unscored and your entry comes back.`;
  }
  if (f.duel) {
    return early ? `Fewer than ${f.scoredShots} shots have been answered, so leaving ends the duel without a win or a loss.` : "Leaving strikes your colours. The duel counts as lost, unless your friend then fails to open their board in time.";
  }
  if (early) return `Fewer than ${f.scoredShots} shots have been answered, so leaving ends the battle unscored and your ${f.stake} gold entry comes back to you.`;
  return `Leaving strikes your colours. The battle counts as lost and your ${f.stake} gold entry goes to his treasury.`;
}

export function stakesText(bounty: string, stake: string, scoredShots: number | null): string {
  const after = scoredShots === null ? " once the battle counts" : ` once ${scoredShots} shots have been answered`;
  const win = /^\d+$/.test(bounty) ? `Win${after}: your entry back and about +${bounty} gold (5% of his treasury when it ends, capped). ` : "";
  return `${win}Lose${after}: your ${stake} gold entry goes to his treasury.`;
}

export function useScoredShots(cfg: AppConfig): number | null {
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    makeViewer(cfg.rpcUrl, cfg.realm)
      .view<ConfigView>("config")
      .then((c) => {
        const v = c.settings.scored_shots;
        if (alive && typeof v === "number") setN(v);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [cfg]);
  return n;
}
