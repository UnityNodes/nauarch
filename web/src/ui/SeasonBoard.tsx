import { Coins, Crown, Loader2, Swords } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { makeViewer } from "@/lib/chain";
import type { AppConfig } from "@/lib/config";
import { daysLeft, readSeason, seasonSpan, timeLeftText, type SeasonView, type Standing } from "@/lib/season";
import { gnotText, prizeHeadline, prizeRules } from "@/lib/prize";
import { skinLook } from "@/lib/skins";
import { cn } from "@/lib/utils";
import { Panel } from "./PageShell";

const SEASON_DAYS = 7;
const REFRESH_MS = 15_000;

type Tab = "season" | "duels" | "prize";

export function SeasonBoard({ cfg, me }: { readonly cfg: AppConfig; readonly me: string | null }) {
  const viewer = useMemo(() => makeViewer(cfg.rpcUrl, cfg.realm), [cfg]);
  const [season, setSeason] = useState<SeasonView | null>(null);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<Tab>("season");
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const pull = (): void => {
      readSeason(viewer)
        .then((s) => alive && (setSeason(s), setFailed(false)))
        .catch(() => alive && setFailed(true))
        .finally(() => {
          if (alive) timer = setTimeout(pull, REFRESH_MS);
        });
    };
    pull();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [viewer]);
  const rows = season ? (tab === "season" ? season.by_xp : tab === "duels" ? season.by_duels : []) : [];
  const headline = season ? prizeHeadline(season) : null;
  return (
    <Panel>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="m-0 font-display text-2xl font-bold">This week's season</h2>
          <p className="m-0 text-xs text-muted">
            {season ? `${seasonSpan(season, SEASON_DAYS, Date.now())} · ${timeLeftText(daysLeft(season, SEASON_DAYS))}. ` : ""}A new season starts every week. The top three by XP take gold, silver and bronze colours as GRC721 skins. The duel league counts wins against other captains.
          </p>
        </div>
        <div role="tablist" aria-label="Season boards" className="inline-flex rounded-xl border border-line bg-black/20 p-1">
          {(
            [
              ["season", "Season XP", Crown],
              ["duels", "Duel league", Swords],
              ...(season?.prize !== undefined ? ([["prize", "GNOT prize", Coins]] as const) : []),
            ] as const
          ).map(([id, label, Icon]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={cn("inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold", tab === id ? "bg-brass/20 text-ink" : "text-muted hover:text-ink")}>
              <Icon className="size-3.5" aria-hidden />
              {label}
            </button>
          ))}
        </div>
      </div>
      {headline && (
        <p className="m-0 rounded-xl border border-line bg-black/20 px-3 py-2 text-xs text-ink/90">
          <b className="text-brass">{headline}</b>{season && (season.prize ?? 0) > 0 ? ` ${prizeRules(season)}` : ""}
        </p>
      )}
      {season && tab === "prize" ? (
        <PrizeTable season={season} me={me} />
      ) : !season ? (
        failed ? <p className="m-0 text-xs text-muted">Could not read the season from the chain.</p> : <Loader2 className="size-4 animate-spin text-muted" aria-label="Loading the season" />
      ) : rows.length === 0 ? (
        <p className="m-0 text-sm text-muted">{tab === "season" ? "No captain has scored this season yet. The first battle that counts takes the lead." : "No duel has been won this season yet. Duels are free: open one from Play and send the link."}</p>
      ) : (
        <ol className="m-0 grid list-none gap-1.5 p-0">
          {rows.map((r, i) => (
            <Row key={r.account} row={r} place={i} tab={tab} podium={tab === "season" ? season.podium[i] : undefined} mine={r.account === me} />
          ))}
        </ol>
      )}
    </Panel>
  );
}

function Row({ row, place, tab, podium, mine }: { readonly row: Standing; readonly place: number; readonly tab: Tab; readonly podium?: string; readonly mine: boolean }) {
  const colour = podium ? skinLook(podium).flag : null;
  return (
    <li className={cn("grid grid-cols-[2rem_1fr_auto] items-center gap-3 rounded-lg border border-line bg-white/5 px-3 py-2", mine && "border-brass bg-brass/10")}>
      <span className="font-display text-lg font-bold tabular-nums" style={colour ? { color: colour } : undefined}>
        {place + 1}
      </span>
      <span className="min-w-0 truncate text-sm font-semibold">
        {row.name}
        {mine && <span className="ml-2 text-xs font-normal text-brass">you</span>}
      </span>
      <span className="text-xs text-muted tabular-nums">{tab === "season" ? `${row.xp.toLocaleString("en-US")} XP · ${row.bounties} ${row.bounties === 1 ? "mission" : "missions"}` : `${row.duel_wins} duel ${row.duel_wins === 1 ? "win" : "wins"}`}</span>
    </li>
  );
}

function PrizeTable({ season, me }: { readonly season: SeasonView; readonly me: string | null }) {
  const rows = season.by_prize ?? [];
  const winners = season.prize_winners ?? [];
  if (season.prize_paid && winners.length > 0)
    return (
      <ol className="m-0 grid list-none gap-1.5 p-0">
        {winners.map((w, i) => (
          <li key={w.account} className={cn("flex items-center justify-between gap-3 rounded-xl border border-line bg-white/5 px-3 py-2 text-sm", w.account === me && "border-brass")}>
            <span className="truncate">
              {i + 1}. {w.name}
            </span>
            <span className="font-semibold text-brass tabular-nums">{gnotText(w.ugnot)}</span>
          </li>
        ))}
      </ol>
    );
  if (rows.length === 0) return <p className="m-0 text-sm text-muted">No captain has the {season.prize_min_wins ?? 3} proven wins against his side yet.</p>;
  return (
    <ol className="m-0 grid list-none gap-1.5 p-0">
      {rows.map((r, i) => (
        <li key={r.account} className={cn("flex items-center justify-between gap-3 rounded-xl border border-line bg-white/5 px-3 py-2 text-sm", r.account === me && "border-brass")}>
          <span className="truncate">
            {i + 1}. {r.name}
          </span>
          <span className="text-xs text-muted tabular-nums">
            {r.points.toLocaleString("en-US")} points · {r.wins} wins
          </span>
        </li>
      ))}
    </ol>
  );
}
