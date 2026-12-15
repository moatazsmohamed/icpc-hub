/**
 * مسارات وضع الفريق: التأكد إنها مركّبة في المكان الصح.
 *
 * المشكلة اللي الاختبار بيمنعها: teamsRouter فيه GET /:id، فلو راوتر
 * مسابقات الفريق اتركّب بعده، طلب /api/teams/contests كان هيتفسّر كفريق
 * اسمه "contests" ويرجع 404 مضلّل بدل 401 (محتاج تسجيل دخول).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.RATE_LIMIT_STORE = 'memory';
process.env.SUPABASE_URL = 'https://test.supabase.co';
process.env.SUPABASE_ANON_KEY = 'a'.repeat(40);
process.env.SUPABASE_SERVICE_ROLE_KEY = 'b'.repeat(40);
process.env.JUDGE_SERVICE_TOKEN = 'c'.repeat(32);
process.env.ALLOWED_ORIGINS = 'http://localhost:5199';

const { createApp } = await import('../src/app.js');

async function withServer(fn) {
  const app = createApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  try {
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('مسارات مسابقات الفريق محمية بتسجيل الدخول ومش بتتفسّر كـ /:id', async () => {
  await withServer(async (base) => {
    const list = await fetch(`${base}/api/teams/contests`);
    assert.equal(list.status, 401);

    const create = await fetch(`${base}/api/teams/contests`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'جولة', start_time: '2026-12-15T14:00:00.000Z', duration_minutes: 60, problem_ids: [] }),
    });
    assert.equal(create.status, 401);

    const detail = await fetch(`${base}/api/teams/contests/11111111-1111-4111-8111-111111111111`);
    assert.equal(detail.status, 401);

    const cancel = await fetch(`${base}/api/teams/contests/11111111-1111-4111-8111-111111111111/cancel`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    assert.equal(cancel.status, 401);
  });
});

test('مسار الفريق القديم لسه شغال جنب مسارات المسابقات', async () => {
  await withServer(async (base) => {
    const mine = await fetch(`${base}/api/teams/mine`);
    assert.equal(mine.status, 401);
  });
});
