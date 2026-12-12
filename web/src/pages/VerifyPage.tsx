import { ArrowLeft, BadgeCheck, CircleAlert, Link2, Loader2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { buildReport, type Check, type Report } from "@/game/verify";
import { makeViewer } from "@/lib/chain";
import { txLink, type AppConfig } from "@/lib/config";
import type { GameView, PlayerView, ShotView } from "@/lib/views";
import { fetchEvidence } from "@/lib/proofs";
import { cellName, short } from "@/lib/utils";
import { MiniBoard } from "@/ui/MiniBoard";
import { LiveSea } from "@/ui/PageShell";
import { SiteHeader } from "@/ui/SiteHeader";
import { REASONS } from "@/ui/EndCard";
import { tierOf, TOP_TIER } from "@/lib/ladder";

interface VerifyPageProps {
  readonly cfg: AppConfig;
  readonly gameId: number;
}

type Load = { kind: "loading" } | { kind: "missing" } | { kind: "error" } | { kind: "ok"; game: GameView; evidenceTx: string | null; report: Report; names: Names };

interface Names {
  readonly a: string;
  readonly b: string;
}

export function VerifyPage({ cfg, gameId }: VerifyPageProps) {
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const viewer = useMemo(() => makeViewer(cfg.rpcUrl, cfg.realm), [cfg]);
  useEffect(() => {
    let alive = true;
    Promise.all([
      viewer.view<GameView | null>("get_game", { game_id: gameId }),
      viewer.view<ShotView[]>("get_history", { game_id: gameId }),
      fetchEvidence(cfg.apiUrl, gameId).catch(() => null),
    ])
      .then(async ([game, history, ev]) => {
        if (!game) return alive && setLoad({ kind: "missing" });
        const name = async (account: string, fallback: string): Promise<string> =>
          (await viewer.view<PlayerView | null>("get_player", { account_id: account }).catch(() => null))?.display_name ?? fallback;
        const names = game.mode === "PvP" ? { a: await name(game.a, "Captain A"), b: await name(game.b, "Captain B") } : { a: await name(game.a, "Captain"), b: tierOf(null, game.tier ?? TOP_TIER).name };
        if (alive) setLoad({ kind: "ok", game, names, evidenceTx: ev?.reveal?.tx ?? null, report: buildReport(game, history, ev) });
      })
      .catch(() => alive && setLoad({ kind: "error" }));
    return () => {
      alive = false;
    };
  }, [cfg, gameId, viewer]);

  return (
    <main className="relative min-h-full bg-deep pb-16">
      <LiveSea />
      <SiteHeader />
      <div className="relative mx-auto grid max-w-4xl gap-8 px-4 pt-4">
        <header className="grid gap-2">
          <a href="/" className="inline-flex items-center gap-1.5 justify-self-start text-xs text-muted hover:text-ink">
            <ArrowLeft className="size-3.5" aria-hidden />
            Back to sea
          </a>
          <h1 className="m-0 font-display text-4xl leading-none font-bold sm:text-5xl">{load.kind === "missing" ? `No battle #${gameId}` : load.kind === "ok" ? `Battle #${gameId}, proven` : `Battle #${gameId}`}</h1>
          <p className="m-0 max-w-2xl text-muted">
            {load.kind === "ok" && load.game.mode === "PvP"
              ? "Your browser reads this duel straight from the realm on gno.land. Every answer in it was checked against its sealed root by the realm when it was sent."
              : "Your browser reads the battle straight from the realm on gno.land and recomputes each Merkle proof the harbour hands over for his side's answers against the root it sealed before the first shot. The captain's answers were checked by the realm when they were sent. The harbour only hands over the Nauarch's salts and paths; if it lied, a proof below would turn red."}
          </p>
        </header>
        {load.kind === "loading" && (
          <p className="inline-flex items-center gap-2 text-muted">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            Fetching the logbook…
          </p>
        )}
        {load.kind === "missing" && <p className="text-muted">No battle with this number.</p>}
        {load.kind === "error" && <p className="text-hit">Could not read the battle from the chain. Try again in a moment.</p>}
        {load.kind === "ok" && <ReportView cfg={cfg} game={load.game} revealTx={load.evidenceTx} report={load.report} names={load.names} />}
      </div>
    </main>
  );
}

function Mark({ check }: { readonly check: Check }) {
  if (check === "ok")
    return (
      <span className="inline-flex items-center gap-1 text-ok">
        <BadgeCheck className="size-3.5" aria-hidden />
        proof ✓
      </span>
    );
  if (check === "bad")
    return (
      <span className="inline-flex items-center gap-1 text-hit">
        <CircleAlert className="size-3.5" aria-hidden />
        mismatch
      </span>
    );
  return <span className="text-muted">{check === "pending" ? "awaiting the answer" : "checked by the realm"}</span>;
}

function Tx({ cfg, hash }: { readonly cfg: AppConfig; readonly hash: string | null }) {
  const href = txLink(cfg, hash);
  if (!hash) return <span className="text-muted">·</span>;
  return href ? (
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-mono text-brass hover:underline">
      <Link2 className="size-3" aria-hidden />
      {short(hash)}
    </a>
  ) : (
    <span className="font-mono text-muted">{short(hash)}</span>
  );
}

interface ReportViewProps {
  readonly cfg: AppConfig;
  readonly game: GameView;
  readonly revealTx: string | null;
  readonly report: Report;
  readonly names: Names;
}

function ReportView({ cfg, game: g, revealTx, report, names }: ReportViewProps) {
  const duel = g.mode === "PvP";
  const nauarchAnswers = report.shots.filter((s) => !s.byNauarch && s.result !== "Pending").length;
  return (
    <>
      <section className="grid gap-3 sm:grid-cols-3">
        {duel ? (
          <Stat label="Answers checked on chain" value={String(report.shots.filter((s) => s.result !== "Pending").length)} />
        ) : (
  <Stat label="Answers proven" value={`${report.proofsOk}/${nauarchAnswers}`} sub={report.proofsBad ? `${report.proofsBad} mismatched` : undefined} />
        )}
        {duel ? <Stat label="Mode" value="Duel" sub="both captains answered with proofs the realm checked" /> : <Stat label="His lines on chain" value={`${report.spokenOnChain}/${report.moves.length}`} />}
        <Stat label="Result" value={g.status === "Finished" && g.scored === false ? "No contest" : g.winner ? `${g.winner === g.a ? names.a : names.b} ${g.status === "Revealing" ? "leads, awaiting the reveal" : "won"}` : g.status} sub={g.finish_reason ? (REASONS[g.finish_reason] ?? g.finish_reason) : undefined} />
      </section>

      <section className="grid gap-4 rounded-2xl border border-line bg-glass p-4 backdrop-blur-md">
        <h2 className="m-0 font-display text-2xl font-bold">Sealed boards</h2>
        <dl className="m-0 grid gap-2 font-mono text-xs break-all">
          <div>
            <dt className="text-muted">{names.a} · {g.a}</dt>
            <dd className="m-0">{g.root_a ?? "not committed"}</dd>
          </div>
          <div>
            <dt className="text-muted">{names.b} · {g.b}</dt>
            <dd className="m-0">{g.root_b ?? "not committed"}</dd>
          </div>
        </dl>
        <div className="grid gap-6 sm:grid-cols-2">
          <MiniBoard title={`${names.a}'s shots at ${names.b}`} shots={report.shots.filter((s) => !s.byNauarch)} fleet={report.nauarchFleet} />
          <MiniBoard title={`${names.b}'s shots at ${names.a}`} shots={report.shots.filter((s) => s.byNauarch)} fleet={null} />
        </div>
        {report.revealCheck && (
          <p className="m-0 inline-flex items-center gap-2 text-sm">
            <Mark check={report.revealCheck} />
            {report.revealCheck === "chain" ? "His side revealed its fleet on chain; the realm checked it against the sealed root." : report.revealCheck === "ok" ? "The Nauarch's revealed fleet rebuilds his sealed root and is a legal fleet." : "His revealed fleet does not rebuild his sealed root, or is not a legal fleet."}
            <Tx cfg={cfg} hash={revealTx} />
          </p>
        )}
        {report.sunkCheck && (
          <p className="m-0 inline-flex items-center gap-2 text-sm">
            <Mark check={report.sunkCheck} />
            {report.sunkCheck === "ok"
              ? `All ${report.sunkCount} of his "sunk" announcements match ships in his revealed fleet.`
              : report.sunkCheck === "bad"
                ? `His "sunk" announcements do not match his revealed fleet.`
                : `${report.sunkCount} "sunk" announcements will be checked once his fleet is revealed on chain.`}
          </p>
        )}
      </section>

      <section className="grid gap-3">
        <h2 className="m-0 font-display text-2xl font-bold">Every shot</h2>
        <div className="overflow-x-auto rounded-2xl border border-line bg-glass backdrop-blur-md">
          <table className="w-full min-w-[520px] border-collapse text-left text-xs">
            <thead className="text-muted">
              <tr>
                <th className="px-3 py-2 font-medium">#</th>
                <th className="px-3 py-2 font-medium">By</th>
                <th className="px-3 py-2 font-medium">Cell</th>
                <th className="px-3 py-2 font-medium">Result</th>
                <th className="px-3 py-2 font-medium">Answer</th>
                <th className="px-3 py-2 font-medium">Tx</th>
              </tr>
            </thead>
            <tbody>
              {report.shots.map((s) => (
                <tr key={s.n} className="border-t border-line">
                  <td className="px-3 py-2 tabular-nums">{s.n + 1}</td>
                  <td className="px-3 py-2">{s.byNauarch ? `${names.b}${duel || s.source === "Model" ? "" : ` (${s.source})`}` : names.a}</td>
                  <td className="px-3 py-2 font-mono">{cellName(s.index)}</td>
                  <td className={s.result === "Hit" ? "px-3 py-2 text-hit" : "px-3 py-2"}>
                    {s.result}
                    {s.why && <span className="block max-w-[260px] text-[11px] text-muted">{s.why}</span>}
                  </td>
                  <td className="px-3 py-2">
                    <Mark check={s.proof} />
                  </td>
                  <td className="px-3 py-2">
                    <Tx cfg={cfg} hash={s.tx} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {!duel && (
      <section className="grid gap-3">
        <h2 className="m-0 font-display text-2xl font-bold">Words from his side</h2>
        <p className="m-0 text-xs text-muted">
          Each line is a Speak transaction. The realm accepts Speak only from the Nauarch's own account, so open any transaction to see who said it and when.
        </p>
        <ul className="m-0 grid list-none gap-2 p-0">
          {report.moves.map((m, i) => (
            <li key={i} className="grid gap-1 rounded-xl border border-line bg-glass px-3 py-2 backdrop-blur-md sm:grid-cols-[1fr_auto_auto] sm:items-center sm:gap-4">
              <span>{m.line ?? <em className="text-muted">no line</em>}</span>
              <span className="text-xs text-muted">{m.source === "Model" ? "language model" : "built-in logbook"} · {m.tx ? "on chain" : "not posted"}</span>
              <Tx cfg={cfg} hash={m.tx} />
            </li>
          ))}
        </ul>
      </section>
      )}
    </>
  );
}

function Stat({ label, value, sub }: { readonly label: string; readonly value: string; readonly sub?: string | undefined }) {
  return (
    <div className="rounded-2xl border border-line bg-glass p-4 backdrop-blur-md">
      <p className="m-0 text-xs tracking-[0.12em] text-muted uppercase">{label}</p>
      <p className="m-0 font-display text-3xl font-bold tabular-nums">{value}</p>
      {sub && <p className="m-0 text-xs text-muted">{sub}</p>}
    </div>
  );
}
