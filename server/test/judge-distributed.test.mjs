import test from 'node:test';
import assert from 'node:assert/strict';
import {
  claimDistributedJob,
  renewDistributedJob,
  finishDistributedJob,
  distributedQueueStats,
  beginDistributedWork,
  startLeaseHeartbeat,
} from '../src/judge/distributed-queue.js';
import { runJudgeWorkerPool } from '../src/judge/pool.js';

const leaseRow = {
  job_id: 'test-id',
  token: 'test-lease',
  expires_at: '2026-12-08T00:02:00.000Z',
};
const claim = { submissionId: leaseRow.job_id, token: leaseRow.token, expiresAt: leaseRow.expires_at };
const mock = (...responses) => {
  const calls = [];
  return { calls, rpc: async (name, args) => {
    calls.push({ name, args });
    const response = responses.shift();
    if (response instanceof Error) return { data: null, error: response };
    return { data: response, error: null };
  } };
};

test('distributed claims use server RPC and do not guess ownership', async () => {
  const db = mock([leaseRow], [], { invalid: true });
  assert.deepEqual(await claimDistributedJob(db), claim);
  assert.equal(await claimDistributedJob(db, 'target'), null);
  assert.deepEqual(db.calls, [
    { name: 'claim_judge_job', args: { p_submission_id: null } },
    { name: 'claim_judge_job', args: { p_submission_id: 'target' } },
  ]);
  await assert.rejects(claimDistributedJob(db), /Invalid judge claim/);
  const broken = mock(new Error('RPC missing'));
  await assert.rejects(claimDistributedJob(broken), /RPC missing/);
  assert.equal(broken.calls.length, 1); // fail closed, no fallback claim
});

test('renewal/finalization use the exact lease token and report DB rejection', async () => {
  const db = mock(true, false, { pending: 2 });
  assert.equal(await renewDistributedJob(db, claim), true);
  assert.equal(await finishDistributedJob(db, claim.submissionId, claim.token, { verdict: 'accepted' }), false);
  assert.deepEqual(await distributedQueueStats(db), { pending: 2 });
  assert.deepEqual(db.calls.slice(0, 2), [
    { name: 'renew_judge_job', args: { p_submission_id: 'test-id', p_token: 'test-lease' } },
    { name: 'finish_judge_job', args: { p_submission_id: 'test-id', p_token: 'test-lease', p_result: { verdict: 'accepted' } } },
  ]);
});

test('heartbeat never overlaps, and stops on loss of ownership', async () => {
  let resolveRenew;
  let calls = 0;
  let cancelled = 0;
  const db = { rpc: async () => {
    calls += 1;
    if (calls === 1) return new Promise(resolve => { resolveRenew = resolve; });
    return { data: false, error: null };
  } };
  const heartbeat = startLeaseHeartbeat({
    db, claim, schedule: () => 1, cancel: () => { cancelled += 1; },
  });
  const first = heartbeat.tick();
  await heartbeat.tick();
  assert.equal(calls, 1);
  resolveRenew({ data: true, error: null });
  await first;
  await heartbeat.tick();
  assert.equal(cancelled, 1);
  await heartbeat.tick();
  assert.equal(calls, 2);
});

test('heartbeat tolerates transient RPC errors, then renews the same lease', async () => {
  const errors = [];
  const db = mock(new Error('connection reset'), true);
  const heartbeat = startLeaseHeartbeat({
    db, claim, onError: error => errors.push(error.message),
    schedule: () => 1, cancel: () => {},
  });
  await heartbeat.tick();
  await heartbeat.tick();
  heartbeat.stop();
  assert.deepEqual(errors, ['connection reset']);
  assert.deepEqual(db.calls[0].args, db.calls[1].args);
});

test('distributed worker processes the authoritative job and no work for empty queue', async () => {
  const db = mock([leaseRow], []);
  let processed = null;
  const run = await beginDistributedWork({
    db, process: async (id, token) => { processed = [id, token]; return { status: 'done' }; },
  });
  assert.deepEqual(await run.work, { status: 'done' });
  assert.deepEqual(processed, ['test-id', 'test-lease']);
  assert.equal(await beginDistributedWork({ db, process: async () => assert.fail('unexpected job') }), null);
});

test('worker shutdown drains current jobs but does not claim again', async () => {
  const stop = new AbortController();
  let calls = 0;
  const releases = [];
  const running = runJudgeWorkerPool({
    concurrency: 3, pollMs: 1, signal: stop.signal,
    processNext: () => {
      calls += 1;
      return new Promise(resolve => releases.push(resolve));
    },
  });
  assert.equal(calls, 3);
  stop.abort();
  for (const release of releases) release({ status: 'done' });
  await running;
  assert.equal(calls, 3);
});

test('worker retries transport failures and stops polling when requested', async () => {
  const stop = new AbortController();
  let calls = 0;
  const errors = [];
  await runJudgeWorkerPool({
    concurrency: 1, pollMs: 1, signal: stop.signal,
    processNext: async () => {
      calls += 1;
      if (calls === 1) throw new Error('temporary database outage');
      stop.abort();
      return { status: 'idle' };
    },
    onError: error => errors.push(error.message),
  });
  assert.equal(calls, 2);
  assert.deepEqual(errors, ['temporary database outage']);
});
