import { guestAllowed } from "@/lib/adena";
import { Anchor, Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { HarbourStats } from "@/game/useHarbour";
import { hottest } from "@/lib/heat";
import { cellName } from "@/lib/utils";
import { NetworkSwitch } from "./NetworkSwitch";
import { WalletSwitch } from "./WalletSwitch";

interface LandingProps {
  readonly stats: HarbourStats;
  readonly ready: boolean;
  readonly onEnter: () => void;
}

const STEPS: ReadonlyArray<readonly [title: string, text: string]> = [
  ["Place ten ships.", "Only a hash of your board goes on chain until the battle ends; then the board is opened for the final check."],
  ["Fire.", "Each answer carries a Merkle proof, so no ship can move once the battle starts."],
  ["Beat him.", "His treasury pays the bounty. Duels with friends cost no entry."],
];

export function Landing({ stats, ready, onEnter }: LandingProps) {
  const a = stats.admiralty;
  const hot = a ? hottest(a.heat, a.boards_counted) : null;
  return (
    <section aria-labelledby="landing-title" className="fixed inset-0 z-[5] overflow-y-auto bg-[linear-gradient(90deg,rgb(14_23_29/0.94)_0%,rgb(14_23_29/0.78)_45%,rgb(14_23_29/0.1)_100%)] max-md:bg-[linear-gradient(180deg,rgb(14_23_29/0.15)_0%,rgb(14_23_29/0.1)_30%,rgb(14_23_29/0.92)_52%)]">
      <div className="mx-auto flex min-h-full max-w-6xl flex-col justify-center gap-7 px-4 pt-[calc(96px+env(safe-area-inset-top))] pb-[calc(28px+env(safe-area-inset-bottom))] sm:px-8 max-md:justify-end max-sm:gap-4 max-sm:pt-[calc(104px+env(safe-area-inset-top))] max-sm:pb-0">
        <div className="grid max-w-[620px] gap-4">
          <h1 id="landing-title" className="m-0 animate-ink font-display text-[clamp(32px,6.4vw,72px)] leading-[0.95] font-bold tracking-[0.01em] uppercase">
            {a && a.boards_counted > 0 ? `The Nauarch has read ${a.boards_counted.toLocaleString("en-US")} ${a.boards_counted === 1 ? "fleet" : "fleets"}. Hide yours.` : "The Nauarch reads the fleets captains reveal. Hide yours."}
          </h1>
          <p className="m-0 max-w-[54ch] text-base leading-relaxed text-ink/85 max-sm:text-[15px] max-sm:leading-snug">
            He learns from the boards captains reveal after battles against him, and the realm never lets him see yours before the end.<span className="max-sm:hidden">{guestAllowed() ? " Play right here in the browser: each shot is a transaction on gno.land, and as a guest the harbour fuels your key so you never see a fee." : " On mainnet each shot is a transaction signed by your Adena wallet and paid in your own GNOT. Testnet stays free, with no wallet."}</span>
          </p>
        </div>
        <ul aria-label="Live from the chain" className="m-0 flex list-none flex-wrap gap-2 p-0">
          {stats.treasury && <Chip value={Number(stats.treasury.balance).toLocaleString("en-US")} label="gold in his treasury" />}
          {hot && <Chip value={cellName(hot.cell)} label={`hottest cell on his map · ${Math.round(hot.share * 100)}% of fleets sat there`} />}
        </ul>
        <ol className="m-0 grid max-w-[600px] list-none gap-2 p-0 max-sm:order-last">
          {STEPS.map(([title, text]) => (
            <li key={title} className="text-[15px] leading-snug text-muted">
              <b className="font-semibold text-ink">{title}</b> {text}
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap items-center gap-3 max-sm:sticky max-sm:bottom-0 max-sm:z-10 max-sm:-mx-4 max-sm:justify-center max-sm:gap-2 max-sm:bg-[linear-gradient(180deg,rgb(14_23_29/0)_0%,rgb(14_23_29/0.96)_35%)] max-sm:px-4 max-sm:pt-6 max-sm:pb-[calc(14px+env(safe-area-inset-bottom))]">
          <Button variant="brass" size="lg" onClick={onEnter} disabled={!ready} className="min-w-[200px] max-sm:w-full">
            {ready ? <Anchor aria-hidden /> : <Loader2 className="animate-spin" aria-hidden />}
            {ready ? "Take command" : "Signing you on…"}
          </Button>
          <a href="/fair-play" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-muted underline-offset-4 hover:text-ink hover:underline">
            <ShieldCheck className="size-4 text-ok" aria-hidden />
            How to check it is fair
          </a>
          <NetworkSwitch />
        </div>
        <WalletSwitch className="max-sm:order-last max-sm:pb-3" />
      </div>
    </section>
  );
}

function Chip({ value, label }: { readonly value: string; readonly label: string }) {
  return (
    <li className="inline-flex items-baseline gap-1.5 rounded-full border border-line bg-glass px-3 py-1.5 text-[13px] backdrop-blur-md">
      <strong className="text-[15px] font-bold text-brass tabular-nums">{value}</strong>
      <span className="text-muted">{label}</span>
    </li>
  );
}
