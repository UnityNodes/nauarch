import { Check, Coins, Loader2, Lock, Medal, RotateCcw } from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { rankProgress } from "@/game/economy";
import type { Skins } from "@/game/useHarbour";
import type { GameSession } from "@/game/session";
import { useReducedMotion, useSession } from "@/game/useGame";
import { fetchLeaderboard, type Leaderboard } from "@/lib/api";
import { retrying } from "@/lib/retry";
import { makeViewer } from "@/lib/chain";
import type { AppConfig } from "@/lib/config";
import { DEFAULT_SKIN, gnotText, offerFor, readCabin, type Cabin, type SkinOffer } from "@/lib/relics";
import { barkeepJob, boardTimeLeft, type BountyBoard, type BountyView } from "@/lib/season";
import { skinLook } from "@/lib/skins";
import { cn } from "@/lib/utils";

const FlagshipViewer = lazy(() => import("@/scene/FlagshipViewer"));

const TOP_CAPTAINS = 5;

export interface PlaceDeskProps {
  readonly cfg: AppConfig;
  readonly session: GameSession;
  readonly accountId: string;
  readonly bounties: BountyBoard | null;
  readonly skins: Skins;
  readonly coveMedal: string | null;
  readonly onCove: (medal: string) => void;
}

function Waiting({ label }: { readonly label: string }) {
  return <Loader2 className="size-4 animate-spin text-muted" aria-label={label} />;
}

function BountyLine({ b }: { readonly b: BountyView }) {
  return (
    <li className={cn("grid gap-0.5 rounded-lg border border-line bg-white/5 px-2.5 py-1.5", b.done_in !== null && "border-ok/60 bg-ok/10")}>
      <span className="text-[13px] font-semibold">{b.title}</span>
      <span className="text-[11px] text-muted">{b.note}.</span>
      <span className="text-[11px] font-semibold text-brass tabular-nums">
        {b.done_in !== null ? `+${b.paid_gold ?? 0} gold · +${b.xp} XP · paid in battle ${b.done_in}` : `+${b.gold} gold · +${b.xp} XP`}
      </span>
    </li>
  );
}

export function TavernDesk({ cfg, accountId, bounties }: PlaceDeskProps) {
  const [board, setBoard] = useState<Leaderboard | null>(null);
  const [failed, setFailed] = useState(false);
  const [ledgerTry, setLedgerTry] = useState(0);
  useEffect(() => {
    let alive = true;
    setFailed(false);
    retrying(() => fetchLeaderboard(cfg.apiUrl, fetch, accountId))
      .then((b) => alive && setBoard(b))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [cfg, accountId, ledgerTry]);
  const job = bounties ? barkeepJob(bounties) : null;
  const sailed = board ? board.captains.filter((c) => !c.seed) : [];
  const top = (sailed.length > 0 ? sailed : (board?.captains ?? [])).slice(0, TOP_CAPTAINS);
  return (
    <div className="grid gap-2">
      <div className="grid gap-1 rounded-xl border border-brass/40 bg-brass/10 p-2.5">
        <p className="m-0 text-[11px] font-semibold tracking-[0.12em] text-brass uppercase">The barkeep's job today</p>
        {!bounties ? (
          <Waiting label="Asking the barkeep" />
        ) : job ? (
          <>
            <p className="m-0 text-[13px] font-semibold">{job.title}</p>
            <p className="m-0 text-[11px] text-muted">
              {job.note}. Do it in a proven battle and the realm pays +{job.gold} gold and +{job.xp} XP.
            </p>
          </>
        ) : (
          <p className="m-0 text-[11px] text-muted">No work today. Come back when the board turns.</p>
        )}
      </div>
      <p className="m-0 text-[11px] font-semibold tracking-[0.12em] text-muted uppercase">Captains drinking here</p>
      {failed && !board && (
        <p className="m-0 text-xs text-hit">
          The gnomes lost the ledger.{" "}
          <button type="button" className="underline" onClick={() => setLedgerTry((n) => n + 1)}>
            Try again
          </button>
        </p>
      )}
      {!failed && !board && <Waiting label="Reading the ledger" />}
      {board && (
        <ol className="m-0 grid list-none gap-1 p-0">
          {top.map((c, i) => (
            <li key={c.account} className={cn("flex items-baseline justify-between gap-2 rounded-md px-2 py-1 text-[13px]", c.account === accountId ? "bg-brass/15" : "bg-white/5")}>
              <span className="truncate">
                <span className="mr-1.5 text-muted tabular-nums">#{i + 1}</span>
                {c.name}
                <span className="ml-1.5 text-[11px] text-muted">{c.rank}</span>
              </span>
              <span className="shrink-0 text-[11px] text-muted tabular-nums">{c.xp.toLocaleString("en-US")} XP</span>
            </li>
          ))}
          <li className="px-2 pt-0.5 text-[11px] text-muted tabular-nums">
            The Nauarch: {board.nauarch.wins} won, {board.nauarch.losses} lost
          </li>
        </ol>
      )}
    </div>
  );
}

export function BeaconDesk({ bounties }: PlaceDeskProps) {
  if (!bounties) return <Waiting label="Reading the mission board" />;
  return (
    <div className="grid gap-1.5">
      <ul className="m-0 grid list-none gap-1.5 p-0">
        {bounties.bounties.map((b) => (
          <BountyLine key={b.kind} b={b} />
        ))}
      </ul>
      <p className="m-0 text-[11px] text-muted">New board in {boardTimeLeft(bounties).replace(" left", "")}.</p>
    </div>
  );
}

function offerText(offer: SkinOffer): string {
  switch (offer.kind) {
    case "owned":
      return "Fly these sails";
    case "free":
      return "Claim free";
    case "rank":
      return `Reach ${offer.rank}`;
    case "buy":
      return `Buy · ${gnotText(offer.ugnot)}`;
    case "season":
      return "Season top three";
  }
}

export function ShipyardDesk({ cfg, session, accountId, skins }: PlaceDeskProps) {
  const snap = useSession(session);
  const reducedMotion = useReducedMotion();
  const viewer = useMemo(() => makeViewer(cfg.rpcUrl, cfg.realm), [cfg]);
  const [cabin, setCabin] = useState<Cabin | null>(null);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  const [pick, setPick] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    retrying(() => readCabin(viewer, accountId))
      .then((c) => {
        if (!alive) return;
        setCabin(c);
        setFailed(false);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [viewer, accountId, version]);
  const rank = rankProgress(snap.captain?.ship?.xp ?? 0).rank;
  const shown = pick ?? skins.equipped ?? DEFAULT_SKIN;
  const look = skinLook(shown);
  const offer = cabin ? offerFor(cabin, shown, rank) : null;
  const busy = snap.busy !== null;
  const settle = useCallback(
    (ok: boolean) => {
      if (!ok) return;
      setVersion((n) => n + 1);
      skins.reload();
    },
    [skins],
  );
  const act = async (): Promise<void> => {
    if (!offer) return;
    if (offer.kind === "owned") return skins.equip(shown);
    if (offer.kind === "free") return settle(await session.claimSkin(shown, 0));
    if (offer.kind === "buy") return settle(await session.claimSkin(shown, offer.ugnot));
  };
  const flying = offer?.kind === "owned" && shown === (skins.equipped ?? DEFAULT_SKIN);
  return (
    <div className="grid gap-2">
      <div className="relative aspect-[16/9] overflow-hidden rounded-xl border border-line bg-[radial-gradient(circle_at_50%_30%,#3d8fd0,#0e2a3b_75%)]">
        <Suspense fallback={null}>
          <FlagshipViewer rank={rank} look={look} reducedMotion={reducedMotion} />
        </Suspense>
        <span className="absolute top-1.5 left-1.5 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-semibold backdrop-blur-sm">{look.title}</span>
      </div>
      {!cabin ? (
        failed ? (
          <p className="m-0 text-xs text-hit">
            The shipwright could not read your relics.{" "}
            <button type="button" className="underline" onClick={() => setVersion((n) => n + 1)}>
              Try again
            </button>
          </p>
        ) : (
          <Waiting label="Reading your relics" />
        )
      ) : (
        <ul className="m-0 flex max-w-full list-none gap-1.5 overflow-x-auto p-0 pb-1" aria-label="Skins in the yard">
          {cabin.all.map((name) => {
            const l = skinLook(name);
            const owned = Boolean(cabin.tokens[name]) || cabin.owned.includes(name);
            return (
              <li key={name} className="shrink-0">
                <button
                  type="button"
                  onClick={() => setPick(name)}
                  aria-pressed={shown === name}
                  className={cn("flex items-center gap-1 rounded-full border border-line bg-white/5 px-2 py-1 text-[11px] font-semibold whitespace-nowrap hover:border-brass", shown === name && "border-brass bg-brass/15")}
                >
                  <span className="size-2.5 rounded-full border border-white/40" style={{ background: l.sail }} aria-hidden />
                  {l.title}
                  {!owned && <Lock className="size-3 text-muted" aria-hidden />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {offer &&
        (flying ? (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-brass">
            <Check className="size-3.5" aria-hidden />
            Your colours
          </span>
        ) : (
          <Button variant={offer.kind === "rank" || offer.kind === "season" ? "glass" : "brass"} size="sm" className="justify-self-start" disabled={busy || offer.kind === "rank" || offer.kind === "season"} onClick={() => void act()}>
            {offer.kind === "buy" && <Coins aria-hidden />}
            {offerText(offer)}
          </Button>
        ))}
      {snap.busy && (
        <p className="m-0 inline-flex items-center gap-1.5 text-[11px] text-muted">
          <Loader2 className="size-3 animate-spin" aria-hidden />
          {snap.busy}…
        </p>
      )}
      {snap.error && <p className="m-0 text-[11px] text-hit">{snap.error}</p>}
    </div>
  );
}

type Search = { readonly kind: "idle" } | { readonly kind: "asking" } | { readonly kind: "failed" };

export function CoveDesk({ session, coveMedal, onCove }: PlaceDeskProps) {
  const snap = useSession(session);
  const [search, setSearch] = useState<Search>({ kind: "idle" });
  const find = useCallback(async () => {
    setSearch({ kind: "asking" });
    const r = await session.findCove();
    if (r.kind === "found") onCove(r.medal);
    else if (r.kind === "known") onCove("");
    else setSearch({ kind: "failed" });
  }, [session, onCove]);
  useEffect(() => {
    if (coveMedal === null && search.kind === "idle") void find();
  }, [coveMedal, search.kind, find]);
  if (coveMedal !== null)
    return (
      <div className="grid gap-1 rounded-xl border border-brass/50 bg-brass/10 p-2.5">
        <p className="m-0 inline-flex items-center gap-1.5 text-sm font-semibold">
          <Medal className="size-4 text-brass" aria-hidden />
          You found the cove: the Smuggler medal
        </p>
        <p className="m-0 text-[11px] text-muted break-all">{coveMedal ? `Struck on chain as ${coveMedal}.` : "It is already in your cabin."}</p>
      </div>
    );
  if (search.kind === "failed")
    return (
      <div className="grid gap-1.5">
        <p className="m-0 text-xs text-hit">{snap.error ?? "The realm did not log the cove."}</p>
        <Button variant="glass" size="sm" className="justify-self-start" onClick={() => void find()}>
          <RotateCcw aria-hidden />
          Chart it again
        </Button>
      </div>
    );
  return (
    <p className="m-0 inline-flex items-center gap-2 text-xs text-muted">
      <Loader2 className="size-3.5 animate-spin" aria-hidden />
      Charting the cove on chain…
    </p>
  );
}
