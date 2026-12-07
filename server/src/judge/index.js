/**
 * الموزّع: أي محرك تصحيح نستخدم؟
 *
 *   docker  → الـ judge service على الـ VPS (الأساسي، الإعدادات الأمنية الكاملة)
 *   piston  → خدمة عامة (emkc.org) — مقفولة افتراضيًا، وبتتفتح بإعداد صريح بس
 *
 * الترتيب بيتحدد من JUDGE_BACKEND، ومن JUDGE_FALLBACK_TO_PISTON. القاعدة
 * الأمنية: طول ما الـ fallback مقفول، مفيش أي كود طالب أو تست بيتبعت لخدمة
 * برّه — فشل الـ judge service بيبقى judge_error واضح (شوف judge/policy.js).
 *
 * ولما يتفتح: كل استخدام بيتسجل (judge.piston_enabled عند التحميل،
 * judge.fallback_used لكل مرة) ومحدود بميزانية عدد نداءات في نافذة وقت.
 */
import { config } from '../config.js';
import { log } from '../lib/logger.js';
import { runOnJudgeService, judgeServiceHealthy } from './judgeService.js';
import { runOnPiston } from './piston.js';
import { planBackends, createPistonBudget, pistonAllowed } from './policy.js';

let healthCache = { at: 0, ok: false };
const HEALTH_TTL_MS = 30 * 1000;

const pistonBudget = createPistonBudget({
  maxCalls: config.PISTON_MAX_CALLS,
  windowMs: config.PISTON_WINDOW_MS,
});

/** Piston مفعّل صريح من الإعدادات؟ (مش افتراضي في أي وضع) */
export const pistonEnabled = config.JUDGE_BACKEND === 'piston' || config.JUDGE_FALLBACK_TO_PISTON;

if (pistonEnabled) {
  // بيتسجل مرة عند التحميل: أي حد يقرا اللوج يعرف إن كود الطالب ممكن يطلع لخدمة
  // عامة، وإيه حدودها.
  log.warn('judge.piston_enabled', {
    judge_backend: config.JUDGE_BACKEND,
    hidden_tests_allowed: config.PISTON_ALLOW_HIDDEN_TESTS,
    budget_calls: config.PISTON_MAX_CALLS,
    budget_window_ms: config.PISTON_WINDOW_MS,
  });
}

/** حالة ميزانية Piston — بتتعرّض في /healthz للأدمن. */
export function pistonBudgetStatus() {
  return {
    enabled: pistonEnabled,
    budget_calls: pistonBudget.limit,
    budget_window_ms: pistonBudget.windowMs,
    budget_left: pistonBudget.remaining(),
  };
}

export async function judgeBackendStatus() {
  const now = Date.now();
  if (now - healthCache.at < HEALTH_TTL_MS) return healthCache;
  const ok = await judgeServiceHealthy();
  healthCache = { at: now, ok };
  return healthCache;
}

export function hasHiddenTests(job) {
  const tests = Array.isArray(job?.tests) ? job.tests : [];
  return tests.some((t) => t.is_sample !== true);
}

/**
 * Piston مسموح؟ شرطين:
 *   1) الـ admin فعّله (JUDGE_BACKEND=piston أو JUDGE_FALLBACK_TO_PISTON=1)،
 *   2) ومفيش تستات مخفية في الـ job — أو الـ admin فتح
 *      PISTON_ALLOW_HIDDEN_TESTS صريح.
 * السبب: Piston خدمة عامة (emkc.org)؛ أي حاجة بتوصلها مش تحت سيطرتنا،
 * والتستات المخفية هي أسئلة المسابقة نفسها.
 */
export function pistonAllowedFor(job) {
  return pistonAllowed({
    enabled: pistonEnabled,
    hasHiddenTests: hasHiddenTests(job),
    allowHiddenTests: config.PISTON_ALLOW_HIDDEN_TESTS,
  });
}

/**
 * تنفيذ قايمة المحركات بالترتيب. الميزانية والتسجيل هنا، والمحركات نفسها
 * بتتمرر كـ deps عشان تتختبر من غير شبكة.
 */
export async function executePlan(usable, job, deps = {}) {
  const {
    budget = pistonBudget,
    runDocker = runOnJudgeService,
    runPiston = runOnPiston,
    onFallback = (info) => log.warn('judge.fallback_used', info),
    onBudgetExhausted = (info) => log.warn('judge.piston_budget_exhausted', info),
  } = deps;

  let lastError;
  for (const backend of usable) {
    if (backend === 'piston' && !budget.tryConsume()) {
      // الميزانية خلصت: مش بنبعت حاجة برّه، وبنكمّل على الـ docker لو موجود.
      onBudgetExhausted({ budget_calls: budget.limit, budget_window_ms: budget.windowMs });
      lastError ??= Object.assign(new Error('ميزانية Piston خلصت'), {
        code: 'piston_budget_exhausted',
      });
      continue;
    }

    try {
      const result = backend === 'docker' ? await runDocker(job) : await runPiston(job);
      if (backend !== usable[0]) {
        onFallback({
          backend,
          first_choice: usable[0],
          tests: job.tests?.length ?? 0,
          piston_budget_left: budget.remaining(),
        });
      }
      return result;
    } catch (err) {
      lastError = err;
      log.error('judge.backend_failed', { backend, error: String(err?.message ?? err) });
      healthCache = { at: 0, ok: false }; // المرة الجاية نعيد الفحص
    }
  }
  throw lastError ?? new Error('مفيش محرك تصحيح متاح');
}

export async function judgeSubmission(job) {
  if (config.JUDGE_BACKEND === 'none') {
    // السيرفر ده متظبط من غير محرك تصحيح (نشر أولي مثلًا). مش عطل: رسالة
    // واضحة للطالب بدل internal_error.
    const off = new Error('التصحيح مش متفعل على السيرفر ده لسه');
    off.code = 'judge_disabled';
    throw off;
  }
  const health = config.JUDGE_BACKEND === 'auto' ? await judgeBackendStatus() : { ok: false };
  const order = planBackends({
    backend: config.JUDGE_BACKEND,
    fallbackEnabled: config.JUDGE_FALLBACK_TO_PISTON,
    dockerHealthy: health.ok,
  });

  // التستات المخفية مش بتعدي لـ Piston مهما كانت الإعدادات (إلا بمفتاح
  // PISTON_ALLOW_HIDDEN_TESTS الصريح).
  const usable = order.filter((backend) => backend !== 'piston' || pistonAllowedFor(job));
  if (!usable.length) {
    const blocked = new Error(
      order.length
        ? 'Piston مقفول على التستات المخفية — التصحيح على الـ VPS بس'
        : 'مفيش محرك تصحيح متاح: الـ judge service مش شغال و Piston مقفول (JUDGE_FALLBACK_TO_PISTON=0)',
    );
    blocked.code = order.length ? 'piston_blocked' : 'judge_unavailable';
    log.error('judge.no_backend', {
      reason: blocked.code,
      tests: job.tests?.length ?? 0,
      judge_backend: config.JUDGE_BACKEND,
    });
    throw blocked;
  }

  return executePlan(usable, job);
}
