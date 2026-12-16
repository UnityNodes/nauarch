import { Anchor, Check, Flame, Lock, Palette, Ship, Shuffle, Swords } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import type { TierView, TreasuryView } from "@/lib/views";
import { blurbOf } from "@/lib/ladder";
import { exposure, fleetHeat, type Risk } from "@/lib/heat";
import { skinLook, skinSource } from "@/lib/skins";
import { cn } from "@/lib/utils";
import type { ShipLook } from "@/scene/types";
import { PlacementGrid } from "./PlacementGrid";
import { NICK_HINT, NICK_MAX, validNickname } from "@/lib/nickname";


const RISK_TEXT: Readonly<Record<Risk, string>> = {
  low: "Cool water: captains rarely hid here.",
  medium: "Ordinary water: some captains hid here.",
  high: "Hot water: captains hid here most often.",
};

interface SetupProps {
  readonly cells: readonly number[];
  readonly onCells: (cells: number[]) => void;
  readonly onShuffle: () => void;
  readonly heat: readonly number[] | null;
  readonly treasury: TreasuryView | null;
  readonly gold: bigint | null;
  readonly name: string | null;
  readonly onRename: (name: string) => Promise<boolean>;
  readonly skins: readonly string[];
  readonly allSkins: readonly string[];
  readonly skin: string | null;
  readonly skinsFailed: boolean;
  readonly onSkin: (name: string) => void;
  readonly busy: boolean;
  readonly onSail: () => void;
  readonly onDuel: () => void;
  readonly look: ShipLook | null;
  readonly flagship: string | null;
  readonly mode: "nauarch" | "friend";
  readonly onMode?: (mode: "nauarch" | "friend") => void;
  readonly tiers?: readonly TierView[];
  readonly ladder?: number;
  readonly tier?: number;
  readonly onTier?: (tier: number) => void;
  readonly cost?: string | null;
}

type Tab = "fleet" | "colours";

export function Setup(p: SetupProps) {
  const [tab, setTab] = useState<Tab>("fleet");
  const [showHeat, setShowHeat] = useState(true);
  const risk = p.heat ? fleetHeat(p.cells, p.heat) : null;
  const seen = p.heat ? exposure(p.cells, p.heat) : null;
  const rung = p.tiers?.[p.tier ?? 0] ?? null;
  const entryText = rung?.entry || p.treasury?.entry || "";
  const bountyText = rung?.bounty || p.treasury?.bounty || "";
  const entry = /^\d+$/.test(entryText) ? BigInt(entryText) : null;
  const short = entry !== null && p.gold !== null && p.gold < entry;
  return (
    <section aria-label="Prepare for battle" className="grid [scrollbar-gutter:stable] max-h-[calc(100dvh-140px)] w-full animate-rise gap-3 overflow-y-auto rounded-2xl border border-line bg-glass p-3 backdrop-blur-md max-sm:max-h-[calc(100dvh-112px)] max-sm:gap-2 max-sm:p-2.5 sm:w-[360px] short:max-h-[calc(100dvh-60px)] short:w-auto short:max-w-[calc(100vw-24px)] short:grid-cols-[auto_210px] short:content-start short:items-start short:gap-2 short:p-2.5">
      <div className="flex items-center gap-2 short:col-start-2">
        <div role="tablist" aria-label="Preparation" className="grid flex-1 grid-cols-2 gap-1 rounded-xl bg-black/25 p-1">
          <TabButton active={tab === "fleet"} onClick={() => setTab("fleet")} icon={<Ship aria-hidden />} label="Fleet" />
          <TabButton active={tab === "colours"} onClick={() => setTab("colours")} icon={<Palette aria-hidden />} label="Captain" />
        </div>
      </div>

      {tab === "fleet" ? (
        <div role="tabpanel" aria-label="Fleet" className="grid gap-2 short:contents">
          {seen && showHeat && (
            <p className="m-0 text-[12px] leading-snug text-muted short:col-start-2">
              <span className="font-semibold text-hit">Red</span> is where captains hid most often<span className="max-sm:hidden">, from the boards they revealed</span>.{" "}
              <span className={cn("font-semibold", seen.exposed === 0 ? "text-ok" : seen.exposed > seen.ships / 3 ? "text-hit" : "text-brass")}>
                {seen.exposed === 0 ? "None of your ships are there." : `${seen.exposed} of your ${seen.ships} ship cells are among the 30 hottest cells.`}
              </span>
            </p>
          )}
          <div className="grid grid-cols-2 gap-2 max-sm:order-last short:order-none short:col-start-2">
            <Button size="sm" onClick={p.onShuffle} disabled={p.busy} aria-label="Shuffle your fleet">
              <Shuffle aria-hidden />
              Shuffle
            </Button>
            <Button size="sm" onClick={() => setShowHeat((v) => !v)} disabled={!p.heat} aria-pressed={showHeat} aria-label="Heat map: where captains hid" className={cn(showHeat && "border-hit")}>
              <Flame aria-hidden className={cn(showHeat && "text-hit")} />
              Heat map
            </Button>
          </div>
          <div className="short:col-start-1 short:row-span-6 short:row-start-1 short:w-[max(200px,calc(100dvh-170px))]">
            <PlacementGrid cells={p.cells} heat={showHeat ? p.heat : null} look={p.look} flagship={p.flagship} disabled={p.busy} onChange={p.onCells} />
          </div>
          {risk && (
            <p className="m-0 text-[12px] max-sm:hidden short:col-start-2">
              <span className={cn("font-semibold", risk.risk === "high" ? "text-hit" : risk.risk === "low" ? "text-ok" : "text-brass")}>{risk.risk === "high" ? "High risk" : risk.risk === "low" ? "Low risk" : "Medium risk"}</span>
              <span className="text-muted"> · {RISK_TEXT[risk.risk]}</span>
            </p>
          )}
        </div>
      ) : (
        <div role="tabpanel" aria-label="Captain" className="grid gap-3 short:col-span-full">
          <NameForm current={p.name} busy={p.busy} onRename={p.onRename} />
          <div className="grid gap-1.5">
            <span className="text-xs text-muted">Sails and flag</span>
            <div className="flex flex-wrap gap-1.5">
              {p.skins.length === 0 && <span className="text-xs text-muted">{p.skinsFailed ? "Could not read your skins from the chain." : "Reading your skins from the chain…"}</span>}
              {[...p.skins, ...p.allSkins.filter((s) => !p.skins.includes(s) && skinSource(s) !== null)].map((s) => {
                const look = skinLook(s);
                const on = s === p.skin;
                const owned = p.skins.includes(s);
                const source = skinSource(s);
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => p.onSkin(s)}
                    disabled={!owned}
                    aria-pressed={on}
                    title={owned ? look.title : source === "starter" ? "Free: claim it on Your fleet" : source === "shop" ? "Buy it on Your fleet" : source === "season" ? "Won by the top three of a weekly season" : `Unlocks at the rank of ${source ?? "a higher rank"}, then claim it on Your fleet`}
                    className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-45", on ? "border-brass bg-brass/15" : "border-line hover:border-brass")}
                  >
                    <span className="size-3 rounded-full border border-white/30" style={{ background: `linear-gradient(135deg, ${look.sail} 55%, ${look.flag} 55%)` }} aria-hidden />
                    {look.title}
                    {!owned && source && <span className="text-[10px] text-muted">· {source}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <div className="sticky bottom-0 -mx-3 -mb-3 grid gap-2 border-t border-line bg-[#10191f]/95 p-3 backdrop-blur-md max-sm:-mx-2.5 max-sm:-mb-2.5 max-sm:gap-1.5 max-sm:p-2 short:static short:col-start-2 short:m-0 short:gap-1.5 short:rounded-xl short:border short:p-2">
        {p.mode === "friend" ? (
          <>
            <Opponent title="Duel a friend" stakes={p.cost ? "No gold at stake" : "Free · no stakes"} />
            <Button variant="brass" size="sm" onClick={p.onDuel} disabled={p.busy} className="w-full max-sm:h-11 max-sm:text-sm">
              <Swords aria-hidden />
              Create the duel link
            </Button>
          </>
        ) : (
          <>
            <Opponent title={rung?.name ?? "The Nauarch"} stakes={entryText ? `Entry ${entryText} · win ${bountyText}` : "Entry and bounty from his treasury"} hint={`${blurbOf(p.tier ?? 0)} Every answer is proven to the realm.`} />
            {p.tiers && p.onTier && <Rungs tiers={p.tiers} ladder={p.ladder ?? 0} tier={p.tier ?? 0} busy={p.busy} onTier={p.onTier} />}
            <Button variant="brass" size="sm" onClick={p.onSail} disabled={p.busy} aria-label={`Set sail against ${rung?.name ?? "the Nauarch"}`} className="w-full max-sm:h-11 max-sm:text-sm">
              <Anchor aria-hidden />
              Set sail
            </Button>
            {p.cost && <span className="text-center text-[11px] leading-snug text-muted">{p.cost}</span>}
            <span className={cn("text-center text-[11px] text-muted", !short && "short:hidden")}>{short && p.gold !== null ? `You hold ${p.gold.toString()} gold, so that is all you put in.` : p.gold !== null ? `You hold ${p.gold.toString()} gold` : "\u00a0"}</span>
          </>
        )}
        {p.onMode && (
          <button type="button" onClick={() => p.onMode?.(p.mode === "friend" ? "nauarch" : "friend")} disabled={p.busy} className="inline-flex min-h-7 items-center justify-center gap-1.5 text-xs font-semibold text-muted hover:text-ink disabled:opacity-50">
            {p.mode === "friend" ? <Anchor className="size-3.5" aria-hidden /> : <Swords className="size-3.5" aria-hidden />}
            {p.mode === "friend" ? "Fight the Nauarch instead" : p.cost ? "Duel a friend instead, no gold at stake" : "Duel a friend instead, free"}
          </button>
        )}
      </div>
    </section>
  );
}

function Rungs({ tiers, ladder, tier, busy, onTier }: { readonly tiers: readonly TierView[]; readonly ladder: number; readonly tier: number; readonly busy: boolean; readonly onTier: (tier: number) => void }) {
  return (
    <div role="radiogroup" aria-label="The Nauarch's ladder" className="grid grid-cols-4 gap-1">
      {tiers.map((t) => {
        const open = t.tier <= ladder;
        const on = t.tier === tier;
        return (
          <button
            key={t.tier}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={busy || !open}
            onClick={() => onTier(t.tier)}
            title={open ? t.name : `Beat ${tiers[t.tier - 1]?.name ?? "the captain below"} first`}
            className={cn(
              "grid min-h-11 place-items-center gap-0.5 rounded-lg border px-1 py-1 text-[10px] leading-tight font-semibold transition-colors short:min-h-9 short:px-0.5",
              on ? "border-brass bg-brass/15 text-ink" : open ? "border-line text-muted hover:border-brass hover:text-ink" : "border-line/50 text-muted/50",
            )}
          >
            <span className="font-display text-[13px] short:text-[15px]">{open ? t.tier + 1 : <Lock className="size-3.5" aria-hidden />}</span>
            <span className="short:sr-only">{t.title}</span>
          </button>
        );
      })}
    </div>
  );
}

function TabButton({ active, onClick, icon, label }: { readonly active: boolean; readonly onClick: () => void; readonly icon: React.ReactNode; readonly label: string }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn("inline-flex h-8 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors [&_svg]:size-3.5", active ? "bg-white/12 text-ink" : "text-muted hover:text-ink")}
    >
      {icon}
      {label}
    </button>
  );
}

function Opponent({ title, stakes, hint }: { readonly title: string; readonly stakes: string; readonly hint?: string }) {
  return (
    <div className="flex min-w-0 items-baseline justify-between gap-2" title={hint}>
      <span className="truncate font-display text-[16px] leading-tight font-bold short:text-[13px]">{title}</span>
      <span className="shrink-0 text-[12px] font-semibold whitespace-nowrap text-brass">{stakes}</span>
    </div>
  );
}

function NameForm({ current, busy, onRename }: { readonly current: string | null; readonly busy: boolean; readonly onRename: (name: string) => Promise<boolean> }) {
  const id = useId();
  const [value, setValue] = useState("");
  const [saved, setSaved] = useState(false);
  const valid = validNickname(value);
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (!valid || busy) return;
    void onRename(value).then((ok) => {
      setSaved(ok);
      if (ok) setValue("");
    });
  };
  return (
    <form onSubmit={submit} className="grid gap-1.5">
      <label htmlFor={id} className="text-xs text-muted">
        Captain's name {current && <span className="text-ink">· now {current}</span>}
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setSaved(false);
          }}
          maxLength={NICK_MAX}
          placeholder={NICK_HINT}
          className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-black/25 px-2.5 text-[13px] outline-none placeholder:text-muted/60 focus:border-brass"
        />
        <Button size="sm" type="submit" disabled={!valid || busy} className="h-9">
          {saved ? <Check aria-hidden /> : null}
          {saved ? "Saved" : "Save"}
        </Button>
      </div>
    </form>
  );
}
