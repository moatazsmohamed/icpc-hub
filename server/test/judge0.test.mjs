/**
 * اختبارات محرك Judge0 CE (المستضاف المجاني، من غير سيرفر).
 *
 * اللي بنثبته:
 *   1) ربط اللغات بيقرا نسخة الخدمة نفسها (أحدث نسخة)، واللغة الناقصة = خطأ
 *      تصحيح واضح مش "جواب غلط".
 *   2) خرائط الحالات: Accepted / Wrong Answer / TLE / Runtime Error / Compile
 *      Error / Internal Error.
 *   3) الدفعة: 11 تست = POST واحد + GET واحد، وأكتر من 20 بيتقسّموا.
 *   4) التستات المخفية مقفولة افتراضيًا، ومفيش أي طلب خارجي لو المحرك مقفول.
 *   5) الميزانية: النداء الزيادة مايتعملش خالص.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { runOnJudge0, pickLanguageId, resetLanguageCache } from '../src/judge/judge0.js';
import { planBackends, judge0Allowed, createCallBudget } from '../src/judge/policy.js';
import { judgeSubmission, judge0AllowedFor, judge0Enabled, executePlan } from '../src/judge/index.js';
import { config } from '../src/config.js';

const LANGUAGES_RESPONSE = [
  { id: 71, name: 'Python (3.8.1)' },
  { id: 100, name: 'Python (3.12.5)' },
  { id: 109, name: 'Python (3.13.2)' },
  { id: 54, name: 'C++ (GCC 9.2.0)' },
  { id: 105, name: 'C++ (GCC 14.1.0)' },
  { id: 62, name: 'Java (OpenJDK 13.0.1)' },
  { id: 91, name: 'Java (JDK 17.0.6)' },
  { id: 63, name: 'JavaScript (Node.js 12.14.0)' },
];

const job = (overrides = {}) => ({
  language: 'python',
  code: 'a,b=map(int,input().split())\nprint(a+b)\n',
  tests: [{ input: '5 6\n', expected_output: '11\n', is_sample: true }],
  time_limit_ms: 2000,
  memory_limit_mb: 256,
  ...overrides,
});

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** ستَب لـ fetch: بيرد على /languages، وعلى دفعة الـ submissions بالترتيب. */
function stubJudge0({ rows = [], createStatus = 200 } = {}) {
  const realFetch = globalThis.fetch;
  const calls = [];
  let batchIndex = 0;
  globalThis.fetch = async (url, opts = {}) => {
    const href = String(url);
    calls.push({ url: href, method: opts.method ?? 'GET', body: opts.body ? JSON.parse(opts.body) : null });
    if (href.endsWith('/languages')) return json(LANGUAGES_RESPONSE);
    if (href.includes('/submissions/batch') && (opts.method ?? 'GET') === 'POST') {
      if (createStatus !== 200) return json({ error: 'nope' }, createStatus);
      const sent = JSON.parse(opts.body).submissions;
      const tokens = sent.map((_, i) => ({ token: `tok-${batchIndex}-${i}` }));
      batchIndex += 1;
      return json(tokens);
    }
    if (href.includes('/submissions/batch')) {
      return json({ submissions: rows });
    }
    throw new Error(`طلب غير متوقع في الاختبار: ${href}`);
  };
  return {
    calls,
    restore() {
      globalThis.fetch = realFetch;
    },
  };
}

test('planBackends: judge0 مفيش إلا بتفعيل صريح', () => {
  assert.deepEqual(planBackends({ backend: 'judge0' }), ['judge0']);
  for (const backend of ['auto', 'docker']) {
    for (const dockerHealthy of [true, false]) {
      const order = planBackends({ backend, dockerHealthy });
      assert.equal(order.includes('judge0'), false, `خطة غير آمنة: ${backend}/${dockerHealthy} → ${order}`);
    }
  }
  assert.deepEqual(planBackends({ backend: 'docker', judge0Fallback: true }), ['docker', 'judge0']);
  assert.deepEqual(planBackends({ backend: 'auto', judge0Fallback: true, dockerHealthy: false }), [
    'judge0',
    'docker',
  ]);
});

test('judge0Allowed: التستات المخفية مش بتعدي إلا بمفتاح صريح', () => {
  assert.equal(judge0Allowed({ enabled: false, hasHiddenTests: false }), false);
  assert.equal(judge0Allowed({ enabled: true, hasHiddenTests: true }), false);
  assert.equal(judge0Allowed({ enabled: true, hasHiddenTests: false }), true);
  assert.equal(judge0Allowed({ enabled: true, hasHiddenTests: true, allowHiddenTests: true }), true);
});

test('الافتراضي في الكود: Judge0 مقفول، وأي job مرفوض', () => {
  assert.equal(config.JUDGE_BACKEND, 'auto');
  assert.equal(config.JUDGE0_ALLOW_HIDDEN_TESTS, false);
  assert.equal(judge0Enabled, false);
  assert.equal(judge0AllowedFor(job()), false);
  assert.equal(judge0AllowedFor(job({ tests: [{ is_sample: false }] })), false);
});

test('ربط اللغة: بيختار أحدث نسخة من قايمة الخدمة نفسها', async () => {
  const stub = stubJudge0();
  try {
    assert.equal(await pickLanguageId('python'), 109);
    assert.equal(await pickLanguageId('cpp'), 105);
    assert.equal(await pickLanguageId('java'), 91);
  } finally {
    stub.restore();
  }
});

test('لغة مش متسطّبة على الخدمة = خطأ واضح، مش جواب غلط', async () => {
  const realFetch = globalThis.fetch;
  resetLanguageCache();
  globalThis.fetch = async () => json([{ id: 71, name: 'Python (3.8.1)' }]);
  try {
    await assert.rejects(
      () => pickLanguageId('cpp'),
      (err) => err.code === 'judge0_language_unavailable',
    );
  } finally {
    globalThis.fetch = realFetch;
    resetLanguageCache();
  }
});

test('الخرائط: Accepted / Wrong Answer / TLE / Runtime Error', async () => {
  const stub = stubJudge0({
    rows: [
      { token: 'a', status: { id: 3 }, stdout: '11\n', time: '0.012', memory: 4096 },
      { token: 'b', status: { id: 3 }, stdout: '12\n', time: '0.010', memory: 4000 },
      { token: 'c', status: { id: 5 }, stdout: null, time: '2.001', memory: 4200 },
      { token: 'd', status: { id: 11 }, stdout: '', stderr: 'SIGSEGV', time: '0.004', memory: 3900 },
    ],
  });
  try {
    const result = await runOnJudge0(
      job({
        tests: [
          { input: '5 6\n', expected_output: '11\n', is_sample: true },
          { input: '6 6\n', expected_output: '11\n', is_sample: true },
          { input: '1 1\n', expected_output: '2\n', is_sample: false },
          { input: '2 2\n', expected_output: '4\n', is_sample: false },
        ],
      }),
    );
    assert.equal(result.backend, 'judge0');
    assert.equal(result.status, 'ok');
    assert.deepEqual(
      result.tests.map((t) => t.status),
      ['pass', 'wrong_answer', 'time_limit', 'runtime_error'],
    );
    assert.equal(result.tests[0].time_ms, 12);
    assert.equal(result.tests[0].memory_kb, 4096);
    // العينة بس اللي بيتحط لها معاينة؛ التست المخفي عمره ما بيرجع
    assert.equal(result.tests[1].actual_preview, '12\n');
    assert.equal(result.tests[2].actual_preview, undefined);
  } finally {
    stub.restore();
  }
});

test('خطأ كومبايل = compilation_error مرة واحدة، من غير تستات', async () => {
  const stub = stubJudge0({
    rows: [
      { token: 'a', status: { id: 6 }, compile_output: "main.cpp:2:13: error: invalid use of 'this'" },
      { token: 'b', status: { id: 6 }, compile_output: 'same' },
    ],
  });
  try {
    const result = await runOnJudge0(
      job({ language: 'cpp', tests: [{ input: '', expected_output: '', is_sample: true }, { input: '1', expected_output: '1' }] }),
    );
    assert.equal(result.status, 'compilation_error');
    assert.deepEqual(result.tests, []);
    assert.match(result.compile_output, /error/);
  } finally {
    stub.restore();
  }
});

test('الدفعة: 11 تست = POST واحد + GET واحد، وأكتر من 20 بيتقسّموا', async () => {
  const many = Array.from({ length: 25 }, (_, i) => ({ input: `${i}\n`, expected_output: '0\n', is_sample: false }));
  const stub = stubJudge0({
    rows: Array.from({ length: 20 }, (_, i) => ({ token: `t${i}`, status: { id: 3 }, stdout: '0\n', time: '0.01', memory: 1024 })),
  });
  try {
    // 25 تست: الدفعة الأولى 20، والتانية 5.
    const result = await runOnJudge0(job({ tests: many }));
    assert.equal(result.tests.length, 25);
    const creates = stub.calls.filter((c) => c.method === 'POST');
    assert.equal(creates.length, 2, 'المفروض دفعتين: 20 + 5');
    assert.equal(creates[0].body.submissions.length, 20);
    assert.equal(creates[1].body.submissions.length, 5);
    assert.equal(creates[0].body.submissions[0].memory_limit, 256 * 1024);
    assert.equal(creates[0].body.submissions[0].cpu_time_limit, 2);
  } finally {
    stub.restore();
  }
});

test('11 تست = POST واحد + GET واحد', async () => {
  const tests = Array.from({ length: 11 }, () => ({ input: '1 2\n', expected_output: '3\n', is_sample: false }));
  const stub = stubJudge0({
    rows: Array.from({ length: 11 }, (_, i) => ({ token: `t${i}`, status: { id: 3 }, stdout: '3\n', time: '0.01', memory: 2048 })),
  });
  try {
    const result = await runOnJudge0(job({ tests }));
    assert.equal(result.tests.length, 11);
    assert.equal(stub.calls.filter((c) => c.method === 'POST').length, 1);
    assert.equal(stub.calls.filter((c) => c.method === 'GET' && c.url.includes('/submissions/batch')).length, 1);
  } finally {
    stub.restore();
  }
});

test('rate limit (429) = خطأ تصحيح، مش نتيجة', async () => {
  const stub = stubJudge0({ createStatus: 429 });
  try {
    await assert.rejects(() => runOnJudge0(job()), (err) => err.code === 'judge0_rate_limited');
  } finally {
    stub.restore();
  }
});

test('محرك Judge0 مقفول: judgeSubmission ما بتبعتش أي طلب خارجي', async () => {
  const realFetch = globalThis.fetch;
  const seen = [];
  globalThis.fetch = async (url) => {
    seen.push(String(url));
    return new Response('', { status: 503 });
  };
  try {
    await assert.rejects(() => judgeSubmission(job()));
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.deepEqual(seen.filter((u) => /judge0|ce\.judge0\.com/.test(u)), []);
});

test('ميزانية Judge0: النداء الزيادة مايتعملش', async () => {
  const spent = createCallBudget({ maxCalls: 1, windowMs: 60000 });
  spent.tryConsume();
  const hits = [];
  await assert.rejects(
    () =>
      executePlan(['judge0'], job(), {
        judge0Budget: spent,
        runJudge0: async () => {
          hits.push('called');
          return { backend: 'judge0', status: 'ok', tests: [] };
        },
        onBudgetExhausted: (info) => hits.push(info.backend),
      }),
    (err) => err.code === 'judge0_budget_exhausted',
  );
  assert.deepEqual(hits, ['judge0'], 'المفروض النداء مايتعملش خالص بعد ما الميزانية تخلص');
});
