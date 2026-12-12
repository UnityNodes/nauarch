export interface DprRange {
  readonly min: number;
  readonly start: number;
  readonly max: number;
}

const DPR_STEP = 0.25;
const LITE_DPR = 0.4;
const PHONE: DprRange = { min: 0.75, start: 1.25, max: 1.75 };
const DESKTOP: DprRange = { min: 0.75, start: 1.25, max: 1.5 };

export function dprRange(phone: boolean, lite: boolean, deviceRatio: number): DprRange {
  if (lite) return { min: LITE_DPR, start: LITE_DPR, max: LITE_DPR };
  const base = phone ? PHONE : DESKTOP;
  const cap = Math.max(base.min, deviceRatio);
  return { min: base.min, start: Math.min(base.start, cap), max: Math.min(base.max, cap) };
}

export function stepDpr(current: number, range: DprRange, direction: 1 | -1): number {
  return Math.min(range.max, Math.max(range.min, current + direction * DPR_STEP));
}
