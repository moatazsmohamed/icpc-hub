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

  let lastError;
  for (const backend of order) {
    try {
      const result = backend === 'docker' ? await runOnJudgeService(job) : await runOnPiston(job);
      if (backend !== order[0]) log.warn('judge.fallback_used', { backend, first_choice: order[0] });
      return result;
    } catch (err) {
      lastError = err;
      log.error('judge.backend_failed', { backend, error: String(err?.message ?? err) });
      healthCache = { at: 0, ok: false }; // المرة الجاية نعيد الفحص
    }
  }
  throw lastError ?? new Error('مفيش محرك تصحيح متاح');
}
