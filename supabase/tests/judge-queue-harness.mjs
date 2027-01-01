/**
 * Offline benchmark and real concurrency validation. Uses the existing
 * embedded-Postgres CI fixture database, not a Supabase project or judge engine.
 */
import { performance } from 'node:perf_hooks';
import { setTimeout } from 'node:timers/promises';

export async function verifyDistributedQueue({ client, openPeer, assert, userId, problemId }) {
  const inserted = [];
  const peers = [];
  const prior = await client.query('select max_active from public.judge_queue_control where singleton');
  const originalLimit = prior.rows[0].max_active;
  const seed = async (n) => {
    const result = await client.query(
      `insert into public.submissions (user_id, problem_id, language, code, verdict, created_at)
       select $1, $2, 'cpp', 'int main(){}', 'pending', clock_timestamp() + g * interval '1 millisecond'
       from generate_series(1, $3::int) g returning id`,
      [userId, problemId, n],
    );
    const ids = result.rows.map(row => row.id);
    inserted.push(...ids);
    const ordered = await client.query(
      'select id from public.submissions where id = any($1::uuid[]) order by created_at, id',
      [ids],
    );
    return ordered.rows.map(row => row.id);
  };
  const claim = async (db, id = null) => (await db.query(
    'select * from public.claim_judge_job($1)', [id],
  )).rows[0] ?? null;
  const finish = async (db, lease, verdict = 'accepted') => (await db.query(
    'select public.finish_judge_job($1, $2, $3::jsonb) as ok',
    [lease.job_id, lease.token, JSON.stringify({ verdict })],
  )).rows[0].ok;
  const renew = async (db, lease) => (await db.query(
    'select public.renew_judge_job($1, $2) as ok', [lease.job_id, lease.token],
  )).rows[0].ok;
  const stats = async (db) => (await db.query('select public.judge_queue_stats() as stats')).rows[0].stats;

  try {
    await client.query('update public.judge_queue_control set max_active = 3 where singleton');
    for (let i = 0; i < 8; i += 1) peers.push(await openPeer());
    const ids = await seed(8);

    // Eight separate DB connections contend for three slots.
    const race = (await Promise.all(peers.map(peer => claim(peer)))).filter(Boolean);
    assert(race.length === 3, `expected 3 global slots, got ${race.length}`);
    assert(new Set(race.map(lease => lease.job_id)).size === 3, 'duplicate job claim');
    assert(race.every(lease => ids.slice(0, 3).includes(lease.job_id)), 'FIFO priority was not respected');
    let snapshot = await stats(client);
    assert(snapshot.active_leases === 3 && snapshot.global_limit === 3 && snapshot.pending === 8, 'unexpected queue telemetry');
    assert(await claim(client, ids[3]) === null, 'global limit was exceeded by a targeted claim');

    const old = race[0];
    await client.query('select pg_sleep(0.02)');
    assert(await renew(peers[1], old), 'live worker could not renew');
    const expiry = await client.query('select expires_at from public.judge_leases where submission_id = $1', [old.job_id]);
    assert(expiry.rows[0].expires_at > old.expires_at, 'renewal did not extend the lease');

    // Deterministically simulate a dead worker; no 120-second sleep.
    await client.query("update public.judge_leases set expires_at = clock_timestamp() - interval '1 second' where submission_id = $1", [old.job_id]);
    assert(!(await renew(peers[1], old)), 'expired owner renewed a dead lease');
    assert(!(await finish(peers[1], old, 'internal_error')), 'expired owner finalized before reassignment');
    const replacement = await claim(peers[2], old.job_id);
    assert(replacement && replacement.token !== old.token, 'restarted worker did not receive a fresh token');
    assert(!(await finish(peers[1], old, 'wrong_answer')), 'stale owner overwrote replacement');
    assert(await finish(peers[2], replacement), 'replacement could not finalize');
    assert(!(await finish(peers[2], replacement)), 'duplicate completion was accepted');
    for (const lease of race.slice(1)) assert(await finish(client, lease), 'live owner could not finalize');
    const remainder = [];
    for (;;) {
      const lease = await claim(client);
      if (!lease) break;
      remainder.push(lease.job_id);
      assert(await finish(client, lease), 'failed to drain after restart');
    }
    assert(remainder.length === 5, 'did not drain all original jobs');
    snapshot = await stats(client);
    assert(snapshot.pending === 0 && snapshot.active_leases === 0, 'settled leases remain active');

    // Real multi-connection load measurement: claims/finalizations only,
    // no student code execution, HTTP calls, or production throughput claim.
    const loadCount = 120;
    const loadIds = new Set(await seed(loadCount));
    const claimed = new Set();
    let completed = 0;
    let observedMax = 0;
    let emptyPolls = 0;
    const times = [];
    let failed = false;
    const started = performance.now();
    const lanes = peers.map(async peer => {
      try {
        while (completed < loadCount && !failed) {
          assert(performance.now() - started < 30_000, 'benchmark timed out');
          const t = performance.now();
          const lease = await claim(peer);
          if (!lease) {
            emptyPolls += 1;
            await setTimeout(2);
            continue;
          }
          assert(loadIds.has(lease.job_id), 'benchmark claimed a nonfixture row');
          assert(!claimed.has(lease.job_id), 'duplicate job during benchmark');
          claimed.add(lease.job_id);
          const telemetry = await stats(peer);
          observedMax = Math.max(observedMax, telemetry.active_leases);
          assert(telemetry.active_leases <= 3, 'benchmark exceeded global concurrency');
          assert(await finish(peer, lease), 'benchmark could not finalize');
          completed += 1;
          times.push(performance.now() - t);
        }
      } catch (error) {
        failed = true;
        throw error;
      }
    });
    const outcomes = await Promise.allSettled(lanes);
    const rejected = outcomes.find(outcome => outcome.status === 'rejected');
    if (rejected) throw rejected.reason;
    assert(completed === loadCount && claimed.size === loadCount, 'benchmark lost/duplicated work');
    assert((await stats(client)).pending === 0, 'benchmark left unfinished rows');

    times.sort((a, b) => a - b);
    const p = ratio => +times[Math.min(times.length - 1, Math.ceil(times.length * ratio) - 1)].toFixed(3);
    console.log('JUDGE_QUEUE_BENCHMARK ' + JSON.stringify({
      mode: 'disposable-postgres-claim-and-finalize-only',
      jobs: completed, worker_connections: peers.length, global_limit: 3,
      observed_max_active_leases: observedMax, duplicate_claims: 0,
      empty_polls: emptyPolls, elapsed_ms: +(performance.now() - started).toFixed(3),
      claim_finish_p50_ms: p(0.5), claim_finish_p95_ms: p(0.95),
    }));
  } finally {
    await Promise.allSettled(peers.map(peer => peer.end()));
    if (inserted.length) await client.query('delete from public.submissions where id = any($1::uuid[])', [inserted]);
    await client.query('update public.judge_queue_control set max_active = $1 where singleton', [originalLimit]);
  }
}
