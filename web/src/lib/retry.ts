export const READ_TRIES = 3;
export const READ_GAP_MS = 1500;

const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

export async function retrying<T>(job: () => Promise<T>, tries = READ_TRIES, gapMs = READ_GAP_MS): Promise<T> {
  let last: unknown = null;
  for (let n = 0; n < tries; n++) {
    try {
      return await job();
    } catch (err) {
      last = err;
      if (n + 1 < tries) await pause(gapMs * (n + 1));
    }
  }
  throw last;
}
