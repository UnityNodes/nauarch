import { isLite, isPhone } from "./ultra/support";

const MODELS = import.meta.glob<string>("../assets/models/**/*.glb", { query: "?url", import: "default", eager: true });
const TEXTURES = import.meta.glob<string>("../assets/textures/**/*.jpg", { query: "?url", import: "default", eager: true });

export function modelUrl(name: string): string {
  const url = MODELS[`../assets/models/${name}.glb`];
  if (!url) throw new Error(`no model named ${name}`);
  return url;
}

export function textureUrl(name: string): string {
  const url = TEXTURES[`../assets/textures/${name}.jpg`];
  if (!url) throw new Error(`no texture named ${name}`);
  return url;
}

export function fleetUrl(name: string): string {
  return modelUrl(isPhone() || isLite() ? name.replace(/^fleet\//, "fleet-lite/") : name);
}

export function battleUrl(name: string): string {
  return modelUrl(name.replace(/^fleet\//, "fleet-lite/"));
}
