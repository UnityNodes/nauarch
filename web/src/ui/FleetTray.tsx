import { shipName } from "@/game/useBattleFeed";
import { SHIP_CELLS } from "@/lib/views";
import { FLEET } from "@/lib/fleet";
import { cn } from "@/lib/utils";
import type { SkinLook } from "@/lib/skins";
import type { Mark } from "@/scene/types";
import { TrayShip, type TrayShipColours } from "./TrayShip";

const GLYPH = 24;
const HIS_COLOURS: TrayShipColours = { hull: "#3b2a2e", sail: "#7a1f3d", flag: "#151012" };

const LENGTHS = FLEET.flatMap(([len, count]) => Array.from({ length: count }, () => len));

interface FleetTrayProps {
  readonly myShips: readonly (readonly number[])[];
  readonly myMarks: ReadonlyMap<number, Mark>;
  readonly sunkTheirs: readonly (readonly number[])[];
  readonly enemyLabel: string;
  readonly duel?: boolean;
  readonly look?: SkinLook | null;
  readonly enemyMarks?: ReadonlyMap<number, Mark>;
}

export function theirTray(sunk: readonly (readonly number[])[]): { readonly length: number; readonly sunk: boolean }[] {
  const left = sunk.map((s) => s.length).sort((a, b) => b - a);
  return LENGTHS.map((length) => {
    const i = left.indexOf(length);
    if (i < 0) return { length, sunk: false };
    left.splice(i, 1);
    return { length, sunk: true };
  });
}

export function FleetTray({ myShips, myMarks, sunkTheirs, enemyLabel, look, enemyMarks, duel = false }: FleetTrayProps) {
  const mine = [...myShips].sort((a, b) => b.length - a.length);
  const theirs = theirTray(sunkTheirs);
  const hits = enemyMarks ? [...enemyMarks.values()].filter((m) => m === "hit").length : sunkTheirs.reduce((s, c) => s + c.length, 0);
  return (
    <aside aria-label="Fleets" className="grid gap-2.5 rounded-2xl border border-line bg-glass p-3 text-[11px] backdrop-blur-md">
      <Row label="Your fleet">
        {mine.map((ship) => {
          const hits = ship.map((c) => myMarks.get(c) === "hit");
          const lost = hits.every(Boolean);
          return (
            <span key={ship[0]} title={`${shipName(ship.length)}${lost ? ", sunk" : ""}`} className="relative" style={{ width: ship.length * GLYPH }}>
              {lost && <Cross />}
              <TrayShip length={ship.length} hits={hits} state={lost ? "sunk" : hits.some(Boolean) ? "damaged" : "intact"} colours={look ?? null} className="h-[24px] w-full" />
            </span>
          );
        })}
      </Row>
      <div className="grid gap-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-muted">{enemyLabel}</span>
          <span className="font-semibold tabular-nums">
            <span className="text-hit">{hits}</span>/{SHIP_CELLS} hit · {sunkTheirs.length} sunk
          </span>
        </div>
        <div className="flex gap-0.5" role="img" aria-label={`${hits} of ${SHIP_CELLS} cells of ${duel ? "their" : "his"} fleet hit, ${sunkTheirs.length} ships sunk`}>
          {Array.from({ length: SHIP_CELLS }, (_, i) => (
            <span key={i} className={cn("h-2 flex-1 rounded-[2px]", i < hits ? "bg-hit" : "bg-white/15")} />
          ))}
        </div>
      </div>
      <Row label={`${duel ? "Their" : "His"} ships · sunk ones crossed out`}>
        {theirs.map((s, i) => (
          <span key={i} title={`${shipName(s.length)}${s.sunk ? ", sunk" : ""}`} className="relative" style={{ width: s.length * GLYPH }}>
            {s.sunk && <Cross />}
            <TrayShip length={s.length} state={s.sunk ? "sunk" : "intact"} colours={HIS_COLOURS} className={s.sunk ? "h-[24px] w-full" : "h-[24px] w-full opacity-30 grayscale"} />
          </span>
        ))}
      </Row>
    </aside>
  );
}

function Cross() {
  return (
    <svg viewBox="0 0 10 10" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 z-10 size-full" aria-hidden>
      <path d="M1 1 L9 9 M9 1 L1 9" stroke="#ff3b2f" strokeWidth="1.6" strokeLinecap="round" vectorEffect="non-scaling-stroke" style={{ strokeWidth: 2.5 }} />
    </svg>
  );
}

function Row({ label, children }: { readonly label: string; readonly children: React.ReactNode }) {
  return (
    <div className="grid gap-1">
      <span className="text-muted">{label}</span>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">{children}</div>
    </div>
  );
}
