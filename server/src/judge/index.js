/**
 * الموزّع: أي محرك تصحيح نستخدم؟
 *
 *   docker  → الـ judge service على الـ VPS (الأساسي، الإعدادات الأمنية الكاملة)
 *   piston  → fallback مجاني لو الـ VPS مش متاح
 *
 * الترتيب بيتحدد من JUDGE_BACKEND. في وضع auto بنجرّب الـ service، ولو
 * فشل (شبكة/توكن/كونتينر) بنروح لـ Piston لو JUDGE_FALLBACK_TO_PISTON=1.
 */
import { config } from '../config.js';
import { log } from '../lib/logger.js';
import { runOnJudgeService, judgeServiceHealthy } from './judgeService.js';
import { runOnPiston } from './piston.js';

let healthCache = { at: 0, ok: false };
const HEALTH_TTL_MS = 30 * 1000;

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
  if (hasHiddenTests(job) && !config.PISTON_ALLOW_HIDDEN_TESTS) return false;
  return config.JUDGE_BACKEND === 'piston' || config.JUDGE_FALLBACK_TO_PISTON;
}

export async function judgeSubmission(job) {
  const order = [];
  if (config.JUDGE_BACKEND === 'docker') {
    order.push('docker');
    if (config.JUDGE_FALLBACK_TO_PISTON) order.push('piston');
  } else if (config.JUDGE_BACKEND === 'piston') {
    order.push('piston');
  } else {
    const health = await judgeBackendStatus();
    order.push(health.ok ? 'docker' : 'piston');
    if (config.JUDGE_FALLBACK_TO_PISTON) order.push(health.ok ? 'piston' : 'docker');
  }

  // التستات المخفية مش بتعدي لـ Piston مهما كانت الإعدادات (إلا بمفتاح
  // PISTON_ALLOW_HIDDEN_TESTS الصريح).
  const usable = order.filter((backend) => backend !== 'piston' || pistonAllowedFor(job));
  if (!usable.length) {
    const blocked = new Error('Piston مقفول على التستات المخفية — التصحيح على الـ VPS بس');
    blocked.code = 'piston_blocked';
    log.error('judge.piston_blocked', { tests: job.tests?.length ?? 0 });
    throw blocked;
  }

  let lastError;
  for (const backend of usable) {
    try {
      const result = backend === 'docker' ? await runOnJudgeService(job) : await runOnPiston(job);
      if (backend !== usable[0]) log.warn('judge.fallback_used', { backend, first_choice: usable[0] });
      return result;
    } catch (err) {
      lastError = err;
      log.error('judge.backend_failed', { backend, error: String(err?.message ?? err) });
      healthCache = { at: 0, ok: false }; // المرة الجاية نعيد الفحص
    }
  }
  throw lastError ?? new Error('مفيش محرك تصحيح متاح');
}
