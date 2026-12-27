/** Postgres queue adapter. RPC failures fail closed: no legacy claim fallback. */
export const LEASE_HEARTBEAT_MS = 30_000;

async function rpc(db, name, args = {}) {
  const { data, error } = await db.rpc(name, args);
  if (error) throw error;
  return data;
}

export async function claimDistributedJob(db, submissionId = null) {
  const rows = await rpc(db, 'claim_judge_job', { p_submission_id: submissionId });
  if (!Array.isArray(rows)) throw new Error('Invalid judge claim response');
  if (rows.length === 0) return null;
  if (rows.length !== 1 || typeof rows[0].job_id !== 'string' || typeof rows[0].token !== 'string'
      || !Number.isFinite(Date.parse(rows[0].expires_at))) {
    throw new Error('Invalid judge lease response');
  }
  return {
    submissionId: rows[0].job_id,
    token: rows[0].token,
    expiresAt: rows[0].expires_at,
  };
}

async function booleanRpc(db, name, args) {
  const value = await rpc(db, name, args);
  if (typeof value !== 'boolean') throw new Error('Invalid judge RPC response');
  return value;
}

export function renewDistributedJob(db, claim) {
  return booleanRpc(db, 'renew_judge_job', {
    p_submission_id: claim.submissionId,
    p_token: claim.token,
  });
}

export function finishDistributedJob(db, submissionId, token, result) {
  return booleanRpc(db, 'finish_judge_job', {
    p_submission_id: submissionId,
    p_token: token,
    p_result: result,
  });
}

export function distributedQueueStats(db) {
  return rpc(db, 'judge_queue_stats');
}

/**
 * Renew a live lease at most once at a time. A lost lease is never reacquired by
 * this worker; Postgres rejects its old result token. Transient transport
 * failures are logged and retried until the actual expiry/next successful tick.
 */
export function startLeaseHeartbeat({
  db, claim,
  intervalMs = LEASE_HEARTBEAT_MS,
  onError = () => {},
  schedule = setInterval,
  cancel = clearInterval,
}) {
  let running = false;
  let stopped = false;
  let timer;
  const stop = () => {
    stopped = true;
    if (timer !== undefined) cancel(timer);
  };
  const tick = async () => {
    if (stopped || running) return;
    running = true;
    try {
      if (!(await renewDistributedJob(db, claim))) stop();
    } catch (error) {
      onError(error);
    } finally {
      running = false;
    }
  };
  timer = schedule(tick, intervalMs);
  timer?.unref?.();
  return { stop, tick };
}

export async function beginDistributedWork({ db, submissionId = null, process, onHeartbeatError }) {
  const claim = await claimDistributedJob(db, submissionId);
  if (!claim) return null;
  const heartbeat = startLeaseHeartbeat({ db, claim, onError: onHeartbeatError });
  const work = Promise.resolve()
    .then(() => process(claim.submissionId, claim.token))
    .finally(() => heartbeat.stop());
  return { claim, work };
}
