import { Check, ChevronDown, ScrollText } from "lucide-react";
import { useState } from "react";
import type { BountyView } from "@/lib/season";
import { cn } from "@/lib/utils";

export function DailyMissions({ bounties, className }: { readonly bounties: readonly BountyView[]; readonly className?: string }) {
  const [open, setOpen] = useState(false);
  const done = bounties.filter((b) => b.done_in !== null).length;
  const gold = bounties.filter((b) => b.done_in === null).reduce((sum, b) => sum + b.gold, 0);
  return (
    <div className={cn("grid w-[min(300px,calc(100vw-32px))] gap-1.5 rounded-xl border border-line bg-glass px-2.5 py-1 shadow-xl backdrop-blur-md", !open && "w-auto rounded-full px-2 py-0", className)} aria-label="Daily missions">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex min-h-7 items-center justify-between gap-2 text-left">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold text-muted">
          <ScrollText className="size-3.5 text-brass" aria-hidden />
          <span className={cn(open ? "tracking-[0.12em] uppercase" : "sr-only")}>Daily missions · </span>
          <span className="text-ink tabular-nums">
            {done}/{bounties.length}
          </span>
          <span className={cn(!open && "sr-only")}>done</span>
        </span>
        <span className="flex items-center gap-1 text-[11px] font-semibold text-brass">
          {gold > 0 && `+${gold}`}
          <ChevronDown className={cn("size-3.5 text-muted transition-transform", open && "rotate-180")} aria-hidden />
        </span>
      </button>
      {open && (
        <ul className="m-0 grid list-none gap-1 p-0 pb-1">
          {bounties.map((b) => {
            const finished = b.done_in !== null;
            return (
              <li key={b.kind} className="grid grid-cols-[16px_minmax(0,1fr)_auto] items-center gap-2 text-[12px]">
                {finished ? <Check className="size-4 text-ok" aria-label="Done" /> : <span className="size-3 justify-self-center rounded-full border border-muted/70" aria-hidden />}
                <span className={cn("min-w-0", finished && "text-muted line-through")}>
                  <span className="font-semibold">{b.title}</span>
                  <span className="text-muted"> · {b.note}</span>
                </span>
                <span className="font-semibold whitespace-nowrap text-brass">+{b.gold}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
