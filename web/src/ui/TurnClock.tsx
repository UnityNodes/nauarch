import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const URGENT_MS = 60_000;

export function clockText(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function TurnClock({ deadlineAt, className }: { readonly deadlineAt: number; readonly className?: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = deadlineAt - now;
  return (
    <span className={cn("font-semibold tabular-nums", className ?? (left < URGENT_MS ? "text-hit" : "text-brass"))} aria-label={`${clockText(left)} left for your move`}>
      {clockText(left)}
    </span>
  );
}

const RING = 2 * Math.PI * 15;

export function TurnRing({ deadlineAt }: { readonly deadlineAt: number }) {
  const [now, setNow] = useState(() => Date.now());
  const [span] = useState(() => Math.max(1, deadlineAt - Date.now()));
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, deadlineAt - now);
  const share = Math.min(1, left / span);
  const urgent = left < URGENT_MS;
  return (
    <span className="relative grid size-10 shrink-0 short:size-8 place-items-center" aria-label={`${clockText(left)} left for this move`}>
      <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="18" cy="18" r="15" fill="rgb(0 0 0 / 0.28)" stroke="rgb(255 255 255 / 0.15)" strokeWidth="3" />
        <circle cx="18" cy="18" r="15" fill="none" stroke={urgent ? "#e8603f" : "currentColor"} strokeWidth="3" strokeLinecap="round" strokeDasharray={RING} strokeDashoffset={RING * (1 - share)} className="transition-[stroke-dashoffset] duration-1000 ease-linear" />
      </svg>
      <span className="relative text-[10px] font-bold short:text-[8px] tabular-nums">{clockText(left)}</span>
    </span>
  );
}
