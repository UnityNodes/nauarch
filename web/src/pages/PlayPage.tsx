import { aimFor, explainAim } from "@/game/explain";
import { Anchor, ArrowLeft, Flag, Loader2, Swords, WifiOff } from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DuelInvite, duelFromLocation, JoinDuel, type DuelInviteRef } from "@/ui/DuelCards";
import { Button } from "@/components/ui/button";
import { hitsOnMe, hitsOnThem, opponentOf, outcome, sideOf } from "@/game/engine";
import type { GameSession } from "@/game/session";
import { approvesEachMove, useReducedMotion, useSession } from "@/game/useGame";
import { useBattleFeed, type CalloutTone } from "@/game/useBattleFeed";
import type { Mood } from "@/ui/NauarchPortrait";
import { useBounties, useRivalLook, useSkins, type HarbourStats } from "@/game/useHarbour";
import { useBackStep } from "@/lib/backStep";
import { music } from "@/lib/musicBox";
import { sound } from "@/lib/sound";
import { CalloutBanner } from "@/ui/CalloutBanner";
import { EncounterCard, type BattleMode } from "@/world/EncounterCard";
import { foundCove, keepCove } from "@/world/cove";
import type { PlaceDeskProps } from "@/world/PlaceDesks";
import { useMapCaptains } from "@/world/useMapCaptains";
import type { Encounter } from "@/world/encounter";
import { NeedsWebGL } from "@/ui/NeedsWebGL";
import { canUseUltra } from "@/scene/ultra/support";
import { flagshipFor } from "@/scene/flagship";
import { heightGrid } from "@/scene/chart/heightGrid";
import { randomSeaDay, seaDayForBattle } from "@/scene/weatherChoice";
import { makePrices } from "@/lib/chain";
import { battleCost, costLine } from "@/lib/fees";
import { activeNetwork } from "@/lib/network";
import { savedWallet } from "@/lib/adena";
import { loadOrCreateKey } from "@/lib/guest";
import { browserStorage } from "@/lib/storage";
import { FleetTray } from "@/ui/FleetTray";
import { useLockOn } from "@/game/useLockOn";
import { answeredShots, leaveText, stakesText, useScoredShots } from "@/game/stakes";
import { clearWater, confirmedSunk, mergeSunk } from "@/lib/sunk";
import type { AppConfig } from "@/lib/config";
import { txLink } from "@/lib/config";
import { tierOf, tiersOf, TOP_TIER } from "@/lib/ladder";
import { cryptoRng, legalFleetText, placeFleet, ships } from "@/lib/fleet";
import { cellName, cn } from "@/lib/utils";
import { EndCard } from "@/ui/EndCard";
import { FireByName } from "@/ui/FireByName";
import { Landing } from "@/ui/Landing";
import { RotateGate } from "@/ui/RotateGate";
import { DailyMissions } from "@/ui/DailyMissions";
import { Setup } from "@/ui/Setup";
import { ShipPicker } from "@/ui/ShipPicker";
import { NauarchBubble } from "@/ui/NauarchBubble";
import { RevealSeal } from "@/ui/RevealSeal";
import { TopBar } from "@/ui/TopBar";
import { DuelChat } from "@/ui/DuelChat";
import { ResultSplash } from "@/ui/ResultSplash";
import { turnOf, TurnBanner, type Turn } from "@/ui/TurnBanner";

const SeaScene = lazy(() => import("@/scene/SeaScene").then((m) => ({ default: m.SeaScene })));
const SeaChart = lazy(() => import("@/scene/chart/SeaChart").then((m) => ({ default: m.SeaChart })));

const GREETING = "The sea is calm, Captain. It will not stay that way.";
const AIM_DELAY_MS = 600;
const VEIL_IN_MS = 650;
const VEIL_HOLD_MS = 1300;
const VEIL_LIFT_MS = 1100;

interface PlayPageProps {
  readonly cfg: AppConfig;
  readonly session: GameSession;
  readonly stats: HarbourStats;
  readonly landing: boolean;
  readonly onEnter: () => void;
}

export function PlayPage({ cfg, session, stats, landing, onEnter }: PlayPageProps) {
  const snap = useSession(session);
  const reducedMotion = useReducedMotion();
  const fly = useCallback((token: string) => session.flyColours(token), [session]);
  const skins = useSkins(cfg, snap.accountId, fly);
  const chart3d = useMemo(() => canUseUltra(), []);
  useEffect(() => {
    if (chart3d) void heightGrid();
  }, [chart3d]);
  const bounties = useBounties(cfg, snap.accountId, snap.gameId);
  const [cove, setCove] = useState<{ readonly account: string; readonly medal: string } | null>(null);
  const coveMedal = cove?.account === snap.accountId ? cove.medal : (foundCove(browserStorage(), snap.accountId)?.medal ?? null);
  const onCove = useCallback((medal: string) => setCove({ account: snap.accountId, medal: keepCove(browserStorage(), snap.accountId, medal).medal }), [snap.accountId]);
  const desks = useMemo<PlaceDeskProps>(() => ({ cfg, session, accountId: snap.accountId, bounties, skins, coveMedal, onCove }), [cfg, session, snap.accountId, bounties, skins, coveMedal, onCove]);
  const myLook = skins.look;
  const [draft, setDraft] = useState<number[]>(() => placeFleet(cryptoRng()));
  const inBattle = snap.gameId !== null;
  const cells = inBattle ? snap.board?.cells ?? null : draft;
  const myShips = useMemo(() => (cells ? ships(cells) : []), [cells]);
  const step = snap.step?.kind ?? null;
  const g = snap.game;
  const result = g ? outcome(g, snap.accountId) : null;
  const settled = g?.status === "Finished";
  const startLadder = useRef<{ readonly id: number; readonly ladder: number } | null>(null);
  if (g && result === null && snap.captain && startLadder.current?.id !== g.id) startLadder.current = { id: g.id, ladder: snap.captain.player.ladder };
  const ladderAtStart = g && startLadder.current?.id === g.id ? startLadder.current.ladder : null;
  const duel = g?.mode === "PvP";
  const unscored = g?.status === "Finished" && g.scored === false;
  const rivalId = duel && g ? opponentOf(g, snap.accountId) : null;
  const rivalLook = useRivalLook(cfg, rivalId && rivalId !== snap.accountId ? rivalId : null);
  const rival = duel ? (snap.opponentName ?? (g && opponentOf(g, snap.accountId) !== snap.accountId ? "Your friend" : null)) : null;
  const theyRevealed = g ? (sideOf(g, snap.accountId) === "a" ? g.revealed_b : g.revealed_a) : false;
  const [joinRef, setJoinRef] = useState<DuelInviteRef | null>(() => duelFromLocation(window.location.search, window.location.hash, window.location.pathname));
  const joinId = joinRef?.gameId ?? null;
  const [joinHost, setJoinHost] = useState<string | null>(null);
  const ladder = snap.captain?.player.ladder ?? 0;
  const [tierPick, setTier] = useState<number | null>(null);
  const foeTier = tierOf(stats.treasury, g ? (g.tier ?? TOP_TIER) : Math.min(tierPick ?? ladder, ladder));
  const foe = foeTier.name;
  const enemyLabel = duel ? (rival ?? "Your friend") : !inBattle && joinId !== null ? (joinHost ?? "Your friend") : foe;
  const line = snap.lines.at(-1) ?? null;
  const lastHis = g && !duel ? snap.history.filter((s) => s.by === g.b).at(-1) : undefined;
  const reason = aimFor(snap.aims, lastHis?.index);
  const note = reason ? explainAim(reason) : null;
  const verifyHref = snap.gameId !== null ? `/verify/${snap.gameId}` : null;
  const txHref = useCallback((h: string | null) => txLink(cfg, h), [cfg]);

  const sunkTheirs = useMemo(() => mergeSunk(confirmedSunk(snap.marks.enemy), snap.announcedSunk), [snap.marks.enemy, snap.announcedSunk]);
  const clearCells = useMemo(() => clearWater(sunkTheirs, snap.marks.enemy), [sunkTheirs, snap.marks.enemy]);
  const heat = stats.admiralty && stats.admiralty.boards_counted > 0 ? stats.admiralty.heat : null;
  const lastMine = useMemo(() => [...snap.history].reverse().find((s) => s.by === snap.accountId) ?? null, [snap.history, snap.accountId]);
  const watching = !duel && inBattle && result === null && (step === "thinking" || (step === "wait" && lastMine?.result === "Miss"));
  const theirLast = useMemo(() => [...snap.history].reverse().find((s) => s.by !== snap.accountId) ?? null, [snap.history, snap.accountId]);
  const feed = useBattleFeed({ myShips, myMarks: snap.marks.mine, enemyMarks: snap.marks.enemy, sunkTheirs, heat, boards: stats.admiralty?.boards_counted ?? 0, rival: duel ? (rival ?? "Your friend") : null, foe, gameId: snap.gameId, aims: snap.aims });
  const shotsInAir = feed.flight !== null || feed.settling;
  const quiet = feed.quiet;
  const lock = useLockOn(snap.gameId, theirLast?.n ?? null, theirLast?.index ?? null, !duel, feed.flight?.side === "mine" || feed.settling);
  const spyglass = useMemo(() => (!duel && inBattle && result === null && lock !== null ? [lock] : null), [duel, inBattle, result, lock]);
  const spyglassOn = lock !== null || watching;
  const refusal = useCallback(
    (index: number): string | null => (snap.marks.enemy.has(index) ? `You already fired at ${cellName(index)}.` : clearCells.has(index) ? `No ship can be at ${cellName(index)}: it touches a sunk ship.` : null),
    [snap.marks.enemy, clearCells],
  );
  const onFire = useCallback(
    (index: number) => {
      sound.unlock();
      if (clearCells.has(index) || shotsInAir || !quiet()) return;
      void session.fire(index);
    },
    [session, clearCells, shotsInAir, quiet],
  );
  const rungPick = Math.min(tierPick ?? ladder, ladder);
  const sail = useCallback(() => {
    sound.unlock();
    void session.start(draft, rungPick);
  }, [session, draft, rungPick]);
  const challenge = useCallback(() => {
    sound.unlock();
    void session.startDuel(draft);
  }, [session, draft]);
  const forgetInvite = useCallback(() => {
    setJoinRef(null);
    window.history.replaceState(null, "", "/");
  }, []);
  const accept = useCallback(() => {
    if (joinRef === null) return;
    void session.join(joinRef.gameId, joinRef.secret, draft).then((ok) => ok && forgetInvite());
  }, [session, draft, joinRef, forgetInvite]);
  const [view, setView] = useState<"chart" | "setup">("chart");
  const [encounter, setEncounter] = useState<Encounter | null>(null);
  const captains = useMapCaptains(cfg, snap.accountId);
  const [dayPick, setDayPick] = useState(() => randomSeaDay());
  const seaDay = useMemo(() => seaDayForBattle(snap.gameId, dayPick), [snap.gameId, dayPick]);
  const chatKey = useMemo(() => (savedWallet(browserStorage()) === "guest" ? loadOrCreateKey(browserStorage()).secretKey : null), []);
  const again = useCallback(() => {
    session.leave();
    setDraft(placeFleet(cryptoRng()));
    setDayPick(randomSeaDay());
    setView("chart");
  }, [session]);
  const [mode, setMode] = useState<BattleMode>("nauarch");
  const [cost, setCost] = useState<string | null>(null);
  useEffect(() => {
    if (activeNetwork() !== "mainnet") return;
    let live = true;
    makePrices(cfg.rpcUrl)()
      .then((p) => live && setCost(costLine(battleCost(p))))
      .catch(() => live && setCost(null));
    return () => {
      live = false;
    };
  }, [cfg.rpcUrl]);
  const [askLeave, setAskLeave] = useState(false);
  const leaving = snap.busy === "Striking colours";
  const strike = useCallback(() => {
    setAskLeave(false);
    void session.resign();
  }, [session]);
  useEffect(() => {
    if (!inBattle || result !== null) setAskLeave(false);
  }, [inBattle, result]);
  const [veil, setVeil] = useState<"off" | "on" | "lifting">("off");
  const veiled = useCallback((go: () => void) => {
    if (!chart3d || reducedMotion) return go();
    setVeil("on");
    window.setTimeout(() => {
      go();
      window.setTimeout(() => setVeil("lifting"), VEIL_HOLD_MS);
      window.setTimeout(() => setVeil("off"), VEIL_HOLD_MS + VEIL_LIFT_MS);
    }, VEIL_IN_MS);
  }, [chart3d, reducedMotion]);
  const toChart = useCallback(() => veiled(() => setView("chart")), [veiled]);
  useBackStep(view === "setup" && !inBattle && !landing, toChart);
  const toSetup = useCallback((next: BattleMode, rungAt?: number) => {
    sound.unlock();
    setEncounter(null);
    setMode(next);
    setTier(rungAt ?? null);
    veiled(() => setView("setup"));
  }, [veiled]);

  const canFire = (step === "fire" || snap.canQueue) && snap.busy === null && !shotsInAir;
  const theirTurn = duel ? step === "wait" || step === "answer" : spyglassOn;
  const focus = inBattle && result === null ? (theirTurn ? "mine" : "enemy") : null;
  const planned = inBattle && !result ? turnOf({ wallet: approvesEachMove(cfg.realm, snap.accountId), step: snap.canQueue ? "fire" : step, busy: snap.busy, aiming: snap.marks.aiming, incoming: g?.pending_index ?? null, rival, phase: g?.status ?? null, foe: duel ? null : foe }) : null;
  const turn = planned && (step === "fire" || snap.canQueue) && shotsInAir ? inFlightTurn(feed.flight, duel ? (rival ?? "Your friend") : foe) : planned;
  const showLanding = landing && !inBattle && joinId === null;
  const onChart = !inBattle && joinId === null && !landing && view === "chart";
  useEffect(() => {
    if (landing && snap.gameId !== null) onEnter();
  }, [landing, snap.gameId, onEnter]);
  const announceSunk = feed.announce;
  useEffect(() => {
    for (const ship of snap.announcedSunk) announceSunk(ship);
  }, [snap.announcedSunk, announceSunk]);
  useEffect(() => {
    music.play(inBattle && result === null ? "battle" : "harbour");
  }, [inBattle, result]);
  useEffect(() => () => music.play("harbour"), []);
  const final = settled && !unscored ? result : null;
  const heard = useRef(final);
  useEffect(() => {
    if (final === heard.current) return;
    heard.current = final;
    if (final === "won") music.sting("victory");
    else if (final === "lost") music.sting("defeat");
  }, [final]);
  const rename = useCallback((name: string) => session.rename(name), [session]);
  const shuffle = useCallback(() => setDraft(placeFleet(cryptoRng())), []);
  const player = snap.captain?.player ?? null;
  const gold = player && /^\d+$/.test(player.gold) ? BigInt(player.gold) : null;
  const scoredShots = useScoredShots(cfg);
  const stakes = inBattle && g && !duel && !result && !snap.history.some((s) => s.by === snap.accountId) && step !== "lost-board" ? stakesText(foeTier.bounty, g.stake, scoredShots) : null;

  return (
    <main className="fixed inset-0">
      {veil !== "off" && (
        <div
          aria-hidden
          className={cn("pointer-events-none fixed inset-0 z-[6] bg-[radial-gradient(ellipse_at_50%_55%,#c9d4d8_0%,#9fb0b7_45%,#5d6f78_100%)] transition-opacity ease-out", veil === "lifting" ? "opacity-0 duration-[1100ms]" : "animate-[veil_650ms_ease-in_both] opacity-100")}
        />
      )}
      {onChart && chart3d && (
        <Suspense fallback={null}>
          <SeaChart captains={captains} myLook={myLook} myRank={snap.captain?.ship?.rank ?? null} reducedMotion={reducedMotion} paused={snap.busy !== null} unveiled={coveMedal !== null} onEncounter={setEncounter} treasury={stats.treasury} />
        </Suspense>
      )}
      {onChart && !chart3d && <NeedsWebGL />}
      {!onChart && (
      <Suspense fallback={<div className="grid h-full place-items-center bg-gradient-to-b from-[#6d7b80] to-[#2e4952] font-semibold text-deep">Raising the fleets…</div>}>
        <SeaScene
          myShips={myShips}
          myFlagship={flagshipFor(snap.captain?.ship?.rank)}
          myMarks={snap.marks.mine}
          enemyMarks={snap.marks.enemy}
          enemyShips={snap.enemyFleet}
          aiming={snap.marks.aiming}
          canFire={canFire}
          reducedMotion={reducedMotion}
          onFire={onFire}
          myLook={myLook}
          enemyLabel={enemyLabel}
          enemyHulls={duel ? (rivalLook?.hulls ?? "brine") : "nauarch"}
          enemyLook={duel ? rivalLook : null}
          seaDay={seaDay}
          enemyWrecks={sunkTheirs}
          enemyClear={clearCells}
          spyglass={spyglass}
          spyglassLocked={lock !== null}
          spyglassOn={lock !== null}
          storm={watching}
          beaconOut={!duel && !unscored && result === "won"}
          captainWins={snap.captain?.ship?.wins ?? null}
          harbour={showLanding}
          focus={focus}
          aimDelayMs={duel ? 0 : AIM_DELAY_MS}
          onLaunch={feed.onLaunch}
          onLand={feed.onLand}
          onQueued={feed.onQueued}
        />
      </Suspense>
      )}

      <CalloutBanner callout={result === null ? feed.callout : null} />
      <ResultSplash gameId={snap.gameId} outcome={unscored || !settled ? null : result} reason={g?.finish_reason ?? null} opponent={duel ? (rival ?? "Your friend") : foe} reducedMotion={reducedMotion} />

      {inBattle && step !== "invite" && step !== "lost-board" && (result === null || step === "done") && (
        <div className="fixed top-[calc(68px+env(safe-area-inset-top))] left-[max(16px,env(safe-area-inset-left))] z-20 grid justify-items-start gap-2 max-md:top-[calc(100px+env(safe-area-inset-top))] short:top-[calc(44px+env(safe-area-inset-top))]">
          <button
            type="button"
            onClick={() => (result === null ? setAskLeave((v) => !v) : again())}
            disabled={leaving}
            aria-expanded={result === null ? askLeave : undefined}
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line bg-glass pr-4 pl-3 text-sm font-semibold backdrop-blur-md hover:border-brass disabled:opacity-60 short:h-8 short:text-xs"
          >
            {leaving ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ArrowLeft className="size-4" aria-hidden />}
            {leaving ? "Striking colours" : "Back to the sea"}
          </button>
          {askLeave && result === null && !leaving && (
            <div role="dialog" aria-label="Leave the battle" className="grid max-w-[280px] gap-2.5 rounded-2xl border border-line bg-glass p-3.5 text-[13px] backdrop-blur-md">
              <p className="m-0 font-semibold">Leave this battle?</p>
              <p className="m-0 text-muted">{leaveText({ duel, answered: g ? answeredShots(g.shots, g.pending_index) : 0, scoredShots, stake: g?.stake ?? "", foe })}</p>
              <div className="flex gap-2">
                <Button size="sm" onClick={strike} disabled={snap.busy !== null}>
                  <Flag aria-hidden />
                  Strike colours
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setAskLeave(false)}>
                  Stay and fight
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {inBattle && step !== "invite" && step !== "lost-board" && (
        <div className="fixed top-[calc(124px+env(safe-area-inset-top))] left-[max(16px,env(safe-area-inset-left))] z-10 w-[268px] max-md:hidden short:hidden">
          <FleetTray look={myLook} enemyMarks={snap.marks.enemy} myShips={myShips} myMarks={snap.marks.mine} sunkTheirs={sunkTheirs} enemyLabel={duel ? (rival ?? "Your friend") : foe} duel={duel} />
        </div>
      )}

      <RevealSeal show={inBattle && result !== null && (duel ? theyRevealed && g !== null && legalFleetText(sideOf(g, snap.accountId) === "a" ? g.fleet_b : g.fleet_a) : snap.enemyFleet !== null && g?.revealed_b === true)} tx={duel ? null : snap.enemyRevealTx} txHref={duel ? null : txLink(cfg, snap.enemyRevealTx)} reducedMotion={reducedMotion} opponent={duel ? (rival ?? "Your friend") : foe} />

      {!inBattle && joinId === null && !landing && view === "setup" && (
        <button
          type="button"
          onClick={toChart}
          aria-label="Back to the sea chart"
          className="fixed top-[calc(68px+env(safe-area-inset-top))] left-[max(16px,env(safe-area-inset-left))] z-20 inline-flex h-10 items-center gap-1.5 rounded-full border border-line bg-glass pr-4 pl-3 text-sm font-semibold backdrop-blur-md hover:border-brass max-md:top-[calc(100px+env(safe-area-inset-top))] short:top-[calc(44px+env(safe-area-inset-top))] short:h-8 short:text-xs"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Back to the sea
        </button>
      )}

      {!inBattle && joinId === null && !landing && view === "setup" && bounties && bounties.bounties.length > 0 && (
        <DailyMissions bounties={bounties.bounties} className="fixed top-[calc(68px+env(safe-area-inset-top))] right-[max(16px,env(safe-area-inset-right))] z-30 max-md:top-[calc(100px+env(safe-area-inset-top))] short:top-[calc(6px+env(safe-area-inset-top))] short:right-[max(60px,calc(env(safe-area-inset-right)+44px))]" />
      )}

      <TopBar myHits={g ? hitsOnMe(g, snap.accountId) : 0} enemyHits={g ? hitsOnThem(g, snap.accountId) : 0} showScore={inBattle && step !== "invite"} verifyHref={step === "invite" ? null : verifyHref} enemyLabel={duel ? (rival ?? "Friend") : foeTier.title} />

      {turn && <TurnBanner turn={turn} busy={snap.busy !== null} deadlineAt={snap.deadlineAt} duel={duel} />}
      {!turn && snap.busy && (
        <div role="status" className="pointer-events-none fixed top-[calc(68px+env(safe-area-inset-top))] max-md:top-[calc(106px+env(safe-area-inset-top))] left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full border border-line bg-glass px-3.5 py-1.5 text-xs whitespace-nowrap backdrop-blur-md">
          <Loader2 className="size-3.5 animate-spin" aria-hidden />
          {snap.busy}…
        </div>
      )}

      <div className={cn("fixed bottom-[calc(16px+env(safe-area-inset-bottom))] left-[max(16px,env(safe-area-inset-left))] z-10 max-sm:bottom-[calc(140px+env(safe-area-inset-bottom))] short:bottom-[calc(10px+env(safe-area-inset-bottom))] short:left-[max(10px,env(safe-area-inset-left))]", (showLanding || onChart || step === "invite" || (!inBattle && joinId !== null)) && "hidden", result && "max-sm:hidden")}>
        {duel && chatKey && snap.gameId !== null && step !== "lost-board" ? (
          <DuelChat apiUrl={cfg.apiUrl} gameId={snap.gameId} me={snap.accountId} secretKey={chatKey} rival={rival ?? "Your friend"} />
        ) : (
          <NauarchBubble mood={moodOf(feed.last)} line={line} thinking={watching} fallback={GREETING} name={foe} txHref={txHref} note={note} opponent={duel ? (rival ?? "Your friend") : null} inviting={step === "invite"} />
        )}
      </div>

      <div className="fixed right-[max(16px,env(safe-area-inset-right))] bottom-[calc(16px+env(safe-area-inset-bottom))] z-10 grid justify-items-end gap-2 max-sm:left-[max(16px,env(safe-area-inset-left))] short:right-[max(10px,env(safe-area-inset-right))] short:bottom-[calc(10px+env(safe-area-inset-bottom))] short:gap-1.5">
        {(snap.error || snap.offline) && (
          <p role="alert" className="m-0 inline-flex max-w-[280px] items-center gap-1.5 rounded-xl border border-hit/50 bg-glass px-3 py-2 text-xs backdrop-blur-md">
            {snap.offline && <WifiOff className="size-3.5 shrink-0 text-hit" aria-hidden />}
            {snap.offline ? "Lost contact with the chain. Retrying…" : snap.error}
          </p>
        )}
        {onChart && encounter && <EncounterCard encounter={encounter} stats={stats} busy={snap.busy !== null} ladder={ladder} onBattle={toSetup} onClose={() => setEncounter(null)} desks={desks} />}
        {onChart && (
          <div className="flex flex-wrap justify-end gap-2">
            <ShipPicker owned={skins.owned} all={skins.all} equipped={skins.equipped} failed={skins.failed} onPick={skins.equip} />
            <Button variant="glass" onClick={() => toSetup("friend")} disabled={snap.busy !== null}>
              <Swords aria-hidden />
              Invite a friend
            </Button>
            <Button variant="brass" onClick={() => toSetup("nauarch")} disabled={snap.busy !== null}>
              <Anchor aria-hidden />
              Prepare for battle
            </Button>
          </div>
        )}
        {!inBattle && joinId === null && !landing && view === "setup" && (
          <Setup
            look={myLook}
            flagship={flagshipFor(snap.captain?.ship?.rank)}
            mode={mode}
            onMode={setMode}
            tiers={tiersOf(stats.treasury)}
            ladder={ladder}
            tier={rungPick}
            onTier={setTier}
            cost={cost}
            cells={draft}
            onCells={setDraft}
            onShuffle={shuffle}
            heat={heat}
            treasury={stats.treasury}
            gold={gold}
            name={player?.display_name ?? null}
            onRename={rename}
            skins={skins.owned}
            allSkins={skins.all}
            skin={skins.equipped}
            skinsFailed={skins.failed}
            onSkin={skins.equip}
            busy={snap.busy !== null}
            onSail={sail}
            onDuel={challenge}
          />
        )}
        {stakes && <p className="m-0 max-w-[300px] rounded-xl border border-line bg-glass px-3 py-2 text-[11px] text-muted backdrop-blur-md max-sm:hidden short:hidden">{stakes}</p>}
        {inBattle && step === "invite" && snap.gameId !== null && (duel ? <DuelInvite gameId={snap.gameId} secret={snap.invite} busy={snap.busy !== null} onCancel={() => void session.resign()} /> : <p className="m-0 max-w-[280px] rounded-xl border border-line bg-glass px-3 py-2 text-xs backdrop-blur-md">{foe} is taking his seat and sealing his board…</p>)}
        {inBattle && joinId !== null && step !== "done" && <p className="m-0 max-w-[280px] rounded-xl border border-line bg-glass px-3 py-2 text-xs backdrop-blur-md">Finish this battle first, then open the duel link again.</p>}
        {inBattle && result && verifyHref && <EndCard outcome={result} provisional={!settled} unscored={unscored} reason={g?.finish_reason ?? null} verifyHref={verifyHref} done={step === "done"} onAgain={again} rewards={snap.rewards} opponent={duel ? rival : null} foe={foe} next={!duel && g && (g.tier ?? TOP_TIER) < TOP_TIER && ladderAtStart === g.tier && ladder > (g.tier ?? TOP_TIER) ? tierOf(stats.treasury, (g.tier ?? 0) + 1).name : null} />}
        {inBattle && step === "lost-board" && (
          <div className="grid max-w-[280px] gap-2 rounded-2xl border border-line bg-glass p-3 text-[13px] backdrop-blur-md">
            {g?.status === "Revealing" ? (
              <>
                <p className="m-0">This browser lost the board of a battle that is already decided, so it cannot open your fleet. If you won, the win passes to your opponent once the reveal deadline ends.</p>
                <Button onClick={again}>
                  <ArrowLeft aria-hidden />
                  Back to the sea
                </Button>
              </>
            ) : (
              <>
                <p className="m-0">This browser lost the board of your open battle, so it cannot answer with proofs.</p>
                <Button onClick={() => void session.resign()} disabled={snap.busy !== null}>
                  <Flag aria-hidden />
                  Strike colours and start over
                </Button>
              </>
            )}
          </div>
        )}
        {inBattle && !result && step !== "lost-board" && step !== "invite" && <FireByName disabled={!canFire} onFire={onFire} refusal={refusal} />}
      </div>
      {!inBattle && joinId !== null && (
        <div className="pointer-events-none fixed inset-0 z-20 grid items-center justify-items-center px-4 max-sm:items-end max-sm:pb-[calc(20px+env(safe-area-inset-bottom))]">
          <div className="pointer-events-auto">
            <JoinDuel cfg={cfg} gameId={joinId} me={snap.accountId} busy={snap.busy !== null} onShuffle={shuffle} onAccept={accept} onDecline={forgetInvite} onHost={setJoinHost} />
          </div>
        </div>
      )}
      {showLanding && (
        <Landing
          stats={stats}
          ready
          onEnter={() => {
            toSetup("nauarch");
            onEnter();
          }}
        />
      )}
      <RotateGate active={!showLanding} />
    </main>
  );
}


function inFlightTurn(flight: { readonly side: string; readonly cell: number } | null, them: string): Turn {
  if (flight?.side === "enemy") return { side: "you", title: `Your shot · ${cellName(flight.cell)}`, sub: null };
  if (flight) return { side: "them", title: `${them} fired · ${cellName(flight.cell)}`, sub: null };
  return { side: "them", title: `${them} fires`, sub: null };
}

function moodOf(tone: CalloutTone | null): Mood {
  if (tone === "taken" || tone === "lost") return "smug";
  if (tone === "hit" || tone === "sunk") return "vexed";
  return "calm";
}
