export interface PerfSample {
  readonly source: string;
  readonly fps: number;
  readonly low: number;
  readonly ms: number;
  readonly calls: number | null;
  readonly triangles: number | null;
  readonly dpr: number;
  readonly quality: string | null;
  readonly gpu: string | null;
  readonly seconds: number;
}

const WINDOW_S = 30;
const LOW_SHARE = 0.01;

const STICKY = "nauarch.perf";

export function perfEnabled(search?: string): boolean {
  if (search !== undefined) return new URLSearchParams(search).has("perf");
  if (typeof window === "undefined") return false;
  try {
    if (new URLSearchParams(window.location.search).has("perf")) window.sessionStorage.setItem(STICKY, "1");
    return window.sessionStorage.getItem(STICKY) === "1";
  } catch {
    return new URLSearchParams(window.location.search).has("perf");
  }
}

export function summarize(frames: readonly number[]): { readonly fps: number; readonly low: number; readonly ms: number } {
  if (frames.length === 0) return { fps: 0, low: 0, ms: 0 };
  const total = frames.reduce((a, b) => a + b, 0);
  const sorted = [...frames].sort((a, b) => b - a);
  const worst = sorted.slice(0, Math.max(1, Math.round(frames.length * LOW_SHARE)));
  const worstAvg = worst.reduce((a, b) => a + b, 0) / worst.length;
  return { fps: frames.length / total, low: 1 / worstAvg, ms: (total / frames.length) * 1000 };
}

export class FrameMeter {
  readonly #frames: number[] = [];
  #sum = 0;
  #elapsed = 0;

  tick(dt: number): void {
    if (!(dt > 0) || dt > 1) return;
    this.#frames.push(dt);
    this.#sum += dt;
    this.#elapsed += dt;
    while (this.#sum > WINDOW_S && this.#frames.length > 1) this.#sum -= this.#frames.shift() as number;
  }

  get elapsed(): number {
    return this.#elapsed;
  }

  read(): { readonly fps: number; readonly low: number; readonly ms: number } {
    return summarize(this.#frames);
  }
}

type Listener = () => void;
const samples = new Map<string, PerfSample>();
const listeners = new Set<Listener>();
let snapshot: readonly PerfSample[] = [];

export function report(sample: PerfSample): void {
  samples.set(sample.source, sample);
  snapshot = [...samples.values()];
  listeners.forEach((l) => l());
}

export function subscribe(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function current(): readonly PerfSample[] {
  return snapshot;
}

export function describe(s: readonly PerfSample[], ua: string): string {
  const lines = s.map((p) => `${p.source}: ${p.fps.toFixed(0)} fps, 1% low ${p.low.toFixed(0)}, ${p.ms.toFixed(1)} ms, ${p.calls ?? "?"} calls, ${p.triangles ?? "?"} tris, dpr ${p.dpr}, quality ${p.quality ?? "-"}, ${p.seconds.toFixed(0)} s`);
  const gpu = s.find((p) => p.gpu)?.gpu ?? "unknown";
  return [`gpu: ${gpu}`, `ua: ${ua}`, ...lines].join("\n");
}
