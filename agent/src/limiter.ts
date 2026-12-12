const MAX_KEYS = 50_000;

export class Limiter {
  readonly #now: () => number;
  readonly #hits = new Map<string, number[]>();

  constructor(now: () => number) {
    this.#now = now;
  }

  allows(key: string, max: number, windowMs: number): boolean {
    const now = this.#now();
    return (this.#hits.get(key) ?? []).filter((t) => now - t < windowMs).length < max;
  }

  take(key: string, max: number, windowMs: number): boolean {
    const now = this.#now();
    const recent = (this.#hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= max) {
      this.#hits.set(key, recent);
      return false;
    }
    if (!this.#hits.has(key) && this.#hits.size >= MAX_KEYS) this.#hits.delete(this.#hits.keys().next().value as string);
    this.#hits.set(key, [...recent, now]);
    return true;
  }
}
