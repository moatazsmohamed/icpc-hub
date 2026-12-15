/**
 * اختبارات أرقام الصفحة العامة.
 *
 * اللي بيتحرس عليه: الأعداد بتيجي من الداتابيز بالفلتر الصح (منشور بس،
 * مسابقات عامة بس)، اختبارات المسائل المنشورة بس، الكاش بيمنع الضرب على
 * الداتابيز، والخطأ بيطلع لفوق عشان الراوتر يرد 503 بدل ما يوري أصفار.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createStatsCache, loadStats, countRows } from '../src/lib/stats.js';

function fakeClient(counts, { fail = null } = {}) {
  const calls = [];
  return {
    calls,
    from(table) {
      const entry = { table, filters: [] };
      calls.push(entry);
      const query = {
        select(select) {
          entry.select = select;
          return query;
        },
        eq(column, value) {
          entry.filters.push([column, value]);
          return query;
        },
        then(resolve, reject) {
          const result = fail === table ? { count: null, error: { message: 'boom' } } : { count: counts[table] ?? 0, error: null };
          return Promise.resolve(result).then(resolve, reject);
        },
      };
      return query;
    },
  };
}

test('loadStats: بيعد المسائل المنشورة واختباراتها والمسابقات العامة', async () => {
  const client = fakeClient({ problems: 237, problem_tests: 1624, contests: 3 });
  const stats = await loadStats({ client, now: Date.parse('2026-12-08T00:00:00Z') });

  assert.equal(stats.problems, 237);
  assert.equal(stats.tests, 1624);
  assert.equal(stats.contests, 3);
  assert.equal(stats.updated_at, '2026-12-08T00:00:00.000Z');

  const byTable = Object.fromEntries(client.calls.map((c) => [c.table, c]));
  assert.deepEqual(byTable.problems.filters, [['is_published', true]]);
  assert.deepEqual(byTable.contests.filters, [['is_public', true]]);
  // الاختبارات بتتعد بالمسائل المنشورة بس، مش كل صفوف problem_tests
  assert.deepEqual(byTable.problem_tests.filters, [['problems.is_published', true]]);
  assert.match(byTable.problem_tests.select, /problems!inner\(is_published\)/);
});

test('loadStats: الكاش بيرجّع نفس الرقم من غير ما يسأل الداتابيز تاني', async () => {
  const cache = createStatsCache(60_000);
  const client = fakeClient({ problems: 10, problem_tests: 20, contests: 1 });
  const now = Date.parse('2026-12-08T00:00:00Z');

  await loadStats({ client, now, cache });
  assert.equal(client.calls.length, 3);

  const second = await loadStats({ client, now: now + 30_000, cache });
  assert.equal(client.calls.length, 3, 'الكاش ما اشتغلش');
  assert.equal(second.problems, 10);
});

test('loadStats: بعد ما الكاش يخلص بيرجع يسأل الداتابيز', async () => {
  const cache = createStatsCache(60_000);
  const client = fakeClient({ problems: 10, problem_tests: 20, contests: 1 });
  const now = Date.parse('2026-12-08T00:00:00Z');

  await loadStats({ client, now, cache });
  await loadStats({ client, now: now + 61_000, cache });
  assert.equal(client.calls.length, 6);
});

test('loadStats: خطأ الداتابيز بيطلع لفوق عشان الراوتر يرد 503', async () => {
  const client = fakeClient({}, { fail: 'problems' });
  await assert.rejects(() => loadStats({ client }), /problems/);
});

test('countRows: بيرجّع صفر لو الـ count رجع null', async () => {
  const client = fakeClient({});
  client.from = () => ({
    select: () => ({ then: (r) => Promise.resolve({ count: null, error: null }).then(r) }),
  });
  assert.equal(await countRows(client, 'problems'), 0);
});

test('loadStats: لو join الاختبارات فشل بيرجع للعدّ القديم بدل ما يوقع', async () => {
  let testCalls = 0;
  const client = {
    from(table) {
      const entry = { table, filters: [] };
      const query = {
        select(select) {
          entry.select = select;
          return query;
        },
        eq(column, value) {
          entry.filters.push([column, value]);
          return query;
        },
        then(resolve, reject) {
          if (table === 'problem_tests') {
            testCalls += 1;
            const failed = testCalls === 1;
            return Promise.resolve(
              failed
                ? { count: null, error: { message: 'PGRST200 could not find relationship' } }
                : { count: 3343, error: null },
            ).then(resolve, reject);
          }
          const counts = { problems: 500, contests: 2 };
          return Promise.resolve({ count: counts[table] ?? 0, error: null }).then(resolve, reject);
        },
      };
      return query;
    },
  };

  const stats = await loadStats({ client, now: Date.parse('2026-12-15T00:00:00Z') });
  assert.equal(stats.problems, 500);
  assert.equal(stats.tests, 3343, 'لازم يرجع لعدّ problem_tests من غير فلتر');
  assert.equal(stats.contests, 2);
  assert.equal(testCalls, 2);
});
