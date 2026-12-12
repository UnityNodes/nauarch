import { Award, Crosshair, Droplets, Flame, LightbulbOff, Skull, VenetianMask, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface MedalStyle {
  readonly icon: LucideIcon;
  readonly ribbon: readonly [string, string];
}

const STYLES: Readonly<Record<string, MedalStyle>> = {
  "bounty-hunter": { icon: Skull, ribbon: ["#8f1d24", "#d8b25a"] },
  "clean-water": { icon: Droplets, ribbon: ["#1f6f8f", "#e9f4f7"] },
  sniper: { icon: Crosshair, ribbon: ["#2f3a2c", "#c9a24b"] },
  "lighthouse-douser": { icon: LightbulbOff, ribbon: ["#b8352d", "#f2ead8"] },
  streak: { icon: Flame, ribbon: ["#c2571b", "#2a1a12"] },
  smuggler: { icon: VenetianMask, ribbon: ["#1c1f2b", "#7a5bc2"] },
};
const FALLBACK: MedalStyle = { icon: Award, ribbon: ["#3c4a55", "#c9a24b"] };

export function MedalBadge({ kind, earned, className }: { readonly kind: string; readonly earned: boolean; readonly className?: string }) {
  const { icon: Icon, ribbon } = STYLES[kind] ?? FALLBACK;
  const id = `medal-${kind}`;
  return (
    <div className={cn("relative aspect-square", !earned && "opacity-55 grayscale", className)}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full" aria-hidden>
        <defs>
          <linearGradient id={`${id}-metal`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f6dc8c" />
            <stop offset="0.5" stopColor="#c9962f" />
            <stop offset="1" stopColor="#7a5414" />
          </linearGradient>
          <radialGradient id={`${id}-face`} cx="0.4" cy="0.35" r="0.75">
            <stop offset="0" stopColor="#2b3a44" />
            <stop offset="1" stopColor="#101a21" />
          </radialGradient>
        </defs>
        <path d="M30 4 L46 4 L54 40 L38 44 Z" fill={ribbon[0]} />
        <path d="M37 4 L41 4 L49 41 L45 42 Z" fill={ribbon[1]} />
        <path d="M70 4 L54 4 L46 40 L62 44 Z" fill={ribbon[0]} />
        <path d="M63 4 L59 4 L51 41 L55 42 Z" fill={ribbon[1]} />
        <circle cx="50" cy="63" r="31" fill={`url(#${id}-metal)`} />
        <circle cx="50" cy="63" r="31" fill="none" stroke="#5a3d0e" strokeWidth="1.5" />
        <circle cx="50" cy="63" r="24" fill={`url(#${id}-face)`} stroke="#f6dc8c" strokeOpacity="0.6" strokeWidth="1.2" />
        {Array.from({ length: 24 }, (_, i) => {
          const a = (i / 24) * Math.PI * 2;
          return <circle key={i} cx={50 + Math.cos(a) * 27.5} cy={63 + Math.sin(a) * 27.5} r="0.9" fill="#fff3c4" fillOpacity="0.55" />;
        })}
      </svg>
      <Icon className="absolute top-[63%] left-1/2 size-[30%] -translate-x-1/2 -translate-y-1/2 text-[#f6dc8c]" strokeWidth={1.8} aria-hidden />
    </div>
  );
}
