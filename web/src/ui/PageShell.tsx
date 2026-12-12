import { lazy, Suspense, type ReactNode } from "react";
import { SiteHeader } from "./SiteHeader";

const StormBackdrop = lazy(() => import("@/scene/StormBackdrop").then((m) => ({ default: m.StormBackdrop })));

export function LiveSea() {
  return (
    <>
      <Suspense fallback={null}>
        <StormBackdrop />
      </Suspense>
      <div aria-hidden className="pointer-events-none fixed inset-0 bg-[linear-gradient(180deg,rgb(14_23_29/0.42)_0%,rgb(14_23_29/0.8)_45%,rgb(14_23_29/0.92)_100%)]" />
    </>
  );
}

interface PageShellProps {
  readonly title: string;
  readonly lede: ReactNode;
  readonly children: ReactNode;
}

export function PageShell({ title, lede, children }: PageShellProps) {
  return (
    <main className="relative min-h-full bg-deep pb-16">
      <LiveSea />
      <SiteHeader />
      <div className="relative mx-auto grid max-w-5xl gap-8 px-4 pt-4">
        <section className="grid gap-3 pt-4">
          <h1 className="m-0 animate-ink font-display text-[clamp(36px,6vw,64px)] leading-[0.95] font-bold tracking-[0.01em] uppercase">{title}</h1>
          <div className="max-w-[62ch] animate-surface text-base leading-relaxed text-muted [animation-delay:0.35s]">{lede}</div>
        </section>
        <div className="grid animate-surface gap-8 [animation-delay:0.55s]">{children}</div>
      </div>
    </main>
  );
}

export function Panel({ children, className = "" }: { readonly children: ReactNode; readonly className?: string }) {
  return <section className={`grid gap-4 rounded-2xl border border-line bg-glass p-4 shadow-[0_24px_60px_-30px_rgb(0_0_0/0.8)] backdrop-blur-md sm:p-5 ${className}`}>{children}</section>;
}

export function Stat({ label, value, sub }: { readonly label: string; readonly value: ReactNode; readonly sub?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-glass p-4 backdrop-blur-md">
      <p className="m-0 text-xs tracking-[0.12em] text-muted uppercase">{label}</p>
      <p className="m-0 font-display text-3xl font-bold tabular-nums">{value}</p>
      {sub && <p className="m-0 text-xs text-muted">{sub}</p>}
    </div>
  );
}
