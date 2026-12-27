import { setTimeout } from 'node:timers/promises';

async function pause(ms, signal) {
  try {
    await setTimeout(ms, undefined, { signal });
  } catch (error) {
    if (!signal?.aborted) throw error;
  }
}

/**
 * Independent lanes share DB-enforced capacity. No volatile job list exists
 * here. Stop means no new claims; a current job runs to completion while its
 * lease heartbeat is active. A hard process loss is recovered by DB expiry.
 */
export async function runJudgeWorkerPool({
  processNext,
  concurrency,
  pollMs,
  signal,
  onError = () => {},
}) {
  async function lane() {
    let failures = 0;
    while (!signal?.aborted) {
      try {
        const result = await processNext();
        failures = 0;
        if (result?.status !== 'done') await pause(pollMs, signal);
      } catch (error) {
        onError(error);
        failures += 1;
        await pause(Math.min(30_000, pollMs * 2 ** Math.min(failures - 1, 6)), signal);
      }
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => lane()));
}
