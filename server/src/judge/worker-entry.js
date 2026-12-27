/**
 * Opt-in long-running process. Run only in a controlled worker environment:
 * API processes enqueue directly into Postgres; this process independently
 * recovers pending or expired jobs and drains them.
 */
import { captureServerError, flushMonitoring } from '../instrument.js';
import { config } from '../config.js';
import { isServerlessEnv } from '../lib/runtime.js';
import { log } from '../lib/logger.js';
import { judgingEnabled } from './policy.js';
import { processNextDistributedSubmission } from './worker.js';
import { runJudgeWorkerPool } from './pool.js';

if (config.JUDGE_QUEUE_MODE !== 'postgres' || !judgingEnabled(config.JUDGE_BACKEND) || isServerlessEnv()) {
  throw new Error('Judge worker requires postgres queue mode, an enabled backend and a long-lived process');
}

const shutdown = new AbortController();
let hardStop;
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    if (shutdown.signal.aborted) return;
    log.info('judge.worker_stopping', { signal });
    shutdown.abort();
    // Hard termination is safe for the durable queue: its unrenewed lease
    // expires, so another process will reclaim it without accepting stale writes.
    hardStop = setTimeout(() => process.exit(1), config.JUDGE_WORKER_SHUTDOWN_MS);
  });
}
log.info('judge.worker_started', {
  concurrency: config.JUDGE_CONCURRENCY,
  poll_ms: config.JUDGE_WORKER_POLL_MS,
});
try {
  await runJudgeWorkerPool({
    processNext: processNextDistributedSubmission,
    concurrency: config.JUDGE_CONCURRENCY,
    pollMs: config.JUDGE_WORKER_POLL_MS,
    signal: shutdown.signal,
    onError: error => {
      log.error('judge.worker_retry', { error: String(error?.message ?? error) });
      captureServerError(error instanceof Error ? error : new Error(String(error)), { code: 'judge_worker_retry' });
    },
  });
} finally {
  if (hardStop) clearTimeout(hardStop);
  await flushMonitoring(2000);
}
