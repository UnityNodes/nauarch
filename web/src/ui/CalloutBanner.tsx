import type { Callout, CalloutTone } from "@/game/useBattleFeed";
import { cn } from "@/lib/utils";

const TONE: Readonly<Record<CalloutTone, string>> = {
  hit: "text-[#fff1d6]",
  sunk: "text-[#1d1405]",
  miss: "text-ink text-[clamp(30px,6vw,56px)]",
  taken: "text-[#fff1d6]",
  lost: "text-[#fff1d6]",
  spared: "text-ink text-[clamp(30px,6vw,56px)]",
};

const INK: Readonly<Record<CalloutTone, string>> = {
  hit: "#b8391f",
  sunk: "#e3ad44",
  miss: "#1c2a31",
  taken: "#7a1f14",
  lost: "#5e140d",
  spared: "#1f3a33",
};

const SPLASH = "M38 52c18-30 70-44 112-30 22-18 66-20 92 2 30-10 66 2 78 28 26 6 38 34 22 54 14 24-6 52-34 50-12 26-52 34-80 18-24 18-70 18-92-2-30 10-70 0-82-24-28-2-44-30-30-52-14-22 0-46 14-44z";

function Splash({ color }: { readonly color: string }) {
  return (
    <svg viewBox="0 0 360 200" preserveAspectRatio="none" className="absolute inset-[-28%_-14%] -z-10 h-[156%] w-[128%] animate-[splat_0.5s_cubic-bezier(0.16,1,0.3,1)_both]" aria-hidden>
      <path d={SPLASH} fill={color} opacity="0.92" />
      <circle cx="342" cy="40" r="7" fill={color} opacity="0.85" />
      <circle cx="18" cy="160" r="9" fill={color} opacity="0.85" />
      <circle cx="300" cy="186" r="5" fill={color} opacity="0.8" />
      <circle cx="60" cy="14" r="4" fill={color} opacity="0.8" />
    </svg>
  );
}

export function CalloutBanner({ callout }: { readonly callout: Callout | null }) {
  return (
    <div aria-live="assertive" className="pointer-events-none fixed inset-x-0 top-[24%] z-[15] grid justify-items-center px-4 text-center">
      {callout && (
        <div key={callout.id} className="grid animate-callout justify-items-center gap-1 [filter:drop-shadow(0_2px_1px_rgb(14_23_29/0.7))_drop-shadow(0_6px_18px_rgb(14_23_29/0.45))]">
          <div className="relative isolate px-6 py-3">
            <Splash color={INK[callout.tone]} />
            <p className={cn("m-0 font-display text-[clamp(40px,9vw,92px)] leading-none short:text-[clamp(28px,6vw,44px)] font-bold tracking-tight uppercase", TONE[callout.tone])}>{callout.title}</p>
          </div>
          {callout.sub && <p className="m-0 rounded-full border border-line bg-glass px-3 py-1 text-[13px] font-semibold text-ink backdrop-blur-md">{callout.sub}</p>}
        </div>
      )}
    </div>
  );
}
