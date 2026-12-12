import { useState, useSyncExternalStore } from "react";
import { current, describe, perfEnabled, subscribe } from "./store";

export function PerfPanel() {
  const samples = useSyncExternalStore(subscribe, current, current);
  const [copied, setCopied] = useState(false);
  if (!perfEnabled()) return null;
  const text = describe(samples, navigator.userAgent);
  const copy = () => {
    void navigator.clipboard?.writeText(text).then(() => setCopied(true)).catch(() => setCopied(false));
  };
  return (
    <div className="fixed top-[calc(8px+env(safe-area-inset-top))] right-2 z-[100] grid max-w-[min(340px,calc(100vw-16px))] gap-1 rounded-lg border border-line bg-black/80 p-2 font-mono text-[10px] leading-tight text-ink">
      {samples.length === 0 && <span>measuring…</span>}
      {samples.map((s) => (
        <span key={s.source}>
          <b className={s.fps >= 50 ? "text-ok" : s.fps >= 30 ? "text-brass" : "text-hit"}>{s.fps.toFixed(0)} fps</b> {s.source} · low {s.low.toFixed(0)} · {s.ms.toFixed(1)} ms · {s.calls ?? "?"} calls · dpr {s.dpr} · {s.quality ?? "-"}
        </span>
      ))}
      {samples[0]?.gpu && <span className="truncate text-muted">{samples[0].gpu}</span>}
      <button type="button" onClick={copy} className="justify-self-start rounded border border-line px-2 py-0.5 text-[10px]">
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}
