import { cn } from "@/lib/utils";

const SEG = 100;
const BEAM_TOP = 24;
const BEAM_BOTTOM = 76;
const WOOD = "#7a5232";
const WOOD_DECK = "#a77a4c";
const CANVAS = "#ece3cf";
const PENNANT = "#3fb6c9";
const WRECK = "#3a3430";
const WRECK_DECK = "#4d4540";
const MAST = "#2b211a";

export type TrayShipState = "intact" | "damaged" | "sunk";

export interface TrayShipColours {
  readonly hull?: string;
  readonly sail?: string;
  readonly flag?: string;
}

interface TrayShipProps {
  readonly length: number;
  readonly state?: TrayShipState;
  readonly hits?: readonly boolean[];
  readonly colours?: TrayShipColours | null;
  readonly className?: string;
}

function hullPath(len: number): string {
  const w = len * SEG;
  const bow = Math.min(34, w * 0.34);
  return `M8 ${BEAM_TOP + 8} Q8 ${BEAM_TOP} 18 ${BEAM_TOP} L${w - bow} ${BEAM_TOP} Q${w - 10} ${BEAM_TOP + 4} ${w - 3} 50 Q${w - 10} ${BEAM_BOTTOM - 4} ${w - bow} ${BEAM_BOTTOM} L18 ${BEAM_BOTTOM} Q8 ${BEAM_BOTTOM} 8 ${BEAM_BOTTOM - 8} Z`;
}

function mastsFor(len: number): readonly number[] {
  return len === 1 ? [SEG / 2] : Array.from({ length: len - 1 }, (_, i) => (i + 1) * SEG);
}

function Sail({ x, colour, torn, small }: { readonly x: number; readonly colour: string; readonly torn: boolean; readonly small: boolean }) {
  const half = small ? 30 : 40;
  const depth = small ? 18 : 26;
  const path = torn
    ? `M${x - 4} ${50 - half} Q${x + depth} ${50 - half / 2} ${x + 2} ${50 - 6} L${x - 3} ${50 + 4} Q${x + depth - 2} ${50 + half / 2} ${x - 4} ${50 + half} Z`
    : `M${x - 4} ${50 - half} Q${x + depth} 50 ${x - 4} ${50 + half} Z`;
  return <path d={path} fill={colour} stroke="rgb(0 0 0 / 0.35)" strokeWidth={2} />;
}

function Fire({ x }: { readonly x: number }) {
  return (
    <g>
      <circle cx={x} cy={50} r={15} fill="#ff6a2b" opacity={0.85} />
      <circle cx={x} cy={50} r={7} fill="#ffd36b" />
    </g>
  );
}

export function TrayShip({ length, state = "intact", hits = [], colours = null, className }: TrayShipProps) {
  const len = Math.max(1, Math.min(4, length));
  const sunk = state === "sunk";
  const hull = sunk ? WRECK : colours?.hull ?? WOOD;
  const deck = sunk ? WRECK_DECK : WOOD_DECK;
  const sail = colours?.sail ?? CANVAS;
  const flag = colours?.flag ?? PENNANT;
  return (
    <svg viewBox={`0 0 ${len * SEG} ${SEG}`} className={cn("block overflow-visible", className)} aria-hidden>
      <path d={hullPath(len)} fill={hull} stroke="rgb(0 0 0 / 0.45)" strokeWidth={3} />
      <path d={hullPath(len)} fill={deck} transform={`translate(${len * SEG * 0.04} 12) scale(0.92 0.76)`} opacity={0.7} />
      {!sunk && <path d={`M10 50 L-8 42 L-8 58 Z`} fill={flag} />}
      {mastsFor(len).map((x) => (
        <g key={x}>
          {!sunk && <Sail x={x} colour={sail} torn={state === "damaged"} small={len === 1} />}
          <circle cx={x - 4} cy={50} r={5} fill={MAST} />
        </g>
      ))}
      {!sunk && hits.map((hit, i) => (hit ? <Fire key={i} x={i * SEG + SEG / 2} /> : null))}
    </svg>
  );
}
