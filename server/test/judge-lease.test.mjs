import test from 'node:test';
import assert from 'node:assert/strict';
import { claimPendingSubmission, finishClaimedSubmission, beginClaimedWork } from '../src/judge/lease.js';
import { CLAIM_STALE_MS } from '../src/lib/recheck.js';
import { createLeaseTestDb } from './helpers/lease-db.mjs';

const NOW = Date.parse('2026-12-08T00:00:00Z');
const pending = (id = 's1', judged_at = null) => ({ id, verdict: 'pending', judged_at });

test('64 independent contenders acquire exactly one pending lease', async () => {
  const db = createLeaseTestDb([pending()]);
  const results = await Promise.all(Array.from({ length: 64 }, (_, i) =>
    claimPendingSubmission(db, 's1', NOW + i)));
  assert.equal(results.filter(Boolean).length, 1);
  assert.equal(db.byId.get('s1').judged_at, results.find(Boolean));
});

test('a terminal or fresh leased row is not eligible', async () => {
  const db = createLeaseTestDb([
    { ...pending('done'), verdict: 'accepted' },
    pending('fresh', new Date(NOW - 10).toISOString()),
  ]);
  assert.equal(await claimPendingSubmission(db, 'done', NOW), null);
  assert.equal(await claimPendingSubmission(db, 'fresh', NOW), null);
  assert.equal(await claimPendingSubmission(db, 'missing', NOW), null);
});

test('restart recovery fences an expired owner even before the replacement finishes', async () => {
  const db = createLeaseTestDb([pending()]);
  const original = await claimPendingSubmission(db, 's1', NOW);
  assert.equal(await claimPendingSubmission(db, 's1', NOW + CLAIM_STALE_MS), null);
  const replacementTime = NOW + CLAIM_STALE_MS + 1;
  const replacement = await claimPendingSubmission(db, 's1', replacementTime);
  assert.ok(replacement && original !== replacement);
  assert.equal(await finishClaimedSubmission(db, 's1', original, { verdict: 'internal_error' }, replacementTime + 1), false);
  assert.equal(db.byId.get('s1').verdict, 'pending');
  assert.equal(await finishClaimedSubmission(db, 's1', replacement, { verdict: 'accepted', points: 100 }, replacementTime + 2), true);
  assert.equal(await finishClaimedSubmission(db, 's1', original, { verdict: 'wrong_answer', points: 0 }, replacementTime + 3), false);
  assert.deepEqual(db.byId.get('s1'), {
    id: 's1', verdict: 'accepted', points: 100, judged_at: new Date(replacementTime + 2).toISOString(),
  });
});

test('a result cannot overwrite a terminal verdict or be finalized twice', async () => {
  const db = createLeaseTestDb([pending()]);
  const claimed = await claimPendingSubmission(db, 's1', NOW);
  assert.equal(await finishClaimedSubmission(db, 's1', claimed, { verdict: 'wrong_answer' }, NOW + 1), true);
  assert.equal(await finishClaimedSubmission(db, 's1', claimed, { verdict: 'accepted' }, NOW + 2), false);
});

test('local in-flight reservation is established before asynchronous claim', async () => {
  const db = createLeaseTestDb([pending()]);
  const inFlight = new Set();
  let release;
  const wait = new Promise((resolve) => { release = resolve; });
  let executions = 0;
  const opts = { db, inFlight, submissionId: 's1', now: NOW,
    process: async () => { executions += 1; await wait; } };
  const first = beginClaimedWork(opts);
  assert.equal(inFlight.has('s1'), true);
  const duplicate = await beginClaimedWork(opts);
  assert.equal(duplicate, null);
  const run = await first;
  assert.equal(executions, 1);
  release();
  await run.work;
  assert.equal(inFlight.size, 0);
});

test('two independent worker processes share the same durable claim', async () => {
  const db = createLeaseTestDb([pending()]);
  let executions = 0;
  const process = async (id, claim) => {
    executions += 1;
    return finishClaimedSubmission(db, id, claim, { verdict: 'accepted' }, NOW + 100);
  };
  const runs = await Promise.all([0, 1].map((i) =>
    beginClaimedWork({ db, inFlight: new Set(), submissionId: 's1', process, now: NOW + i })));
  await Promise.all(runs.filter(Boolean).map((run) => run.work));
  assert.equal(runs.filter(Boolean).length, 1);
  assert.equal(executions, 1);
  assert.equal(db.byId.get('s1').verdict, 'accepted');
});

test('DB failures release the local reservation without hiding the error', async () => {
  const db = createLeaseTestDb([pending()]);
  const inFlight = new Set();
  db.failNext();
  await assert.rejects(beginClaimedWork({
    db, inFlight, submissionId: 's1', process: async () => {}, now: NOW,
  }), /database outage/);
  assert.equal(inFlight.size, 0);
  assert.equal(db.byId.get('s1').judged_at, null);
  const run = await beginClaimedWork({
    db, inFlight, submissionId: 's1', process: async () => { throw new Error('worker stopped'); }, now: NOW,
  });
  await assert.rejects(run.work, /worker stopped/);
  assert.equal(inFlight.size, 0);
  assert.equal(db.byId.get('s1').verdict, 'pending');
  assert.ok(await claimPendingSubmission(db, 's1', NOW + CLAIM_STALE_MS + 1));
});

test('write failure leaves a recoverable pending row, invalid finishes throw', async () => {
  const db = createLeaseTestDb([pending()]);
  const claim = await claimPendingSubmission(db, 's1', NOW);
  db.failNext();
  await assert.rejects(finishClaimedSubmission(db, 's1', claim, { verdict: 'accepted' }, NOW + 1), /database outage/);
  assert.equal(db.byId.get('s1').verdict, 'pending');
  await assert.rejects(finishClaimedSubmission(db, 's1', null, { verdict: 'accepted' }), /terminal verdict/);
  await assert.rejects(finishClaimedSubmission(db, 's1', claim, { verdict: 'pending' }), /terminal verdict/);
});
