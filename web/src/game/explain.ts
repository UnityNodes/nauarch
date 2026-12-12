import type { AimRow } from "@/lib/views";
import { cellName } from "@/lib/utils";

export type Reader = "captain" | "public";

export function explainAim(aim: AimRow, reader: Reader = "captain"): string {
  const at = cellName(aim.cell);
  const pct = Math.round(aim.share * 100);
  const mine = reader === "captain";
  switch (aim.plan) {
    case "finish":
      return mine ? `${at}: finishing your wounded ship along its line.` : `${at}: finishing the captain's wounded ship along its line.`;
    case "chart":
      return `${at}: hunting from the Admiralty map, where ${pct}% of captains' fleets sat.`;
    case "profile":
      return mine
        ? `${at}: he remembers you. You hid a ship here in ${pct}% of your boards he has studied.`
        : `${at}: he remembers this captain, who hid a ship here in ${pct}% of the boards he has studied.`;
    default:
      return mine ? `${at}: open-water odds: your remaining ships still fit here in many ways.` : `${at}: open-water odds: the captain's remaining ships still fit here in many ways.`;
  }
}

export function aimFor(aims: readonly AimRow[], cell: number | undefined): AimRow | null {
  if (cell === undefined) return null;
  return [...aims].reverse().find((a) => a.cell === cell) ?? null;
}
