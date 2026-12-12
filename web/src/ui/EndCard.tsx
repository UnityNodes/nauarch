import { RotateCcw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Outcome } from "@/game/engine";
import type { Rewards } from "@/game/session";

interface EndCardProps {
  readonly outcome: Outcome;
  readonly unscored?: boolean;
  readonly provisional?: boolean;
  readonly reason: string | null;
  readonly verifyHref: string;
  readonly done: boolean;
  readonly onAgain: () => void;
  readonly rewards: Rewards | null;
  readonly opponent?: string | null;
  readonly foe?: string;
  readonly next?: string | null;
}

export const REASONS: Record<string, string> = {
  FleetSunk: "fleet sunk",
  Timeout: "out of time",
  Resigned: "colours struck",
  RevealTimeout: "the loser held the win but did not reveal in time",
  IllegalFleet: "illegal fleet on reveal",
  Cancelled: "battle cancelled",
};

export function EndCard({ outcome, unscored = false, provisional = false, reason, verifyHref, done, onAgain, rewards, opponent = null, foe = "The Nauarch", next = null }: EndCardProps) {
  const won = outcome === "won" && !unscored;
  return (
    <div className="grid animate-rise gap-2 rounded-2xl border border-line bg-glass p-3 backdrop-blur-md sm:w-[320px] short:w-[230px] short:gap-1 short:p-2">
      <p className={`m-0 font-display text-2xl leading-tight font-bold uppercase short:text-base ${unscored ? "text-ink" : won ? "text-brass" : "text-hit"}`}>{unscored ? "No contest." : provisional ? (won ? "Victory, once the fleets check out." : opponent ? `${opponent} leads; the fleets are being checked.` : `${foe} leads; the fleets are being checked.`) : won ? "Victory, Captain." : opponent ? `${opponent} wins the duel.` : `${foe} prevails.`}</p>
      {unscored && <p className="m-0 text-xs text-muted">It ended before it counted: no win, no loss, and any entry comes back.</p>}
      {won && next && <p className="m-0 text-sm font-semibold text-ok">Open to you now: {next}</p>}
      {reason && <p className="m-0 text-xs text-muted">{REASONS[reason] ?? reason}</p>}
      {!done && <p className="m-0 text-xs text-muted">Fleets are being opened and checked on chain…</p>}
      {rewards && (
        <p className="m-0 text-sm font-semibold">
          {opponent && rewards.gold === 0n ? (
            <span className="text-muted">Friendly duel, no gold</span>
          ) : (
            <span className={rewards.gold >= 0n ? "text-brass" : "text-hit"}>
              {rewards.gold >= 0n ? "+" : "−"}
              {(rewards.gold < 0n ? -rewards.gold : rewards.gold).toString()} gold
            </span>
          )}
          {rewards.xp > 0 && <span className="text-ink"> · +{rewards.xp} XP</span>}
          {rewards.rankTo && (
            <span className="text-ok">
              {" "}
              · {rewards.rankFrom} → {rewards.rankTo}
            </span>
          )}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Button asChild className="short:h-8 short:text-xs">
          <a href={verifyHref}>
            <ShieldCheck aria-hidden />
            Verify
          </a>
        </Button>
        <Button variant="brass" onClick={onAgain} disabled={!done} className="short:h-8 short:text-xs">
          <RotateCcw aria-hidden />
          New battle
        </Button>
      </div>
    </div>
  );
}
