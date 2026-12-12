import { Loader2 } from "lucide-react";
import { cellName, cn } from "@/lib/utils";
import { TurnRing } from "./TurnClock";

export type Side = "you" | "them" | "none";

export interface Turn {
  readonly side: Side;
  readonly title: string;
  readonly sub: string | null;
}

interface TurnInput {
  readonly step: string | null;
  readonly busy: string | null;
  readonly aiming: number | null;
  readonly incoming: number | null;
  readonly rival: string | null;
  readonly phase: string | null;
  readonly foe?: string | null;
  readonly wallet?: boolean;
}

export function turnOf({ step, busy, aiming, incoming, rival, phase, foe = null, wallet = false }: TurnInput): Turn | null {
  const them = rival ?? foe ?? "The Nauarch";
  const proof = rival ? `${rival} answers with a proof` : "He answers with a proof";
  switch (step) {
    case "fire":
      if (busy && aiming !== null) return { side: "you", title: `Your shot · ${cellName(aiming)}`, sub: "Firing…" };
      return { side: "you", title: "Your shot", sub: rival ? "Tap a cell in their sea. A hit fires again." : "Tap a cell in his sea. A hit fires again." };
    case "wait":
      if (aiming !== null) return { side: "you", title: `Your shot · ${cellName(aiming)}`, sub: `${proof}…` };
      if (phase === "Revealing" || phase === "Finished") return { side: "none", title: "Battle over", sub: "Fleets are opened for the final check…" };
      return { side: "them", title: `${them} is answering`, sub: null };
    case "thinking":
      return { side: "them", title: `${them} is aiming`, sub: rival ? null : "He weighs where your ships can still fit." };
    case "answer":
      return { side: "them", title: incoming !== null ? `${them} fired · ${cellName(incoming)}` : `${them} fired`, sub: wallet ? "Approve the answer with its proof in your wallet…" : "Your browser answers with a proof…" };
    case "reveal":
      return { side: "none", title: "Revealing your fleet", sub: "For the final check" };
    default:
      return null;
  }
}

const TONE: Readonly<Record<Side, string>> = {
  you: "bg-[linear-gradient(180deg,#f7d37a,#d9a23a_60%,#b98227)] text-[#1d1405]",
  them: "bg-[linear-gradient(180deg,#a8402c,#7a2418_60%,#5c1a12)] text-ink",
  none: "bg-[linear-gradient(180deg,#2a3a42,#16232a)] text-ink",
};

const TAG: Readonly<Record<Side, string>> = { you: "your move", them: "his move", none: "the realm" };

const RIBBON = "[clip-path:polygon(0_0,100%_0,calc(100%-14px)_50%,100%_100%,0_100%,14px_50%)]";

export function TurnBanner({ turn, busy, deadlineAt, duel = false }: { readonly turn: Turn; readonly busy: boolean; readonly deadlineAt: number | null; readonly duel?: boolean }) {
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed top-[calc(62px+env(safe-area-inset-top))] left-1/2 z-10 grid -translate-x-1/2 justify-items-center gap-1.5 max-md:top-[calc(150px+env(safe-area-inset-top))] short:top-[calc(44px+env(safe-area-inset-top))] short:gap-1">
      <div key={turn.title} className="flex animate-rise items-center gap-2 [filter:drop-shadow(0_10px_18px_rgb(0_0_0/0.45))]">
        <div className={cn("relative grid max-w-[calc(100vw-96px)] justify-items-center px-9 pt-1.5 pb-2 short:px-5 short:pt-0.5 short:pb-1", RIBBON, TONE[turn.side])}>
          <span className="text-[9px] font-bold tracking-[0.3em] uppercase opacity-70">{duel && turn.side === "them" ? "their move" : TAG[turn.side]}</span>
          <span className="flex items-center gap-2 truncate font-display text-[clamp(18px,2.4vw,26px)] leading-none short:text-sm font-bold tracking-[0.03em] uppercase">
            {busy && <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />}
            {turn.title}
          </span>
        </div>
        {deadlineAt !== null && (
          <span className={turn.side === "you" ? "text-brass" : turn.side === "them" ? "text-hit" : "text-ink"}>
            <TurnRing deadlineAt={deadlineAt} />
          </span>
        )}
      </div>
      {turn.sub && <p className="m-0 max-w-[calc(100vw-32px)] truncate rounded-full border border-line bg-deep/75 px-3 py-0.5 text-xs text-ink/90 backdrop-blur-md">{turn.sub}</p>}
    </div>
  );
}
