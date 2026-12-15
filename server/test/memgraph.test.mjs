import test from 'node:test';
import assert from 'node:assert/strict';
import {
  memgraphConfig,
  createMemgraphClient,
  createGraphSource,
} from '../src/lib/memgraph.js';

/** درايفر وهمي بيسجّل الاستعلامات ويرجّع صفوف جاهزة. */
function fakeDriver({ rows = [], failOn = null } = {}) {
  const calls = [];
  const record = (obj) => ({ get: (k) => obj[k] });
  const driver = {
    session() {
      return {
        async run(cypher, params) {
          calls.push({ cypher, params });
          if (failOn && cypher.includes(failOn)) throw new Error('boom');
          return { records: rows.map(record) };
        },
        async close() {},
      };
    },
    async verifyConnectivity() {},
    async close() {},
  };
  return { driver, calls };
}

test('من غير MEMGRAPH_URI الميزة مقفولة بهدوء', async () => {
  const cfg = memgraphConfig({});
  assert.equal(cfg.enabled, false);
  const client = createMemgraphClient({ uri: '' });
  assert.equal(client.enabled, false);
  assert.equal(await client.ping(), false);
  assert.equal(await client.similarProblems('x'), null);
});

test('الاستعلامات بتبعت الـparams الصح وبترجّع شكل موحّد', async () => {
  const { driver, calls } = fakeDriver({
    rows: [{ id: 'p2', slug: 'two', title: 'Two', topic: 'DP', difficulty: 'Easy', difficulty_gap: 1 }],
  });
  const client = createMemgraphClient({ uri: 'bolt://localhost:7687', driverFactory: () => driver });
  const out = await client.similarProblems('one', { limit: 2 });
  assert.equal(out.length, 1);
  assert.deepEqual(out[0], { id: 'p2', slug: 'two', title: 'Two', topic: 'DP', difficulty: 'Easy', difficulty_gap: 1 });
  assert.deepEqual(calls[0].params, { slug: 'one', limit: 2 });
  assert.match(calls[0].cypher, /IN_TOPIC/);
});

test('فشل الاستعلام بيرجّع null مش استثناء', async () => {
  const { driver } = fakeDriver({ failOn: 'MATCH' });
  const client = createMemgraphClient({ uri: 'bolt://x', driverFactory: () => driver });
  const out = await client.similarProblems('one');
  assert.equal(out, null);
  assert.equal(client.isHealthy(), false);
});

test('المزامنة idempotent وبتستخدم MERGE', async () => {
  const { driver, calls } = fakeDriver({ rows: [] });
  const client = createMemgraphClient({ uri: 'bolt://x', driverFactory: () => driver });
  const ok = await client.syncProblems([{ id: 'p1', slug: 'a', title: 'A', topic: 'DP', difficulty: 'Easy' }]);
  assert.equal(ok, true);
  assert.match(calls[0].cypher, /MERGE/);
  assert.equal(calls[0].params.rows.length, 1);
});

test('مرشحي التشابه بيرجّعوا ids بس', async () => {
  const { driver } = fakeDriver({ rows: [{ id: 'p2' }, { id: 'p3' }] });
  const client = createMemgraphClient({ uri: 'bolt://x', driverFactory: () => driver });
  const ids = await client.similarityCandidates('p1', { limit: 5 });
  assert.deepEqual(ids, ['p2', 'p3']);
});

test('مصدر الجراف بيرجع لـPostgres لو Memgraph وقع', async () => {
  const { driver } = fakeDriver({ failOn: 'MATCH' });
  const client = createMemgraphClient({ uri: 'bolt://x', driverFactory: () => driver });
  const source = createGraphSource({ memgraph: client });
  const out = await source.similarProblems('one', { limit: 3 }, async () => [{ id: 'pg1' }]);
  assert.equal(out.source, 'postgres');
  assert.deepEqual(out.data, [{ id: 'pg1' }]);
});

test('مصدر الجراف بيستخدم Memgraph لو شغال', async () => {
  const { driver } = fakeDriver({ rows: [{ id: 'm1', slug: 'm', title: 'M', topic: 'DP', difficulty: 'Easy', difficulty_gap: 0 }] });
  const client = createMemgraphClient({ uri: 'bolt://x', driverFactory: () => driver });
  const source = createGraphSource({ memgraph: client });
  const out = await source.similarProblems('one', { limit: 3 }, async () => [{ id: 'pg1' }]);
  assert.equal(out.source, 'memgraph');
  assert.equal(out.data[0].id, 'm1');
});

test('من غير Memgraph المصدر بيروح على Postgres طول الوقت', async () => {
  const source = createGraphSource({ memgraph: createMemgraphClient({ uri: '' }) });
  const out = await source.learningPath('one', { limit: 3 }, async () => ['pg']);
  assert.equal(out.source, 'postgres');
  assert.deepEqual(out.data, ['pg']);
});
