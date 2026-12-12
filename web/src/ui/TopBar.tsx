import { ShieldCheck } from "lucide-react";
import { SHIP_CELLS } from "@/lib/views";
import { SiteHeader } from "./SiteHeader";

interface TopBarProps {
  readonly myHits: number;
  readonly enemyHits: number;
  readonly showScore: boolean;
  readonly verifyHref: string | null;
  readonly enemyLabel?: string;
}

export function TopBar({ myHits, enemyHits, showScore, verifyHref, enemyLabel = "Nauarch" }: TopBarProps) {
  return (
    <SiteHeader
      overlay
      tools={
        <>
          {showScore && (
            <span className="flex items-center justify-center gap-2 md:hidden max-sm:gap-1.5 short:flex">
              <Chip label="Your fleet" value={SHIP_CELLS - myHits} />
              <Chip label={enemyLabel} value={SHIP_CELLS - enemyHits} foe />
            </span>
          )}
          {verifyHref && (
            <a href={verifyHref} aria-label="Verify this battle" className="inline-flex items-center gap-1.5 rounded-full border border-line bg-glass px-3 py-1.5 text-xs font-semibold backdrop-blur-md hover:border-brass max-sm:px-2">
              <ShieldCheck className="size-3.5 text-ok" aria-hidden />
              <span className="max-sm:sr-only short:sr-only">Verify</span>
            </a>
          )}
        </>
      }
    />
  );
}

function Chip({ label, value, foe = false }: { readonly label: string; readonly value: number; readonly foe?: boolean }) {
  return (
    <div className="grid max-w-[46vw] gap-1 rounded-xl border border-line bg-glass px-2.5 py-1.5 backdrop-blur-md max-sm:max-w-[42vw] short:w-[100px] short:gap-0.5 short:px-2 short:py-1" aria-label={`${label}: ${value} of ${SHIP_CELLS} cells afloat`}>
      <span className="flex min-w-0 items-baseline justify-between gap-2 text-[10px] font-semibold tracking-[0.12em] uppercase short:gap-1 short:text-[8px] short:tracking-[0.06em]">
        <span className="truncate text-muted">{label}</span>
        <b className={foe ? "text-hit tabular-nums" : "text-brass tabular-nums"}>{value}</b>
      </span>
      <span className="grid min-w-0 grid-cols-10 gap-[2px] short:gap-px" aria-hidden>
        {Array.from({ length: SHIP_CELLS }, (_, i) => (
          <span key={i} className={i < value ? (foe ? "h-1.5 rounded-[1px] bg-hit/85 short:h-1" : "h-1.5 rounded-[1px] bg-brass/90 short:h-1") : "h-1.5 rounded-[1px] bg-white/12 short:h-1"} />
        ))}
      </span>
    </div>
  );
}
