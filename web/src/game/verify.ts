import type { AnswerRow, GameView, ShotView } from "@/lib/views";
import { fromHex, rootFromProof, toHex } from "@/lib/merkle";
import { spokenLines } from "@/lib/nauarch";
import { aimFor, explainAim } from "./explain";
import type { NauarchEvidence } from "@/lib/proofs";
import { verifiedFleet } from "./session";
import { fleetFromText } from "@/lib/fleet";

export type Check = "ok" | "bad" | "chain" | "pending";

export interface ShotRow {
  readonly n: number;
  readonly byNauarch: boolean;
  readonly index: number;
  readonly result: ShotView["result"];
  readonly source: ShotView["source"];
  readonly proof: Check;
  readonly tx: string | null;
  readonly why: string | null;
}

export interface MoveRow {
  readonly kind: string;
  readonly source: string;
  readonly line: string;
  readonly tx: string | null;
}

export interface Report {
  readonly shots: readonly ShotRow[];
  readonly moves: readonly MoveRow[];
  readonly nauarchFleet: readonly (readonly number[])[] | null;
  readonly revealCheck: Check | null;
  readonly sunkCheck: Check | null;
  readonly sunkCount: number;
  readonly proofsOk: number;
  readonly proofsBad: number;
  readonly spokenOnChain: number;
}

function answerCheck(a: AnswerRow | undefined, root: string | null, result: ShotView["result"]): Check {
  if (!a || !root || result === "Pending") return "chain";
  try {
    const computed = toHex(rootFromProof(a.idx, a.cell, fromHex(a.salt), a.proof.map(fromHex)));
    const consistent = (a.cell === 1) === (result === "Hit");
    return computed === root.replace(/^0x/, "").toLowerCase() && consistent ? "ok" : "bad";
  } catch {
    return "bad";
  }
}

export function buildReport(game: GameView, history: readonly ShotView[], ev: NauarchEvidence | null): Report {
  const duel = game.mode === "PvP";
  const answers = new Map((duel ? [] : (ev?.answers ?? [])).map((a) => [a.idx, a]));
  const shots = history.map((s): ShotRow => {
    const byNauarch = s.by === game.b;
    const answer = byNauarch ? undefined : answers.get(s.index);
    return {
      n: s.n, byNauarch, index: s.index, result: s.result, source: s.source,
      proof: s.result === "Pending" ? "pending" : byNauarch ? "chain" : answerCheck(answer, game.root_b, s.result),
      tx: answer?.tx ?? null,
      why: byNauarch && !duel ? (() => {
        const aim = aimFor(ev?.aims ?? [], s.index);
        return aim ? explainAim(aim, "public") : null;
      })() : null,
    };
  });
  const moves = spokenLines(duel ? [] : (ev?.moves ?? [])).map((l): MoveRow => ({ kind: l.kind, source: l.source, line: l.text, tx: l.tx }));
  const reveal = duel || !game.revealed_b ? null : (ev?.reveal ?? null);
  const fromChain = !duel && game.revealed_b && !reveal && game.fleet_b ? fleetFromText(game.fleet_b) : null;
  const nauarchFleet = reveal && game.root_b ? verifiedFleet(reveal.cells, reveal.salts, game.root_b) : fromChain;
  return {
    shots, moves, nauarchFleet,
    revealCheck: reveal ? (nauarchFleet ? "ok" : "bad") : fromChain ? "chain" : null,
    sunkCheck: sunkAgainst(duel ? [] : (ev?.sunk ?? []), nauarchFleet),
    sunkCount: duel ? 0 : (ev?.sunk.length ?? 0),
    proofsOk: shots.filter((s) => s.proof === "ok").length,
    proofsBad: shots.filter((s) => s.proof === "bad").length,
    spokenOnChain: moves.filter((m) => m.tx !== null).length,
  };
}

export function sunkAgainst(announced: readonly (readonly number[])[], fleet: readonly (readonly number[])[] | null): Check | null {
  if (announced.length === 0) return null;
  if (!fleet) return "chain";
  const real = new Set(fleet.map((s) => [...s].sort((a, b) => a - b).join()));
  return announced.every((s) => real.has([...s].sort((a, b) => a - b).join())) ? "ok" : "bad";
}
