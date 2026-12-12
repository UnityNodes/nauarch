import type * as THREE from "three";

export function revealHidden(root: THREE.Object3D): () => void {
  const hidden: THREE.Object3D[] = [];
  root.traverse((o) => {
    if (o.visible) return;
    hidden.push(o);
    o.visible = true;
  });
  return () => {
    for (const o of hidden) o.visible = false;
  };
}

export function compileEverything(gl: THREE.WebGLRenderer, scene: THREE.Object3D, camera: THREE.Camera, target: THREE.Scene | null = null): Promise<unknown> {
  const restore = revealHidden(scene);
  try {
    return gl.compileAsync(scene, camera, target).catch(() => undefined);
  } finally {
    restore();
  }
}
