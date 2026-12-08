/**
 * اختبارات سياسة الـ fallback لـ Piston.
 *
 * اللي بنثبته هنا:
 *   1) الافتراضي مقفول — `planBackends` عمرها ما بترجّع 'piston'.
 *   2) `judgeSubmission` بالإعدادات الافتراضية ما بتبعتش أي طلب لخدمة برّه،
 *      حتى لو الـ judge service واقع أو بيرجّع خطأ.
 *   3) لما يتفتح صريح: الاستخدام مسجّل ومحدود بميزانية.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { planBackends, pistonAllowed, createPistonBudget } from '../src/judge/policy.js';
import { judgeSubmission, pistonAllowedFor, pistonEnabled, executePlan } from '../src/judge/index.js';
import { config } from '../src/config.js';

const job = (overrides = {}) => ({
  language: 'python',
  code: 'print(1)\n',
  tests: [{ input: '', expected_output: '1\n', is_sample: true }],
  time_limit_ms: 2000,
  memory_limit_mb: 64,
  ...overrides,
});

// أي عنوان خارجي = خدمة برّه. الـ judge service المحلي مش داخل في الفلتر ده.
const isExternal = (url) => /emkc\.org|piston/i.test(String(url));

function stubFetch(handler) {
  const realFetch = globalThis.fetch;
  const seen = [];
  globalThis.fetch = async (url, opts) => {
    seen.push(String(url));
    return handler(String(url), opts);
  };
  return {
    seen,
    restore() {
      globalThis.fetch = realFetch;
    },
  };
}

test('الافتراضي: Piston مقفول مش مفعّل', () => {
  assert.equal(config.JUDGE_FALLBACK_TO_PISTON, false, 'الافتراضي لازم يكون مقفول');
  assert.equal(pistonEnabled, false);
});

test('planBackends ما بترجّعش piston خالص طول ما الـ fallback مقفول', () => {
  for (const backend of ['auto', 'docker']) {
    for (const dockerHealthy of [true, false]) {
      const order = planBackends({ backend, fallbackEnabled: false, dockerHealthy });
      assert.equal(order.includes('piston'), false, `خطة غير آمنة: ${backend}/${dockerHealthy} → ${order}`);
    }
  }
});

test('planBackends بتستخدم piston بس لما الـ admin يفعّله', () => {
  assert.deepEqual(planBackends({ backend: 'auto', fallbackEnabled: true, dockerHealthy: false }), [
    'piston',
    'docker',
  ]);
  assert.deepEqual(planBackends({ backend: 'auto', fallbackEnabled: true, dockerHealthy: true }), [
    'docker',
    'piston',
  ]);
  assert.deepEqual(planBackends({ backend: 'piston', fallbackEnabled: false, dockerHealthy: true }), [
    'piston',
  ]);
});

test('pistonAllowed: التستات المخفية مش بتعدي إلا بمفتاح صريح', () => {
  assert.equal(pistonAllowed({ enabled: false, hasHiddenTests: false }), false);
  assert.equal(pistonAllowed({ enabled: true, hasHiddenTests: true }), false);
  assert.equal(pistonAllowed({ enabled: true, hasHiddenTests: false }), true);
  assert.equal(pistonAllowed({ enabled: true, hasHiddenTests: true, allowHiddenTests: true }), true);
  // في الاختبار الافتراضي Piston مقفول، فأي job مرفوض
  assert.equal(pistonAllowedFor(job()), false);
  assert.equal(pistonAllowedFor(job({ tests: [{ is_sample: false }] })), false);
});

test('الـ judge واقع والـ fallback مقفول: مفيش أي طلب خارجي', async () => {
  const stub = stubFetch(() => new Response('', { status: 503 }));
  try {
    await assert.rejects(() => judgeSubmission(job()), (err) => {
      assert.ok(err instanceof Error);
      return true;
    });
  } finally {
    stub.restore();
  }
  assert.deepEqual(stub.seen.filter(isExternal), [], `فيه طلبات خارجية: ${stub.seen.join(', ')}`);
  assert.ok(stub.seen.length > 0, 'المفروض كان فيه محاولة على الـ judge service المحلي');
});

test('الـ judge بيرجّع خطأ داخلي: مفيش أي طلب خارجي برضه', async () => {
  const stub = stubFetch((url) => {
    if (url.includes('/healthz')) {
      return new Response(JSON.stringify({ ok: true, docker: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ code: 'judge_integrity' }), { status: 500 });
  });
  try {
    await assert.rejects(() => judgeSubmission(job()));
  } finally {
    stub.restore();
  }
  assert.deepEqual(stub.seen.filter(isExternal), [], `فيه طلبات خارجية: ${stub.seen.join(', ')}`);
});

test('ميزانية Piston: النداء الزيادة مايتعملش، وبعد النافذة بترجع', () => {
  const budget = createPistonBudget({ maxCalls: 2, windowMs: 1000 });
  assert.equal(budget.tryConsume(0), true);
  assert.equal(budget.tryConsume(10), true);
  assert.equal(budget.tryConsume(20), false);
  assert.equal(budget.remaining(20), 0);
  assert.equal(budget.tryConsume(1000), true, 'بعد ما النافذة تعدي لازم ترجع');
});

test('لما الـ fallback يشتغل: بيتسجل، وميزانية خلصت = مفيش نداء خارجي', async () => {
  const fallbacks = [];
  const budgetHits = [];
  const result = await executePlan(['docker', 'piston'], job(), {
    budget: createPistonBudget({ maxCalls: 5, windowMs: 60000 }),
    runDocker: async () => {
      throw new Error('docker وقع');
    },
    runPiston: async () => ({ backend: 'piston', status: 'ok', tests: [] }),
    onFallback: (info) => fallbacks.push(info),
  });
  assert.equal(result.backend, 'piston');
  assert.equal(fallbacks.length, 1, 'الـ fallback لازم يتسجل في اللوج');
  assert.equal(fallbacks[0].backend, 'piston');
  assert.equal(fallbacks[0].first_choice, 'docker');

  const spent = createPistonBudget({ maxCalls: 1, windowMs: 60000 });
  spent.tryConsume();
  await assert.rejects(
    () =>
      executePlan(['piston'], job(), {
        budget: spent,
        runPiston: async () => {
          budgetHits.push('called');
          return { backend: 'piston' };
        },
        onBudgetExhausted: (info) => budgetHits.push(info.budget_calls),
      }),
    (err) => err.code === 'piston_budget_exhausted',
  );
  assert.deepEqual(budgetHits, [1], 'المفروض النداء مايتعملش خالص بعد ما الميزانية تخلص');
});
