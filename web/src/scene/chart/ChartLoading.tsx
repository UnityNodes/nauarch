import { useProgress } from "@react-three/drei";
import { Check, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import sea from "@/assets/loading-sea.webp";

const TIPS = [
  "Only a hash of your board goes on chain until the battle ends, so nobody sees your ships while you fight.",
  "Every answer carries a Merkle proof, so no ship can move once the battle starts.",
  "The Nauarch learns from the boards captains reveal after battles. Hide where others did not.",
  "Tap anywhere to sail. Tap a name on the sea to go straight there.",
  "Sink his ten ships and his treasury pays the bounty. Duels with friends cost nothing.",
  "Your sails change right on the chart: press Your ship.",
] as const;
const TIP_MS = 4800;
const FADE_MS = 700;
const ALMOST = 0.99;

export interface LoadingStages {
  readonly grid: boolean;
  readonly warmed: boolean;
  readonly harbour: boolean;
  readonly ship: boolean;
}

export interface VoyageStage {
  readonly label: string;
  readonly done: boolean;
  readonly weight: number;
  readonly models?: boolean;
}

type StageState = "done" | "now" | "later";

function Stage({ label, state }: { readonly label: string; readonly state: StageState }) {
  return (
    <li className={cn("flex items-center gap-2.5 text-[13px] transition-colors duration-500", state === "later" ? "text-muted/60" : "text-ink")}>
      <span className={cn("grid size-5 place-items-center rounded-full border", state === "done" ? "border-ok/70 bg-ok/15 text-ok" : state === "now" ? "border-brass/70 text-brass" : "border-line")}>
        {state === "done" ? <Check className="size-3" aria-hidden /> : state === "now" ? <Loader2 className="size-3 animate-spin" aria-hidden /> : null}
      </span>
      {label}
    </li>
  );
}

interface VoyageLoadingProps {
  readonly title: string;
  readonly note: string;
  readonly stages: readonly VoyageStage[];
}

export function VoyageLoading({ title, note, stages }: VoyageLoadingProps) {
  const { progress } = useProgress();
  const [tip, setTip] = useState(0);
  const done = stages.every((s) => s.done);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    const t = window.setInterval(() => setTip((n) => (n + 1) % TIPS.length), TIP_MS);
    return () => window.clearInterval(t);
  }, []);
  useEffect(() => {
    if (!done) return;
    const t = window.setTimeout(() => setGone(true), FADE_MS);
    return () => window.clearTimeout(t);
  }, [done]);
  if (gone) return null;
  const total = stages.reduce((sum, s) => sum + s.weight, 0);
  const got = stages.reduce((sum, s) => sum + s.weight * (s.done ? 1 : s.models ? Math.min(ALMOST, progress / 100) : 0), 0);
  const pct = Math.round((got / Math.max(total, Number.EPSILON)) * 100);
  const now = stages.findIndex((s) => !s.done);
  const state = (i: number): StageState => (stages[i]?.done ? "done" : i === now ? "now" : "later");
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`Loading the sea, ${pct}%`}
      className={cn("absolute inset-0 z-[20] overflow-hidden bg-deep transition-opacity duration-700", done && "pointer-events-none opacity-0")}
    >
      <img src={sea} alt="" aria-hidden className="absolute inset-0 h-full w-full animate-drift object-cover object-[50%_30%]" />
      <div className="absolute inset-0" style={{ background: "linear-gradient(to bottom, rgb(14 23 29 / 0.15) 0%, rgb(14 23 29 / 0.35) 40%, rgb(14 23 29 / 0.85) 72%, #0e171d 100%)" }} aria-hidden />

      <div className="relative grid h-full place-items-end justify-items-center px-4 pb-[calc(96px+env(safe-area-inset-bottom))] max-sm:pb-[calc(150px+env(safe-area-inset-bottom))] short:place-items-center short:pt-[calc(56px+env(safe-area-inset-top))] short:pb-[calc(12px+env(safe-area-inset-bottom))]">
        <div className="grid w-full max-w-[460px] gap-4 short:max-w-[340px] rounded-2xl border border-line bg-glass p-5 shadow-2xl backdrop-blur-md max-sm:gap-3 max-sm:p-4 short:gap-2.5 short:p-4">
          <div className="grid gap-1">
            <h2 className="m-0 font-display text-[clamp(26px,5vw,36px)] leading-none short:text-xl font-bold tracking-[0.02em] uppercase">{title}</h2>
            <p className="m-0 text-[13px] text-muted">{note}</p>
          </div>

          <div className="grid gap-1.5">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink/10">
              <div className="h-full rounded-full bg-gradient-to-r from-brass-deep to-brass transition-[width] duration-500 ease-out" style={{ width: `${pct}%` }} />
            </div>
            <span className="justify-self-end font-display text-sm text-brass">{pct}%</span>
          </div>

          <ol className="m-0 grid list-none grid-cols-2 gap-x-4 gap-y-2 p-0 max-sm:grid-cols-1 short:grid-cols-2 short:gap-y-1">
            {stages.map((s, i) => (
              <Stage key={s.label} label={s.models && !s.done ? `${s.label} · ${Math.round(progress)}%` : s.label} state={state(i)} />
            ))}
          </ol>

          <p className="m-0 min-h-[40px] border-t border-line pt-3 text-[13px] text-ink/80 short:hidden">{TIPS[tip]}</p>
        </div>
      </div>
    </div>
  );
}

export function ChartLoading({ stages }: { readonly stages: LoadingStages }) {
  return (
    <VoyageLoading
      title="Setting sail"
      note="The first voyage loads the whole sea. Next time your browser has most of it cached."
      stages={[
        { label: "Sounding the depths", done: stages.grid, weight: 0.2 },
        { label: "Lighting the lamps", done: stages.warmed, weight: 0.2 },
        { label: "Raising the harbour", done: stages.harbour, weight: 0.4, models: true },
        { label: "Hoisting your colours", done: stages.ship, weight: 0.2, models: true },
      ]}
    />
  );
}
