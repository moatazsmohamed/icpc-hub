import test from 'node:test';
import assert from 'node:assert/strict';

// All database/Auth calls are stubbed. Any unplanned network target is local.
process.env.NODE_ENV = 'test';
process.env.RATE_LIMIT_STORE = 'memory';
process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_ANON_KEY = 'a'.repeat(40);
process.env.SUPABASE_SERVICE_ROLE_KEY = 'b'.repeat(40);
process.env.JUDGE_SERVICE_TOKEN = 'c'.repeat(32);
process.env.JUDGE_SERVICE_URL = 'http://127.0.0.1:9';
process.env.JUDGE_QUEUE_MODE = 'postgres';
process.env.JUDGE_BACKEND = 'auto';
process.env.JUDGE_FALLBACK_TO_PISTON = '0';
process.env.JUDGE_FALLBACK_TO_JUDGE0 = '0';

const { createApp } = await import('../src/app.js');
const { supabaseAdmin, supabaseAuth } = await import('../src/lib/supabase.js');

test('distributed submission and recheck leave work in the DB without invoking a judge', async (t) => {
  const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const problemId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const submissionId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const created = new Date(Date.now() - 160_000).toISOString();
  let inserted;
  const audit = [];

  t.mock.method(supabaseAuth.auth, 'getUser', async () => ({
    data: { user: { id: userId, email: 'synthetic@example.invalid' } }, error: null,
  }));
  t.mock.method(supabaseAdmin, 'rpc', async () => assert.fail('HTTP request must not claim a distributed job'));
  t.mock.method(supabaseAdmin, 'from', table => {
    let mode = 'select';
    let value;
    const answer = () => {
      if (table === 'users') return { data: { id: userId, role: 'student' }, error: null };
      if (table === 'problems') return { data: { id: problemId, points: 100, is_published: true }, error: null };
      if (table === 'contests') return { data: [], error: null };
      if (table === 'audit_log') {
        if (mode === 'insert') audit.push(value);
        return { data: [], error: null };
      }
      if (table === 'submissions') {
        if (mode === 'insert') {
          inserted = value;
          return { data: { id: submissionId, created_at: created }, error: null };
        }
        return { data: { id: submissionId, user_id: userId, verdict: 'pending', judged_at: null, created_at: created }, error: null };
      }
      assert.fail('Unexpected table ' + table);
    };
    const chain = {
      select: () => chain,
      eq: () => chain,
      gt: () => chain,
      order: () => chain,
      limit: () => chain,
      insert: row => { mode = 'insert'; value = row; return chain; },
      maybeSingle: async () => answer(),
      single: async () => answer(),
      then: (resolve, reject) => Promise.resolve().then(answer).then(resolve, reject),
    };
    return chain;
  });
  const server = createApp().listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  const headers = { authorization: 'Bearer test-only', 'content-type': 'application/json' };
  try {
    const submitted = await fetch(base + '/api/submissions', {
      method: 'POST', headers,
      body: JSON.stringify({ problem_id: problemId, language: 'cpp', code: 'int main(){}', verdict: 'accepted' }),
    });
    assert.equal(submitted.status, 202);
    assert.equal((await submitted.json()).verdict, 'pending');
    assert.equal(inserted.verdict, 'pending');
    assert.equal(inserted.user_id, userId);
    assert.equal(audit[0].action, 'submission.created');
    const recheck = await fetch(base + '/api/submissions/' + submissionId + '/recheck', {
      method: 'POST', headers, body: '{}',
    });
    assert.equal(recheck.status, 200);
    assert.deepEqual(await recheck.json(), { id: submissionId, verdict: 'pending', claimed: false });
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});
