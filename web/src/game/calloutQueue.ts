export interface CalloutQueue<T> {
  readonly shown: T | null;
  readonly waiting: readonly T[];
}

export const MAX_WAITING = 3;

export function emptyQueue<T>(): CalloutQueue<T> {
  return { shown: null, waiting: [] };
}

export function enqueue<T>(q: CalloutQueue<T>, item: T): CalloutQueue<T> {
  if (q.shown === null) return { shown: item, waiting: [] };
  return { shown: q.shown, waiting: [...q.waiting, item].slice(-MAX_WAITING) };
}

export function advance<T>(q: CalloutQueue<T>): CalloutQueue<T> {
  const [next = null, ...rest] = q.waiting;
  return { shown: next, waiting: rest };
}

export function holdFor<T>(q: CalloutQueue<T>, full: number, brief: number): number {
  return q.waiting.length > 0 ? brief : full;
}
