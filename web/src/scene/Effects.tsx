import { useFrame, useThree } from "@react-three/fiber";
import { useEffect } from "react";
import { useRuntime } from "./runtime";

const MAX_EFFECT_DT = 0.1;
const HIT_STOP_PACE = 0.08;

export function Effects() {
  const { effects, slow } = useRuntime();
  const height = useThree((s) => s.size.height);

  useEffect(() => {
    effects.setViewportHeight(height);
  }, [effects, height]);

  useFrame(({ clock }, delta) => {
    const pace = performance.now() < slow.until ? HIT_STOP_PACE : 1;
    effects.update(clock.elapsedTime, Math.min(delta, MAX_EFFECT_DT) * pace);
  });

  return <primitive object={effects.group} />;
}
