import { Anchor, Lock, Swords, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { HarbourStats } from "@/game/useHarbour";
import type { ReactNode } from "react";
import { blurbOf, lockNote, TOP_TIER, tierOf, unlocked } from "@/lib/ladder";
import { BeaconDesk, CoveDesk, ShipyardDesk, TavernDesk, type PlaceDeskProps } from "./PlaceDesks";
import { barkeepJob, jobMode, type BountyView } from "@/lib/season";
import { PATROLS } from "./world";
import type { Encounter } from "./encounter";

interface EncounterCardProps {
  readonly encounter: Encounter;
  readonly stats: HarbourStats;
  readonly busy: boolean;
  readonly ladder: number;
  readonly onBattle: (mode: BattleMode, tier?: number) => void;
  readonly onClose: () => void;
  readonly desks?: PlaceDeskProps;
}

export type BattleMode = "nauarch" | "friend";

interface Act {
  readonly label: string;
  readonly href?: string;
  readonly battle?: BattleMode;
  readonly tier?: number;
  readonly locked?: string;
}

interface Copy {
  readonly title: string;
  readonly body: string;
  readonly note?: string;
  readonly primary: Act;
  readonly secondary?: Act;
}

function rung(s: HarbourStats, ladder: number, tier: number, label: string): Act {
  return { label, battle: "nauarch", tier, locked: unlocked(ladder, tier) ? undefined : lockNote(s.treasury, tier) };
}

function stakes(s: HarbourStats, tier: number): string | undefined {
  const t = tierOf(s.treasury, tier);
  return t.entry ? `Entry ${t.entry} gold · win ${t.bounty}` : undefined;
}

function copyFor(e: Encounter, s: HarbourStats, ladder: number, job: BountyView | null): Copy {
  if (e.kind === "patrol") {
    const tier = PATROLS.find((p) => p.id === e.id)?.tier ?? 0;
    return {
      title: tierOf(s.treasury, tier).name,
      body: `${blurbOf(tier)} Rung ${tier + 1} of ${TOP_TIER + 1} on the Nauarch's ladder.`,
      note: stakes(s, tier),
      primary: rung(s, ladder, tier, "Engage"),
    };
  }
  if (e.kind === "captain") {
    const c = e.captain;
    const record = `${c.rank} · ${c.class}. ${c.wins} won and ${c.losses} lost in ${c.battles} scored battles, ${c.xp.toLocaleString("en-US")} XP. Read from the realm.`;
    return {
      title: e.rank === null ? c.name : `#${e.rank} ${c.name}`,
      body: e.rank === null ? `A practice bot the harbour sent to sea so the Nauarch had boards to learn from. ${record}` : record,
      note: "Captains do not wait at sea: invite someone you know with a duel link.",
      primary: { label: "Invite a friend", battle: "friend" },
      secondary: { label: "Captains' board", href: "/captains" },
    };
  }
  switch (e.place.kind) {
    case "port":
      return { title: e.place.name, body: "Shipwright and sailmaker: your flagship, its rank, and the skins your rank has unlocked.", primary: { label: "Set sail", battle: "nauarch" }, secondary: { label: "Fleet and skins", href: "/fleet" } };
    case "admiralty":
      return { title: e.place.name, body: "The chart of where captains hide their ships, built only from boards the realm checked at reveal. His higher captains weigh it when they aim.", primary: { label: "Open the Admiralty map", href: "/admiralty" } };
    case "treasury":
      return {
        title: e.place.name,
        body: `${blurbOf(TOP_TIER)} His treasury${s.treasury ? ` holds ${Number(s.treasury.balance).toLocaleString("en-US")} gold` : ""}.`,
        note: stakes(s, TOP_TIER),
        primary: rung(s, ladder, TOP_TIER, "Challenge the Nauarch"),
        secondary: { label: "Open the treasury", href: "/treasury" },
      };
    case "tavern":
      return { title: e.place.name, body: "Every captain ranked by flagship XP, and the Nauarch's record against all of them.", primary: { label: "Open the captains' board", href: "/captains" } };
    case "wreck":
      return { title: e.place.name, body: "Once his side wins a battle by sinking a fleet, it is replayed from the realm with his lines and his fleet rising at the end.", primary: { label: "Watch a won battle", href: "/replay" } };
    case "gnomes":
      return { title: e.place.name, body: "Gno.land's gnomes pour for every captain. The ledger on the wall is the realm's leaderboard, and the barkeep has one job for you today.", primary: { label: "Take the job", battle: jobMode(job?.kind) }, secondary: { label: "Captains' board", href: "/captains" } };
    case "beacon":
      return { title: e.place.name, body: "The keeper chalks the realm's three daily missions on the lighthouse wall. Win one by sinking a fleet in a battle of 20 shots or more and his treasury pays on the spot, while it holds the gold.", primary: { label: "Take a mission", battle: "nauarch" } };
    case "shipyard":
      return { title: e.place.name, body: "Your flagship on the slip. Pick sails, claim or buy them as GRC721 relics, and fly them on chain so a friend in a duel sees them too.", primary: { label: "Fleet and medals", href: "/fleet" } };
    case "smugglers":
      return { title: e.place.name, body: "A lagoon the charts leave blank, behind a bank of fog. The first time a captain finds it, the realm strikes a Smuggler medal.", primary: { label: "See your medals", href: "/fleet" } };
  }
}

function deskFor(kind: string, props: PlaceDeskProps): ReactNode {
  switch (kind) {
    case "gnomes":
      return <TavernDesk {...props} />;
    case "beacon":
      return <BeaconDesk {...props} />;
    case "shipyard":
      return <ShipyardDesk {...props} />;
    case "smugglers":
      return <CoveDesk {...props} />;
    default:
      return null;
  }
}

function Action({ a, busy, onBattle, primary }: { readonly a: Act; readonly busy: boolean; readonly onBattle: (mode: BattleMode, tier?: number) => void; readonly primary: boolean }) {
  if (a.href)
    return (
      <Button asChild variant={primary ? "brass" : "glass"} size="sm">
        <a href={a.href}>{a.label}</a>
      </Button>
    );
  return (
    <Button variant={primary ? "brass" : "glass"} size="sm" onClick={() => onBattle(a.battle ?? "nauarch", a.tier)} disabled={busy || a.locked !== undefined} title={a.locked}>
      {a.locked ? <Lock aria-hidden /> : primary ? <Swords aria-hidden /> : <Anchor aria-hidden />}
      {a.locked ?? a.label}
    </Button>
  );
}

export function EncounterCard({ encounter, stats, busy, ladder, onBattle, onClose, desks }: EncounterCardProps) {
  const c = copyFor(encounter, stats, ladder, desks?.bounties ? barkeepJob(desks.bounties) : null);
  const desk = encounter.kind === "place" && desks ? deskFor(encounter.place.kind, desks) : null;
  const enemy = encounter.kind === "patrol" || (encounter.kind === "place" && encounter.place.kind === "treasury");
  return (
    <section aria-label={c.title} className="grid max-h-[min(70vh,640px)] w-[min(380px,calc(100vw-32px))] animate-rise gap-2 overflow-y-auto rounded-2xl border border-line bg-glass p-3.5 backdrop-blur-md">
      <div className="flex items-start justify-between gap-2">
        <p className={`m-0 font-display text-xl leading-tight font-bold ${enemy ? "text-hit" : ""}`}>{c.title}</p>
        <button type="button" onClick={onClose} aria-label="Sail on" className="text-muted hover:text-ink">
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <p className="m-0 text-[13px] text-muted">{c.body}</p>
      {c.note && <p className="m-0 text-xs font-semibold text-brass">{c.note}</p>}
      {desk}
      <div className="flex flex-wrap gap-2 pt-1">
        <Action a={c.primary} busy={busy} onBattle={onBattle} primary />
        {c.secondary && <Action a={c.secondary} busy={busy} onBattle={onBattle} primary={false} />}
      </div>
    </section>
  );
}
