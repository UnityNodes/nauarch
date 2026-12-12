import { Loader2, Pause, Play, RotateCcw, ShieldCheck } from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { marksFrom } from "@/game/engine";
import { buildReplay, findShowcases, isShowcase, type Replay } from "@/game/replay";
import { useBattleFeed } from "@/game/useBattleFeed";
import { useReducedMotion } from "@/game/useGame";
import { makeViewer } from "@/lib/chain";
import { txLink, type AppConfig } from "@/lib/config";
import type { ConfigView, GameView, ShotView } from "@/lib/views";
import { fetchEvidence } from "@/lib/proofs";
import { sound } from "@/lib/sound";
import { confirmedSunk } from "@/lib/sunk";
import { CalloutBanner } from "@/ui/CalloutBanner";
import { SiteHeader } from "@/ui/SiteHeader";
import { NauarchBubble } from "@/ui/NauarchBubble";
import type { Mood } from "@/ui/NauarchPortrait";
import { tierOf, TOP_TIER } from "@/lib/ladder";

const SeaScene = lazy(() => import("@/scene/SeaScene").then((m) => ({ default: m.SeaScene })));

const SHOWCASES = 6;
const REPLAY_LEAD_MS = 1800;
const TRIES = 3;
const PAUSE_MS = 1500;

async function patiently<T>(work: () => Promise<T>): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await work();
    } catch (err) {
      if (i >= TRIES) throw err;
      await new Promise((r) => setTimeout(r, PAUSE_MS * i));
    }
  }
}

type Load = { kind: "loading" } | { kind: "none" } | { kind: "error" } | { kind: "ok"; replay: Replay };

async function loadReplay(cfg: AppConfig, wanted: number | null): Promise<Replay | null> {
  const viewer = makeViewer(cfg.rpcUrl, cfg.realm);
  const games: GameView[] =
    wanted !== null
      ? [await viewer.view<GameView | null>("get_game", { game_id: wanted })].filter((g): g is GameView => g !== null && isShowcase(g))
      : await patiently(async () => findShowcases(viewer, (await viewer.view<ConfigView>("config")).games, SHOWCASES));
  for (const game of [...games].sort((x, y) => x.shots - y.shots)) {
    const id = game.id;
    const [history, ev] = await Promise.all([viewer.view<ShotView[]>("get_history", { game_id: id }), fetchEvidence(cfg.apiUrl, id).catch(() => null)]);
    const replay = buildReplay(game, history, ev);
    if (replay.nauarchShips && replay.lines.size > 0) return replay;
  }
  return null;
}

export function ReplayPage({ cfg, gameId }: { readonly cfg: AppConfig; readonly gameId: number | null }) {
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  useEffect(() => {
    let alive = true;
    loadReplay(cfg, gameId)
      .then((replay) => alive && setLoad(replay ? { kind: "ok", replay } : { kind: "none" }))
      .catch(() => alive && setLoad({ kind: "error" }));
    return () => {
      alive = false;
    };
  }, [cfg, gameId]);
  if (load.kind === "ok") return <Theatre cfg={cfg} replay={load.replay} />;
  const text = load.kind === "loading" ? "Finding a finished battle on the chain…" : load.kind === "none" ? gameId !== null ? "This battle cannot be replayed here: only a battle his side won by sinking the captain's fleet, with his record from the harbour, can be." : "No battle his side won by sinking a fleet has a full record here yet. Once one does, it plays here." : "Could not read the chain. Try again in a moment.";
  return (
    <main className="grid h-full place-items-center bg-[radial-gradient(120%_80%_at_50%_0%,#2e4952,#0e171d_70%)] px-4 text-center">
      <div className="grid justify-items-center gap-3">
        <h1 className="m-0 font-display text-4xl font-bold">Replay</h1>
        {load.kind === "loading" && <Loader2 className="size-5 animate-spin text-brass" aria-hidden />}
        <p className="m-0 max-w-sm text-muted">{text}</p>
        <a href="/fair-play" className="text-xs text-brass underline-offset-2 hover:underline">
          Back to Fair play
        </a>
      </div>
    </main>
  );
}

function moodOf(tone: string | null): Mood {
  if (tone === "taken" || tone === "lost") return "smug";
  if (tone === "hit" || tone === "sunk") return "vexed";
  return "calm";
}

function Theatre({ cfg, replay }: { readonly cfg: AppConfig; readonly replay: Replay }) {
  const { game, history } = replay;
  const reduced = useReducedMotion();
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const shown = useMemo(() => history.slice(0, step), [history, step]);
  const marks = useMemo(() => marksFrom(shown, game.a), [shown, game.a]);
  const done = step >= history.length;
  const wrecks = useMemo(() => confirmedSunk(marks.enemy), [marks.enemy]);
  const feed = useBattleFeed({ myShips: replay.captainShips, myMarks: marks.mine, enemyMarks: marks.enemy, sunkTheirs: wrecks, heat: null, boards: 0, rival: null, foe: tierOf(null, game.tier ?? TOP_TIER).name, spectator: "The captain" });
  const lastSpoken = [...shown].reverse().find((s) => replay.lines.has(s.n));
  const line = lastSpoken ? (replay.lines.get(lastSpoken.n) ?? null) : null;

  useEffect(() => {
    const t = setTimeout(() => setPlaying(true), REPLAY_LEAD_MS);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!playing || done) return;
    const t = setTimeout(() => setStep((s) => s + 1), replay.delays[step] ?? 0);
    return () => clearTimeout(t);
  }, [playing, done, step, replay.delays]);

  const start = useCallback(() => {
    sound.unlock();
    if (done) setStep(0);
    setPlaying((p) => !p || done);
  }, [done]);

  const restart = useCallback(() => {
    sound.unlock();
    setStep(0);
    setPlaying(true);
  }, []);

  return (
    <main className="fixed inset-0">
      <h1 className="sr-only">Replay of battle #{replay.game.id}</h1>
      <Suspense fallback={<div className="grid h-full place-items-center bg-gradient-to-b from-[#6d7b80] to-[#2e4952] font-semibold text-deep">Raising the fleets…</div>}>
        <SeaScene
          myShips={replay.captainShips}
          myMarks={marks.mine}
          enemyMarks={marks.enemy}
          enemyShips={done ? replay.nauarchShips : null}
          aiming={null}
          canFire={false}
          reducedMotion={reduced}
          onFire={() => undefined}
          enemyLabel={tierOf(null, game.tier ?? TOP_TIER).name}
          myLabel="The captain's fleet"
          enemyWrecks={wrecks}
          seaDay={game.id}
          onLaunch={feed.onLaunch}
          onLand={feed.onLand}
          storm={!done && history[step]?.by === game.b}
          beamAt={!done && history[step]?.by === game.b ? (history[step]?.index ?? null) : null}
        />
      </Suspense>
      <CalloutBanner callout={feed.callout} />

      <SiteHeader
        overlay
        tools={
          <a href={`/verify/${game.id}`} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-glass px-3 py-1.5 text-xs font-semibold backdrop-blur-md hover:border-brass">
            <ShieldCheck className="size-3.5 text-ok" aria-hidden />
            Verify every proof
          </a>
        }
      />
      <p className="pointer-events-none fixed top-[calc(142px+env(safe-area-inset-top))] left-1/2 z-10 m-0 -translate-x-1/2 rounded-full border border-line bg-glass px-3 py-1.5 text-xs whitespace-nowrap backdrop-blur-md md:top-[calc(60px+env(safe-area-inset-top))]">
        Replay of battle #{game.id} from the chain · shot {Math.min(step, history.length)} of {history.length}
      </p>

      <div className="fixed bottom-[calc(16px+env(safe-area-inset-bottom))] left-4 z-10 max-sm:bottom-[calc(96px+env(safe-area-inset-bottom))]">
        <NauarchBubble name={tierOf(null, replay.game.tier ?? TOP_TIER).name} mood={moodOf(feed.last)} line={line} thinking={false} fallback="Every line here was posted on chain from the Nauarch's account." txHref={(hash) => txLink(cfg, hash)} />
      </div>

      {done && (
        <div className="fixed top-[calc(184px+env(safe-area-inset-top))] left-1/2 z-10 grid w-[min(440px,calc(100vw-32px))] -translate-x-1/2 animate-rise gap-1.5 rounded-2xl border border-line bg-glass p-4 text-center backdrop-blur-md md:top-[calc(104px+env(safe-area-inset-top))]">
          <p className="m-0 font-display text-2xl font-bold">{tierOf(null, game.tier ?? TOP_TIER).name} wins battle #{game.id}</p>
          <p className="m-0 text-[13px] text-muted">
            {history.length} shots, each answered with a Merkle proof against a sealed board. {replay.lines.size} lines were posted on chain from the Nauarch's account. His fleet above was rebuilt from the root he sealed before the first shot.
          </p>
          <a href={`/verify/${game.id}`} className="justify-self-center text-[13px] font-semibold text-brass underline-offset-2 hover:underline">
            Check every proof yourself
          </a>
        </div>
      )}

      <div className="fixed right-4 bottom-[calc(16px+env(safe-area-inset-bottom))] z-10 flex items-center gap-2 max-sm:left-4">
        <div className="h-1.5 w-40 overflow-hidden rounded-full bg-white/15 max-sm:flex-1" aria-hidden>
          <div className="h-full bg-brass transition-[width] duration-300" style={{ width: `${(Math.min(step, history.length) / Math.max(1, history.length)) * 100}%` }} />
        </div>
        <Button size="sm" onClick={restart} aria-label="Restart the replay">
          <RotateCcw aria-hidden />
        </Button>
        <Button variant="brass" onClick={start}>
          {playing && !done ? <Pause aria-hidden /> : <Play aria-hidden />}
          {playing && !done ? "Pause" : done ? "Watch again" : step === 0 ? `Watch battle #${game.id}` : "Resume"}
        </Button>
      </div>
    </main>
  );
}
