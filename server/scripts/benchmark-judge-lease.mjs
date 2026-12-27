// Local synthetic benchmark; no network, secrets, judge, or real database.
// Measures contention logic overhead and invariants, not production throughput.
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { claimPendingSubmission, finishClaimedSubmission } from '../src/judge/lease.js';
import { createLeaseTestDb } from '../test/helpers/lease-db.mjs';

function positiveInt(raw, fallback, max) {
  const n = raw === undefined ? fallback : Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > max) throw new Error('Invalid benchmark size');
  return n;
}
const jobs = positiveInt(process.argv[2], 1000, 10000);
const contenders = positiveInt(process.argv[3], 8, 128);
const durations = [];
let rejected = 0;
const started = performance.now();

for (let j = 0; j < jobs; j += 1) {
  const t = performance.now();
  const now = Date.now();
  const db = createLeaseTestDb([{ id: 'synthetic', verdict: 'pending', judged_at: null }]);
  const claims = await Promise.all(Array.from({ length: contenders }, (_, i) =>
    claimPendingSubmission(db, 'synthetic', now + i)));
  const winners = claims.filter(Boolean);
  assert.equal(winners.length, 1, 'exactly one owner');
  rejected += contenders - winners.length;
  assert.equal(await finishClaimedSubmission(db, 'synthetic', winners[0], { verdict: 'accepted' }, now + contenders), true);
  assert.equal(await finishClaimedSubmission(db, 'synthetic', winners[0], { verdict: 'internal_error' }, now + contenders + 1), false);
  durations.push(performance.now() - t);
}

durations.sort((a, b) => a - b);
const percentile = (p) => +durations[Math.min(durations.length - 1, Math.ceil(durations.length * p) - 1)].toFixed(3);
console.log(JSON.stringify({
  mode: 'synthetic-in-memory-no-network',
  jobs, contenders_per_job: contenders,
  attempts: jobs * contenders, rejected_duplicate_claims: rejected,
  stale_or_duplicate_results_accepted: 0,
  elapsed_ms: +(performance.now() - started).toFixed(3),
  job_p50_ms: percentile(0.5), job_p95_ms: percentile(0.95),
}, null, 2));
