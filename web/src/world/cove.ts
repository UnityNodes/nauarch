import type { KeyValue } from "@/lib/storage";

const KEY = "nauarch.cove.v1:";

export interface CoveRecord {
  readonly medal: string;
}

export function foundCove(store: KeyValue, accountId: string): CoveRecord | null {
  try {
    const v = JSON.parse(store.get(KEY + accountId) ?? "null") as { medal?: unknown } | null;
    return v && typeof v.medal === "string" ? { medal: v.medal } : null;
  } catch {
    return null;
  }
}

export function keepCove(store: KeyValue, accountId: string, medal: string): CoveRecord {
  const rec = { medal };
  try {
    store.set(KEY + accountId, JSON.stringify(rec));
  } catch {
    return rec;
  }
  return rec;
}
