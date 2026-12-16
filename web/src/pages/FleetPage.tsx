import { guestAllowed } from "@/lib/adena";
import { Anchor, Check, Coins, Crown, Loader2, Lock, Pencil } from "lucide-react";
import { MedalBadge } from "@/ui/MedalBadge";
import { lazy, Suspense, useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { RANKS, rankProgress } from "@/game/economy";
import type { GameSession } from "@/game/session";
import { signedOnBefore, useBoot, useReducedMotion, useSession } from "@/game/useGame";
import { makeViewer, type Viewer } from "@/lib/chain";
import type { AppConfig } from "@/lib/config";
import { DEFAULT_SKIN, gnotText, offerFor, readCabin, type Cabin, type EarnedMedal, type MedalInfo, type SkinOffer } from "@/lib/relics";
import { boardTimeLeft, podiumPlace, readBounties, readSeason, type BountyBoard, type SeasonView } from "@/lib/season";
import { equippedSkin, equipSkin, skinLook, skinSource } from "@/lib/skins";
import { browserStorage } from "@/lib/storage";
import { cn } from "@/lib/utils";
import { PageShell, Panel, Stat } from "@/ui/PageShell";
import { WalletSwitch } from "@/ui/WalletSwitch";
import { NICK_HINT, NICK_MAX, validNickname } from "@/lib/nickname";

const FlagshipViewer = lazy(() => import("@/scene/FlagshipViewer"));
const ShipThumbs = lazy(() => import("@/scene/ShipThumbs"));
const thumbCache = new Map<string, string>();

export function FleetPage({ cfg }: { readonly cfg: AppConfig }) {
  const [known] = useState(() => signedOnBefore(browserStorage()));
  const { boot, retry } = useBoot(cfg, known);
  return (
    <PageShell
      title="Your fleet"
      lede={
        <p className="m-0">
          Your flagship, skins and medals are GRC721 relics of one collection on gno.land. Rank comes only from fighting; each rank unlocks a grander skin, and proven battles earn medals. They change how the ship looks and nothing about how
          it plays.
        </p>
      }
    >
      {boot.kind === "idle" && (
        <p className="m-0 text-muted">
          You have no captain in this browser yet. <a className="font-semibold text-brass underline-offset-2 hover:underline" href="/">Take command</a> first, then come back for your fleet.
        </p>
      )}
      {boot.kind === "boarding" && (
        <p className="inline-flex items-center gap-2 text-muted">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          Signing you on…
        </p>
      )}
      {boot.kind === "error" && (
        <p className="text-hit">
          {boot.message}{" "}
          {boot.retryable && (
            <button type="button" className="underline" onClick={retry}>
              Try again
            </button>
          )}
        </p>
      )}
      {boot.kind === "ready" && <FleetView cfg={cfg} session={boot.session} />}
    </PageShell>
  );
}

const RANK_SHIPS: ReadonlyArray<readonly [rank: string, length: number, cls: string]> = [
  ["Ensign", 2, "Cutter"],
  ["Lieutenant", 3, "Sloop"],
  ["Captain", 4, "Frigate"],
  ["Commodore", 4, "Ship of the line"],
  ["Admiral", 4, "Flagship"],
];

const GUNS: Readonly<Record<string, number>> = { Ensign: 0, Lieutenant: 6, Captain: 10, Commodore: 12, Admiral: 26 };
const rankIndex = (name: string): number => RANKS.findIndex(([r]) => r === name);
const shipClass = (rank: string): string => RANK_SHIPS.find(([r]) => r === rank)?.[2] ?? "";

function RankLadder({ current, thumbs }: { readonly current: string; readonly thumbs: Readonly<Record<string, string>> }) {
  const at = rankIndex(current);
  return (
    <Panel>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="m-0 font-display text-2xl font-bold">Ranks</h2>
        <p className="m-0 max-w-[560px] text-xs text-muted">Every rank gives you a grander ship with more guns, for looks only. XP comes only from proven battles.</p>
      </div>
      <ol className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-5">
        {RANKS.map(([rank, xp], i) => {
          const src = thumbs[`rank:${rank}`] ?? thumbCache.get(`rank:${rank}`);
          const here = i === at;
          return (
            <li key={rank} className={cn("grid gap-1.5 rounded-xl border border-line bg-white/5 p-2.5", here && "border-brass bg-brass/10", i > at && "opacity-75")}>
              <div className="relative grid aspect-[40/27] place-items-center overflow-hidden rounded-lg bg-[radial-gradient(circle_at_50%_35%,#2f7fb8,#0e2a3b_78%)]">
                {src ? <img src={src} alt="" className={cn("h-full w-full object-cover", i > at && "saturate-50")} /> : <Loader2 className="size-5 animate-spin text-ink/50" aria-hidden />}
                {i > at && <Lock className="absolute top-1.5 right-1.5 size-4 text-ink/80" aria-hidden />}
              </div>
              <span className="text-sm font-semibold">{rank}</span>
              <span className="text-xs text-muted">
                {shipClass(rank)} · {GUNS[rank] ? `${GUNS[rank]} guns` : "no guns"}
              </span>
              <span className={cn("text-[11px] tabular-nums", here ? "font-semibold text-brass" : "text-muted")}>{here ? "Your rank" : `${xp} XP`}</span>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}

function useArt(viewer: Viewer, token: string | null, version: unknown): string | null {
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    if (!token) return;
    let alive = true;
    viewer
      .view<string | null>("relic_art", { token })
      .then((s) => alive && setSvg(s))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [viewer, token, version]);
  return token ? svg : null;
}

function SvgArt({ svg, alt, className }: { readonly svg: string; readonly alt: string; readonly className?: string }) {
  return <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} alt={alt} className={cn("block", className)} />;
}

function offerLabel(offer: SkinOffer): string {
  switch (offer.kind) {
    case "owned":
      return "Tap to equip";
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

function FleetView({ cfg, session }: { readonly cfg: AppConfig; readonly session: GameSession }) {
  const snap = useSession(session);
  const reducedMotion = useReducedMotion();
  const viewer = useMemo(() => makeViewer(cfg.rpcUrl, cfg.realm), [cfg]);
  const store = useMemo(() => browserStorage(), []);
  const accountId = snap.accountId;
  const [cabin, setCabin] = useState<Cabin | null>(null);
  const [failed, setFailed] = useState(false);
  const [equipped, setEquipped] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [thumbs, setThumbs] = useState<Readonly<Record<string, string>>>({});
  const addThumb = useCallback((name: string, url: string) => {
    thumbCache.set(name, url);
    setThumbs((t) => ({ ...t, [name]: url }));
  }, []);
  const [reload, setReload] = useState(0);
  const captain = snap.captain;
  const busy = snap.busy !== null;

  useEffect(() => {
    let alive = true;
    readCabin(viewer, accountId)
      .then((c) => {
        if (!alive) return;
        setCabin(c);
        setFailed(false);
        setEquipped(equippedSkin(store, accountId, c.owned) ?? c.relics.equipped ?? DEFAULT_SKIN);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [viewer, accountId, store, reload]);

  const flagshipArt = useArt(viewer, cabin?.flagship ?? null, `${captain?.ship?.xp}-${cabin?.relics.equipped}`);
  const after = useCallback((ok: boolean): void => {
    if (ok) setReload((n) => n + 1);
  }, []);

  const equip = useCallback(
    async (name: string) => {
      equipSkin(store, accountId, name);
      setEquipped(name);
      setPreview(null);
      const token = cabin?.tokens[name] ?? "";
      if (cabin && cabin.relics.equipped !== (token ? name : null)) after(await session.flyColours(token));
    },
    [store, accountId, cabin, session, after],
  );

  if (!captain && !cabin) {
    return (
      <p className="inline-flex items-center gap-2 text-muted">
        <Loader2 className="size-4 animate-spin" aria-hidden />
        Reading your logbook from the chain…
      </p>
    );
  }
  const ship = captain?.ship ?? null;
  const progress = rankProgress(ship?.xp ?? 0);
  const look = skinLook(preview ?? equipped ?? DEFAULT_SKIN);
  const previewSource = preview ? skinSource(preview) : null;
  const viewRank = preview && previewSource && rankIndex(previewSource) > rankIndex(progress.rank) ? previewSource : progress.rank;
  return (
    <>
      <WalletSwitch accountId={accountId} />
      {!captain && (
        <Panel className="sm:grid-cols-[minmax(0,1.1fr)_1fr] sm:items-center">
          <div className="relative aspect-[8/5] overflow-hidden rounded-xl border border-line bg-[radial-gradient(circle_at_50%_30%,#3d8fd0,#0e2a3b_75%)]">
            <Suspense fallback={null}>
              <FlagshipViewer rank={viewRank} look={look} reducedMotion={reducedMotion} />
            </Suspense>
            {preview && <span className="absolute top-2 left-2 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-semibold text-ink backdrop-blur-sm">Preview · {look.title}</span>}
          </div>
          <div className="grid gap-2">
          <p className="m-0 font-display text-2xl font-bold">No logbook yet</p>
          <p className="m-0 text-sm text-muted">
            The realm has not met this captain. Fight a battle from{" "}
            <a href="/" className="text-ink underline underline-offset-4">
              Play
            </a>
            , or claim a free skin below: either one enlists you with 100 gold.
          </p>
          {snap.busy && (
            <p className="m-0 inline-flex items-center gap-2 text-xs text-muted">
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
              {snap.busy}…
            </p>
          )}
          {snap.error && <p className="m-0 text-xs text-hit">{snap.error}</p>}
          </div>
        </Panel>
      )}
      {captain && (
        <Panel className="sm:grid-cols-[minmax(0,1.1fr)_1fr] sm:items-center">
          <div className="relative aspect-[8/5] overflow-hidden rounded-xl border border-line bg-[radial-gradient(circle_at_50%_30%,#3d8fd0,#0e2a3b_75%)]">
            <Suspense fallback={null}>
              <FlagshipViewer rank={viewRank} look={look} reducedMotion={reducedMotion} />
            </Suspense>
            {preview && (
              <div className="absolute inset-x-2 top-2 flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-semibold text-ink backdrop-blur-sm">Preview · {look.title}</span>
                <button type="button" onClick={() => setPreview(null)} className="rounded-full border border-line bg-black/55 px-2.5 py-1 text-[11px] font-semibold backdrop-blur-sm hover:border-brass">
                  Back to my ship
                </button>
              </div>
            )}
            {flagshipArt && (
              <figure className="absolute right-2 bottom-2 m-0 grid w-24 gap-0.5 rounded-md border border-line bg-black/40 p-1 backdrop-blur-sm sm:w-40">
                <SvgArt svg={flagshipArt} alt="Your flagship as the realm draws it" className="w-full rounded-sm" />
                <figcaption className="text-center text-[9px] text-muted">GRC721 · drawn by the realm</figcaption>
              </figure>
            )}
          </div>
          <div className="grid gap-4">
            <div>
              <p className="m-0 text-xs tracking-[0.12em] break-all text-muted uppercase">{accountId}</p>
              <Nickname name={captain.player.display_name} busy={busy} onSave={(n) => session.rename(n)} error={snap.error} />
            </div>
            <div className="grid gap-1.5">
              <div className="flex items-baseline justify-between">
                <p className="m-0 font-display text-2xl font-bold">
                  {progress.rank}
                  <span className="ml-2 font-sans text-sm font-semibold text-muted">{shipClass(progress.rank)}</span>
                </p>
                <p className="m-0 text-xs text-muted tabular-nums">
                  {ship?.xp ?? 0} XP
                  {progress.next ? ` · next: ${progress.next}, a ${shipClass(progress.next).toLowerCase()}, at ${ship?.next_rank_xp}` : " · top rank"}
                </p>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.share * 100)} aria-label="Progress to the next rank">
                <div className="h-full rounded-full bg-brass" style={{ width: `${progress.share * 100}%` }} />
              </div>
              <p className="m-0 text-xs text-muted">+10 XP per hit you land, +100 for a win. Only battles of 20 shots or more count.</p>
            </div>
            {cabin && !cabin.flagship && (
              <div className="grid gap-1.5 rounded-xl border border-brass/50 bg-brass/10 p-3">
                <p className="m-0 text-sm font-semibold">Your flagship is not on chain yet.</p>
                <p className="m-0 text-xs text-muted">Launch it as a GRC721 token bound to you. The realm draws it, and it gains a mast with every rank.</p>
                <Button variant="brass" size="sm" disabled={busy} onClick={async () => after(await session.claimFlagship())} className="justify-self-start">
                  <Anchor aria-hidden />
                  Launch the flagship
                </Button>
              </div>
            )}
            {snap.busy && (
              <p className="m-0 inline-flex items-center gap-2 text-xs text-muted">
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
                {snap.busy}…
              </p>
            )}
            {snap.error && <p className="m-0 text-xs text-hit">{snap.error}</p>}
          </div>
        </Panel>
      )}

      <RankLadder current={progress.rank} thumbs={thumbs} />

      {captain && (
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Gold" value={Number(captain.player.gold).toLocaleString("en-US")} />
          <Stat label="Battles" value={captain.player.games_vs_nauarch} />
          <Stat label="Won / lost" value={`${captain.player.wins} / ${captain.player.losses}`} />
          <Stat label="Sinking streak" value={cabin?.relics.streak ?? 0} />
        </section>
      )}

      <Panel>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="m-0 font-display text-2xl font-bold">Skins</h2>
          <p className="m-0 max-w-[560px] text-xs text-muted">
            Each skin is a GRC721 token in your wallet. Three are free, four come with rank, and three can be bought with GNOT, half of which goes to the season prize fund and half to the harbour.{guestAllowed() ? " On testnet the harbour uses it to fuel new captains; a guest key starts with 5 GNOT, so the dearest one needs Adena or a later top-up." : ""} None of them changes a shot.
          </p>
        </div>
        {!cabin ? (
          failed ? (
            <p className="m-0 text-xs text-hit">
              Could not read your relics from the chain.{" "}
              <button type="button" className="underline" onClick={() => setReload((n) => n + 1)}>
                Try again
              </button>
            </p>
          ) : (
            <Loader2 className="size-4 animate-spin text-muted" aria-label="Loading skins" />
          )
        ) : (
          <>
          <Suspense fallback={null}>
            <ShipThumbs rank={progress.rank} wanted={[...RANKS.map(([r]) => ({ name: `rank:${r}`, look, rank: r })), ...cabin.all.map((n) => ({ name: n, look: skinLook(n) }))]} onThumb={addThumb} />
          </Suspense>
          <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-3 lg:grid-cols-5">
            {cabin.all.map((name) => {
              const l = skinLook(name);
              const offer = offerFor(cabin, name, progress.rank);
              const owned = cabin.owned.includes(name);
              const on = equipped === name && owned;
              const minted = cabin.catalog.skins.find((x) => x.name === name)?.minted ?? 0;
              const glow = l.lights?.color ?? l.aura?.color ?? null;
              const act = async (): Promise<void> => {
                if (offer.kind === "free") return after(await session.claimSkin(name, 0));
                if (owned) return void equip(name);
                if (offer.kind === "buy") return after(await session.claimSkin(name, offer.ugnot));
                setPreview(name);
              };
              return (
                <li key={name} className={cn("grid gap-2 rounded-xl border border-line bg-white/5 p-3 transition-colors", on && "border-brass bg-brass/10", preview === name && "border-ink/60")}>
                  <button
                    type="button"
                    onClick={() => setPreview(owned ? null : name)}
                    aria-label={owned ? `${l.title}: show your flagship as it flies now` : `Preview the ${l.title} skin`}
                    className="relative grid aspect-[40/33] place-items-center overflow-hidden rounded-lg bg-[radial-gradient(circle_at_50%_35%,#2f7fb8,#0e2a3b_78%)]"
                    style={glow ? { boxShadow: `inset 0 0 32px ${glow}66` } : undefined}
                  >
                    {(thumbs[name] ?? thumbCache.get(name)) ? (
                      <img src={thumbs[name] ?? thumbCache.get(name)} alt="" className={cn("h-full w-full object-cover", !owned && "opacity-80 saturate-75")} />
                    ) : (
                      <Loader2 className="size-5 animate-spin text-ink/50" aria-hidden />
                    )}
                    <span className="absolute top-1.5 left-1.5 flex gap-0.5" aria-hidden>
                      {[l.hull ?? "#c98a5a", l.sail, l.flag].map((c) => (
                        <span key={c} className="size-3 rounded-full border border-white/40" style={{ background: c }} />
                      ))}
                    </span>
                    {!owned && <Lock className="absolute top-1.5 right-1.5 size-4 text-ink/80" aria-hidden />}
                    <span className="absolute right-1.5 bottom-1 text-[10px] text-ink/70 tabular-nums">{minted} minted</span>
                  </button>
                  <span className="text-xs font-semibold">{l.title}</span>
                  {on ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-brass">
                      <Check className="size-3.5" aria-hidden />
                      Your colours
                    </span>
                  ) : (
                    <Button
                      variant={offer.kind === "buy" || offer.kind === "free" ? "brass" : "glass"}
                      size="sm"
                      disabled={busy || offer.kind === "rank" || offer.kind === "season"}
                      className="h-auto min-h-8 py-1.5 text-center leading-tight whitespace-normal"
                      onClick={() => void act()}
                    >
                      {offer.kind === "buy" && <Coins aria-hidden />}
                      {offerLabel(offer)}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
          </>
        )}
      </Panel>

      <SeasonDesk viewer={viewer} accountId={accountId} cabin={cabin} busy={busy} onClaim={async (n) => after(await session.claimSeason(n))} version={reload} />

      {cabin && <Medals cabin={cabin} viewer={viewer} busy={busy} onStrike={async (kind) => after(await session.claimMedal(kind))} />}
    </>
  );
}

function SeasonDesk({
  viewer,
  accountId,
  cabin,
  busy,
  onClaim,
  version,
}: {
  readonly viewer: Viewer;
  readonly accountId: string;
  readonly cabin: Cabin | null;
  readonly busy: boolean;
  readonly onClaim: (n: number) => Promise<void>;
  readonly version: number;
}) {
  const [board, setBoard] = useState<BountyBoard | null>(null);
  const [past, setPast] = useState<SeasonView | null>(null);
  useEffect(() => {
    let alive = true;
    readBounties(viewer, accountId)
      .then((b) => alive && setBoard(b))
      .catch(() => undefined);
    readSeason(viewer)
      .then((s) => (s.current > 0 ? readSeason(viewer, s.current - 1) : null))
      .then((p) => alive && setPast(p))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [viewer, accountId, version]);
  const place = past ? podiumPlace(past, accountId) : -1;
  const taken = past ? (past.claimed ?? []).includes(accountId) || (cabin ? cabin.relics.relics.some((r) => r.kind === "skin" && r.id.startsWith("skin/season-") && r.id.endsWith(`/${past.season}`)) : false) : false;
  const left = board ? boardTimeLeft(board) : "";
  return (
    <Panel>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="m-0 font-display text-2xl font-bold">Daily missions</h2>
        <p className="m-0 max-w-[560px] text-xs text-muted">
          Three new missions every day. Win a battle of 20 shots or more by sinking the fleet and meet one, and the realm pays you on the spot from the Nauarch's treasury, while it holds the gold. {left && `New board in ${left.replace(" left", "")}.`}
        </p>
      </div>
      {!board ? (
        <Loader2 className="size-4 animate-spin text-muted" aria-label="Loading missions" />
      ) : (
        <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-3">
          {board.bounties.map((b) => (
            <li key={b.kind} className={cn("grid gap-1 rounded-xl border border-line bg-white/5 p-3", b.done_in !== null && "border-ok/60 bg-ok/10")}>
              <span className="text-sm font-semibold">{b.title}</span>
              <span className="text-xs text-muted">{b.note}.</span>
              <span className="text-xs font-semibold text-brass tabular-nums">
                {b.done_in !== null ? `+${b.paid_gold ?? 0} gold · +${b.xp} XP · paid in battle ${b.done_in}` : `+${b.gold} gold · +${b.xp} XP`}
              </span>
            </li>
          ))}
        </ul>
      )}
      {past && place >= 0 && (
        <div className="grid gap-1.5 rounded-xl border border-brass/50 bg-brass/10 p-3">
          <p className="m-0 text-sm font-semibold">
            You finished #{place + 1} in last week's season.
          </p>
          {taken ? (
            <p className="m-0 text-xs text-muted">Your season colours are in your cabin.</p>
          ) : (
            <Button variant="brass" size="sm" disabled={busy} onClick={() => void onClaim(past.season)} className="justify-self-start">
              <Crown aria-hidden />
              Take the {past.podium[place]?.replace("season-", "")} colours
            </Button>
          )}
        </div>
      )}
    </Panel>
  );
}

function Medals({ cabin, viewer, busy, onStrike }: { readonly cabin: Cabin; readonly viewer: Viewer; readonly busy: boolean; readonly onStrike: (kind: string) => Promise<void> }) {
  return (
    <Panel>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="m-0 font-display text-2xl font-bold">Medals</h2>
        <p className="m-0 max-w-[560px] text-xs text-muted">The realm records a medal the moment a proven battle earns it. Strike it into a GRC721 token bound to you; a battle medal links back to the battle that won it.</p>
      </div>
      <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-3 lg:grid-cols-5">
        {cabin.catalog.medals.map((m) => {
          const e = cabin.relics.earned.find((x) => x.kind === m.kind);
          const token = cabin.relics.relics.find((r) => r.kind === "medal" && r.name === m.kind)?.id ?? null;
          return <MedalCard key={m.kind} medal={m} earned={e ?? null} token={token} viewer={viewer} busy={busy} onStrike={onStrike} />;
        })}
      </ul>
    </Panel>
  );
}

interface MedalCardProps {
  readonly medal: MedalInfo;
  readonly earned: EarnedMedal | null;
  readonly token: string | null;
  readonly viewer: Viewer;
  readonly busy: boolean;
  readonly onStrike: (kind: string) => Promise<void>;
}

function MedalCard({ medal, earned, token, viewer, busy, onStrike }: MedalCardProps) {
  const art = useArt(viewer, token, null);
  return (
    <li className={cn("grid content-start gap-2 rounded-xl border border-line bg-white/5 p-3", token && "border-brass/70")}>
      <div className="grid aspect-square place-items-center rounded-lg bg-black/25">
        {art ? <SvgArt svg={art} alt={`${medal.title} medal`} className="size-3/4" /> : <MedalBadge kind={medal.kind} earned={earned !== null} className="w-3/4" />}
      </div>
      <span className="text-sm font-semibold">{medal.title}</span>
      <span className="text-xs text-muted">{medal.note}.</span>
      {token ? (
        <span className="text-xs font-semibold text-brass">In your cabin</span>
      ) : earned ? (
        <Button variant="brass" size="sm" disabled={busy} onClick={() => void onStrike(medal.kind)}>
          Strike it · battle {earned.battle}
        </Button>
      ) : (
        <span className="inline-flex items-center gap-1 text-xs text-muted">
          <Lock className="size-3" aria-hidden />
          Not yet earned
        </span>
      )}
    </li>
  );
}

interface NicknameProps {
  readonly name: string;
  readonly busy: boolean;
  readonly error: string | null;
  readonly onSave: (name: string) => Promise<boolean>;
}

function Nickname({ name, busy, error, onSave }: NicknameProps) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  const valid = validNickname(value);
  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (!valid || busy) return;
    if (await onSave(value)) setEditing(false);
  };
  if (!editing)
    return (
      <div className="flex items-center gap-2">
        <p className="m-0 font-display text-4xl leading-tight font-bold break-all">{name}</p>
        <button type="button" onClick={() => setEditing(true)} className="rounded-md p-1 text-muted hover:text-ink" aria-label="Rename your captain">
          <Pencil className="size-4" aria-hidden />
        </button>
      </div>
    );
  return (
    <form onSubmit={submit} className="grid gap-1.5">
      <label className="text-xs text-muted" htmlFor="nickname">
        Captain's name, {NICK_HINT}
      </label>
      <div className="flex gap-2">
        <input
          id="nickname"
          value={value}
          maxLength={NICK_MAX}
          autoComplete="off"
          onChange={(e) => setValue(e.target.value)}
          className="min-w-0 flex-1 rounded-lg border border-line bg-black/20 px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-brass"
        />
        <Button type="submit" variant="brass" disabled={!valid || busy}>
          Save
        </Button>
      </div>
      {!valid && value.length > 0 && <p className="m-0 text-xs text-hit">Names are {NICK_HINT}.</p>}
      {error && <p className="m-0 text-xs text-hit">{error}</p>}
    </form>
  );
}
