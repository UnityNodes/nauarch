export function NeedsWebGL() {
  return (
    <div role="alert" className="absolute inset-0 z-[20] grid place-items-center bg-deep px-4">
      <div className="grid w-full max-w-[420px] gap-2 rounded-2xl border border-line bg-glass p-5 text-center shadow-2xl backdrop-blur-md">
        <p className="m-0 font-display text-xl font-bold text-ink">Nauarch needs WebGL 2 with float render targets</p>
        <p className="m-0 text-sm text-muted">Open the game in a recent Chrome, Edge, Firefox or Safari with hardware acceleration turned on.</p>
      </div>
    </div>
  );
}
