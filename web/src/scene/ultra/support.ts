export function isLite(): boolean {
  return typeof location !== "undefined" && new URLSearchParams(location.search).has("lite");
}

export function isPhone(): boolean {
  return typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;
}

export function canUseUltra(): boolean {
  if (typeof document === "undefined" || typeof location === "undefined") return false;
  const probe = document.createElement("canvas").getContext("webgl2");
  return probe !== null && probe.getExtension("EXT_color_buffer_float") !== null;
}
