import { Sailboat } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { skinLook, skinSource } from "@/lib/skins";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface ShipPickerProps {
  readonly owned: readonly string[];
  readonly all: readonly string[];
  readonly equipped: string | null;
  readonly failed: boolean;
  readonly onPick: (name: string) => void;
}

function Swatch({ name }: { readonly name: string }) {
  const look = skinLook(name);
  return <span className="size-3.5 shrink-0 rounded-full border border-white/30" style={{ background: `linear-gradient(135deg, ${look.sail} 55%, ${look.flag} 55%)` }} aria-hidden />;
}

function lockedHint(name: string): string {
  const source = skinSource(name);
  if (source === "starter") return "free on Your fleet";
  if (source === "shop") return "sold on Your fleet";
  if (source === "season") return "weekly season prize";
  return `rank ${source ?? "higher"}`;
}

export function ShipPicker({ owned, all, equipped, failed, onPick }: ShipPickerProps) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent): void => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent): void => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", key);
    };
  }, [open]);
  const locked = all.filter((s) => !owned.includes(s) && skinSource(s) !== null);
  return (
    <div ref={box} className="relative">
      <Button variant="glass" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="dialog">
        {equipped ? <Swatch name={equipped} /> : <Sailboat aria-hidden />}
        Your ship
      </Button>
      {open && (
        <div role="dialog" aria-label="Choose your sails" className="absolute right-0 bottom-[calc(100%+8px)] grid w-[min(320px,calc(100vw-32px))] gap-2 rounded-2xl border border-line bg-[#10191f]/95 p-3 shadow-xl backdrop-blur-md">
          <span className="text-xs font-semibold tracking-[0.12em] text-muted uppercase">Sails and flag</span>
          {owned.length === 0 && <span className="text-xs text-muted">{failed ? "Could not read your skins from the chain." : "Reading your skins from the chain…"}</span>}
          <div className="flex flex-wrap gap-1.5">
            {owned.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={s === equipped}
                onClick={() => {
                  onPick(s);
                  setOpen(false);
                }}
                className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors", s === equipped ? "border-brass bg-brass/15" : "border-line hover:border-brass")}
              >
                <Swatch name={s} />
                {skinLook(s).title}
              </button>
            ))}
          </div>
          {locked.length > 0 && (
            <div className="grid gap-1.5">
              <span className="text-[11px] text-muted">Not in your cabin yet</span>
              <div className="flex flex-wrap gap-1">
                {locked.map((s) => (
                  <span key={s} className="inline-flex items-center gap-1 rounded-full border border-line px-2 py-0.5 text-[11px] text-muted" title={`${skinLook(s).title}: ${lockedHint(s)}`}>
                    <Swatch name={s} />
                    {skinLook(s).title}
                  </span>
                ))}
              </div>
            </div>
          )}
          <a href="/fleet" className="text-xs text-brass underline-offset-2 hover:underline">
            Claim and buy sails on Your fleet
          </a>
        </div>
      )}
    </div>
  );
}
