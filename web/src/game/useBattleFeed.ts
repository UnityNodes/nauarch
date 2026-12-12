import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { sound } from "@/lib/sound";
import { shipAt, sunkOwn } from "@/lib/sunk";
import { cellName } from "@/lib/utils";
import { advance, emptyQueue, enqueue, holdFor, type CalloutQueue } from "./calloutQueue";
import type { Mark, Side } from "@/scene/types";
import type { AimRow } from "@/lib/views";
import { aimFor } from "./explain";

const HOLD_MS = 1600;
const BRIEF_MS = 1100;

export type CalloutTone = "hit" | "sunk" | "miss" | "taken" | "lost" | "spared";

export interface Callout {
  readonly id: number;
  readonly title: string;
  readonly sub: string | null;
  readonly tone: CalloutTone;
}

interface FeedContext {
  readonly myShips: readonly (readonly number[])[];
  readonly myMarks: ReadonlyMap<number, Mark>;
  readonly enemyMarks: ReadonlyMap<number, Mark>;
  readonly sunkTheirs: readonly (readonly number[])[];
  readonly heat: readonly number[] | null;
  readonly boards: number;
  readonly rival: string | null;
  readonly foe?: string;
  readonly gameId?: number | null;
  readonly aims?: readonly AimRow[];
  readonly spectator?: string;
}

const SETTLE_MARGIN_MS = 150;
const FLIGHT_GUARD_MS = 11_000;

const SHIP_NAMES: Readonly<Record<number, string>> = { 4: "Man-of-war", 3: "Frigate", 2: "Brig", 1: "Sloop" };

export function shipName(length: number): string {
  return SHIP_NAMES[length] ?? "Ship";
}

export function huntNote(heat: readonly number[] | null, boards: number, cell: number, plan: string | null): string | null {
  const mine = heat && boards > 0 ? (heat[cell] ?? 0) : null;
  const pct = mine === null ? null : Math.round(Math.min(1, mine / boards) * 100);
  if (plan === "chart") return pct === null ? `Hunting from the Admiralty map · ${cellName(cell)}` : `Hunting from the Admiralty map · ${cellName(cell)} · ${pct}% of fleets sat here`;
  if (mine === null) return null;
  return mine > 0 ? `${cellName(cell)} · ${pct}% of fleets sat here` : `${cellName(cell)} · no fleet on the Admiralty map sat here`;
}

function sankTitle(rival: string | null, spectator?: string): string {
  if (spectator) return `${spectator} sank a ship`;
  return rival ? "You sank a ship" : "You sank his ship";
}

export function useBattleFeed(ctx: FeedContext): {
  readonly callout: Callout | null;
  readonly last: CalloutTone | null;
  readonly onLaunch: (side: Side, cell: number, hit: boolean) => void;
  readonly announce: (ship: readonly number[]) => void;
  readonly onLand: (side: Side, cell: number, hit: boolean) => void;
  readonly onQueued: (at: number) => void;
  readonly flight: { readonly side: Side; readonly cell: number } | null;
  readonly settling: boolean;
  readonly quiet: () => boolean;
} {
  const ref = useRef(ctx);
  const streak = useRef(0);
  const seq = useRef(0);
  const [queue, setQueue] = useState<CalloutQueue<Callout>>(emptyQueue);
  const since = useRef({ id: -1, at: 0 });
  const callout = queue.shown;
  const hold = holdFor(queue, HOLD_MS, BRIEF_MS);
  const [last, setLast] = useState<CalloutTone | null>(null);

  useLayoutEffect(() => {
    ref.current = ctx;
  });

  useEffect(() => {
    streak.current = 0;
    landedHits.current = new Set();
    shownSunk.current = new Set();
    setQueue(emptyQueue());
  }, [ctx.gameId]);

  useEffect(() => {
    if (!callout) return;
    if (since.current.id !== callout.id) since.current = { id: callout.id, at: performance.now() };
    const wait = Math.max(0, since.current.at + hold - performance.now());
    const t = setTimeout(() => setQueue((q) => (q.shown?.id === callout.id ? advance(q) : q)), wait);
    return () => clearTimeout(t);
  }, [callout, hold]);

  const show = useCallback((title: string, sub: string | null, tone: CalloutTone) => {
    seq.current += 1;
    const next = { id: seq.current, title, sub, tone };
    setQueue((q) => enqueue(q, next));
    setLast(tone);
  }, []);

  const shownSunk = useRef(new Set<string>());
  const landedHits = useRef(new Set<number>());
  const announce = useCallback(
    (ship: readonly number[]) => {
      const key = [...ship].sort((a, b) => a - b).join();
      if (shownSunk.current.has(key) || !ship.every((c) => landedHits.current.has(c))) return;
      shownSunk.current.add(key);
      sound.sunk();
      show(sankTitle(ref.current.rival, ref.current.spectator), `${shipName(ship.length)} · ${cellName(ship[ship.length - 1] ?? 0)}`, "sunk");
    },
    [show],
  );
  const [flight, setFlight] = useState<{ readonly side: Side; readonly cell: number } | null>(null);
  const [settlesAt, setSettlesAt] = useState(0);
  const [settling, setSettling] = useState(false);
  useEffect(() => {
    const wait = settlesAt - performance.now();
    if (wait <= 0) {
      setSettling(false);
      return;
    }
    setSettling(true);
    const t = setTimeout(() => setSettling(false), wait + SETTLE_MARGIN_MS);
    return () => clearTimeout(t);
  }, [settlesAt]);
  const settleRef = useRef(0);
  const flightRef = useRef(false);
  const onQueued = useCallback((at: number) => {
    settleRef.current = Math.max(settleRef.current, at);
    setSettlesAt((prev) => Math.max(prev, at));
  }, []);
  const quiet = useCallback(() => !flightRef.current && performance.now() >= settleRef.current + SETTLE_MARGIN_MS, []);
  useLayoutEffect(() => {
    flightRef.current = flight !== null;
  }, [flight]);
  useEffect(() => {
    if (!flight) return;
    const t = setTimeout(() => setFlight((f) => (f === flight ? null : f)), FLIGHT_GUARD_MS);
    return () => clearTimeout(t);
  }, [flight]);
  const onLaunch = useCallback((side: Side, cell: number) => {
    flightRef.current = true;
    setFlight({ side, cell });
    if (side === "enemy") sound.cannon();
    else sound.incoming();
  }, []);

  const onLand = useCallback(
    (side: Side, cell: number, hit: boolean) => {
      const c = ref.current;
      setFlight((f) => (f && f.side === side && f.cell === cell ? null : f));
      if (side === "enemy") {
        if (!hit) {
          streak.current = 0;
          sound.splash();
          show(c.spectator ? `${c.spectator} missed` : "You missed", cellName(cell), "miss");
          return;
        }
        streak.current += 1;
        landedHits.current.add(cell);
        const sunk = c.sunkTheirs.find((s) => s.includes(cell));
        const sunkKey = sunk ? [...sunk].sort((a, b) => a - b).join() : null;
        if (sunk && sunkKey && !shownSunk.current.has(sunkKey)) {
          shownSunk.current.add(sunkKey);
          sound.sunk();
          show(sankTitle(c.rival, c.spectator), `${shipName(sunk.length)} · ${cellName(cell)}`, "sunk");
          return;
        }
        sound.hit();
        const shooter = c.spectator ?? "You";
        show(streak.current > 1 ? `${shooter} hit ×${streak.current}` : `${shooter} hit`, `${cellName(cell)} · ${c.spectator ? "fires again" : "fire again"}`, "hit");
        return;
      }
      const note = c.rival ? cellName(cell) : (huntNote(c.heat, c.boards, cell, aimFor(c.aims ?? [], cell)?.plan ?? null) ?? cellName(cell));
      const who = c.rival ?? c.foe ?? "The Nauarch";
      if (!hit) {
        sound.splash();
        show(`${who} missed`, note, "spared");
        return;
      }
      const lost = sunkOwn(c.myShips, c.myMarks).some((s) => s.includes(cell));
      if (lost) {
        sound.sunk();
        show(c.spectator ? `${c.spectator} lost a ship` : "You lost a ship", `${shipName(shipAt(c.myShips, cell)?.length ?? 0)} · ${note}`, "lost");
        return;
      }
      sound.hit();
      show(`${who} hits ${c.spectator ? c.spectator.replace(/^The /, "the ") : "you"}`, note, "taken");
    },
    [show],
  );

  return { callout, last, onLaunch, announce, onLand, onQueued, flight, settling, quiet };
}
