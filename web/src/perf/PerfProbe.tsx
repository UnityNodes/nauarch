import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { FrameMeter, report } from "./store";

const REPORT_EVERY_S = 1;

function gpuName(gl: WebGLRenderingContext | WebGL2RenderingContext): string | null {
  const ext = gl.getExtension("WEBGL_debug_renderer_info");
  const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  return typeof name === "string" ? name : null;
}

export function PerfProbe({ source, quality = null }: { readonly source: string; readonly quality?: string | null }) {
  const gl = useThree((s) => s.gl);
  const meter = useMemo(() => new FrameMeter(), []);
  const gpu = useMemo(() => gpuName(gl.getContext()), [gl]);
  const since = useRef(0);
  useFrame((_, dt) => {
    meter.tick(dt);
    since.current += dt;
    if (since.current < REPORT_EVERY_S) return;
    since.current = 0;
    const { fps, low, ms } = meter.read();
    report({ source, fps, low, ms, calls: gl.info.render.calls, triangles: gl.info.render.triangles, dpr: gl.getPixelRatio(), quality, gpu, seconds: meter.elapsed });
  });
  return null;
}
