import { useMemo, useRef, type PointerEvent } from "react";
import { PATROLS, PLACES, WORLD_H, WORLD_W, type Vec } from "@/world/world";
import { paintChart } from "./chartPaint";
import { sampler, type HeightGrid } from "./heightGrid";

const PAINT_W = 720;
const PAINT_H = 480;

function chartImage(grid: HeightGrid): string | null {
  const canvas = document.createElement("canvas");
  canvas.width = PAINT_W;
  canvas.height = PAINT_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.putImageData(new ImageData(paintChart(sampler(grid), PAINT_W, PAINT_H), PAINT_W, PAINT_H), 0, 0);
  return canvas.toDataURL("image/png");
}

export interface MinimapHandles {
  me: SVGGElement | null;
  course: SVGLineElement | null;
  patrols: (SVGCircleElement | null)[];
}

export function newMinimapHandles(): MinimapHandles {
  return { me: null, course: null, patrols: [] };
}

const PLACE_TONE: Readonly<Record<string, string>> = { port: "#f2c14e", admiralty: "#9fd3e6", treasury: "#e0705a", tavern: "#e8a3ff", wreck: "#cfd8dc", gnomes: "#7ee07a", beacon: "#ffe08a", shipyard: "#d49a62", smugglers: "#b48cff" };

export function moveMinimap(h: MinimapHandles, me: Vec, heading: number, target: Vec | null, patrols: readonly Vec[]): void {
  h.me?.setAttribute("transform", `translate(${me.x} ${me.y}) rotate(${(heading * 180) / Math.PI})`);
  if (h.course) {
    h.course.setAttribute("visibility", target ? "visible" : "hidden");
    if (target) {
      h.course.setAttribute("x1", String(me.x));
      h.course.setAttribute("y1", String(me.y));
      h.course.setAttribute("x2", String(target.x));
      h.course.setAttribute("y2", String(target.y));
    }
  }
  patrols.forEach((p, i) => {
    const c = h.patrols[i];
    if (!c) return;
    c.setAttribute("cx", String(p.x));
    c.setAttribute("cy", String(p.y));
  });
}

interface MinimapProps {
  readonly handles: MinimapHandles;
  readonly grid: HeightGrid;
  readonly captains: readonly Vec[];
  readonly unveiled: boolean;
  readonly onSail: (to: Vec) => void;
}

export function Minimap({ handles, grid, captains, unveiled, onSail }: MinimapProps) {
  const svg = useRef<SVGSVGElement>(null);
  const image = useMemo(() => chartImage(grid), [grid]);
  const pick = (e: PointerEvent<SVGSVGElement>): void => {
    e.stopPropagation();
    const box = svg.current?.getBoundingClientRect();
    if (!box) return;
    onSail({ x: ((e.clientX - box.left) / box.width) * WORLD_W, y: ((e.clientY - box.top) / box.height) * WORLD_H });
  };
  return (
    <figure className="absolute top-[calc(112px+env(safe-area-inset-top))] left-4 m-0 w-[140px] sm:top-auto sm:bottom-[calc(16px+env(safe-area-inset-bottom))] overflow-hidden rounded-xl border border-white/15 bg-[#0a2f3c] shadow-[0_8px_24px_rgba(0,0,0,0.45)] ring-1 ring-black/40 sm:w-[230px]" aria-label="Sea chart">
      <svg ref={svg} viewBox={`0 0 ${WORLD_W} ${WORLD_H}`} className="block w-full cursor-crosshair" onPointerDown={pick} role="img" aria-label="Chart of the sea, click to set a course">
        <defs>
          <filter id="minimap-fog" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation={60} />
          </filter>
        </defs>
        <rect width={WORLD_W} height={WORLD_H} fill="#0a2f3c" />
        {image && <image href={image} width={WORLD_W} height={WORLD_H} preserveAspectRatio="none" />}
        {PLACES.map((p) =>
          p.veiled && !unveiled ? (
            <g key={p.kind}>
              <g filter="url(#minimap-fog)">
                <circle cx={p.x - 60} cy={p.y - 40} r={190} fill="#dfe7e8" opacity={0.75} />
                <circle cx={p.x - 200} cy={p.y - 140} r={150} fill="#dfe7e8" opacity={0.6} />
              </g>
              <title>Fog bank</title>
            </g>
          ) : (
            <g key={p.kind}>
              <circle cx={p.x} cy={p.y} r={40} fill={PLACE_TONE[p.kind] ?? "#fff"} stroke="#0b1d24" strokeWidth={12} />
              <title>{p.name}</title>
            </g>
          ),
        )}
        {captains.map((c, n) => (
          <circle key={n} cx={c.x} cy={c.y} r={26} fill="#f4efe1" stroke="#0b1d24" strokeWidth={8} opacity={0.9} />
        ))}
        {PATROLS.map((p, n) => (
          <circle
            key={p.id}
            ref={(el) => {
              handles.patrols[n] = el;
            }}
            r={30}
            fill="#e0503a"
            stroke="#0b2a36"
            strokeWidth={8}
          />
        ))}
        <line
          ref={(el) => {
            handles.course = el;
          }}
          stroke="#f2c14e"
          strokeWidth={10}
          strokeDasharray="40 30"
          visibility="hidden"
        />
        <g
          ref={(el) => {
            handles.me = el;
          }}
        >
          <path d="M 130 0 L -70 -75 L -35 0 L -70 75 Z" fill="#f2c14e" stroke="#241a05" strokeWidth={14} />
        </g>
      </svg>
    </figure>
  );
}
