/**
 * حدود الاستخدام (Rate limiting) — البند 4 في دليل الأمان.
 *
 *   • التسليم: 10 طلبات في الدقيقة لكل مستخدم (من config).
 *   • الدخول: 5 محاولات فاشلة لكل (إيميل + IP) وبعدها قفل مؤقت.
 *   • حد عام لكل IP على كل الـ API.
 *
 * القيود دي في الذاكرة (in-memory) — يعني بتشتغل بدقة على نسخة واحدة من
 * السيرفر. لو شغّلنا أكتر من نسخة (Vercel serverless مثلًا) كل نسخة بتحسب
 * لوحدها، والقفل الحقيقي ساعتها لازم يكون في Redis أو جدول في الداتابيز.
 * ده مكتوب صريح في docs/security.md تحت "حدود معروفة".
 */
import rateLimit from 'express-rate-limit';
import { config, isProd } from '../config.js';
import { tooMany } from './errors.js';
import { log, securityEvent } from './logger.js';
import { clientIp } from './sanitize.js';

function handlerFactory(name) {
  return (req, res, next, options) => {
    log.warn('ratelimit.blocked', {
      request_id: req.id,
      limiter: name,
      user_id: req.user?.id,
      ip: clientIp(req),
      path: req.path,
    });
    securityEvent('ratelimit.exceeded', { limiter: name, user_id: req.user?.id, ip: clientIp(req) });
    next(tooMany('عدد الطلبات كتير، استنى شوية وجرّب تاني', { retry_after_ms: options.windowMs }));
  };
}

const shared = {
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  // في الاختبارات بنطفي العدّاد عشان الاختبارات متتصادمش مع بعضها
  skip: () => config.NODE_ENV === 'test',
};

/** حد التسليم: لكل مستخدم مسجّل (والـ IP لو مش مسجّل). */
export const submissionLimiter = rateLimit({
  ...shared,
  windowMs: config.SUBMISSION_RATE_WINDOW_MS,
  limit: config.SUBMISSION_RATE_LIMIT,
  keyGenerator: (req) => (req.user ? `u:${req.user.id}` : `ip:${clientIp(req)}`),
  handler: handlerFactory('submissions'),
});

/** حد الدخول على مستوى الـ IP — طبقة أولى ضد التخمين الموزّع. */
export const loginIpLimiter = rateLimit({
  ...shared,
  windowMs: config.LOGIN_WINDOW_MS,
  limit: config.LOGIN_MAX_ATTEMPTS * 4,
  keyGenerator: (req) => `login:${clientIp(req)}`,
  handler: handlerFactory('login-ip'),
});

/** حد عام لكل الـ API — ضد الغرق (DoS) البسيط. */
export const globalLimiter = rateLimit({
  ...shared,
  windowMs: config.GLOBAL_RATE_WINDOW_MS,
  limit: config.GLOBAL_RATE_LIMIT,
  keyGenerator: (req) => (req.user ? `u:${req.user.id}` : `ip:${clientIp(req)}`),
  handler: handlerFactory('global'),
});

/**
 * قفل الحساب بعد محاولات دخول فاشلة.
 * المفتاح = إيميل + IP، عشان محاولات المهاجم ما تقفلش حساب الضحية الحقيقي
 * (قفل بالإيميل بس = حرمان خدمة سهل جدًا لأي حد يعرف إيميلك).
 */
export class LoginThrottle {
  constructor({
    maxAttempts = config.LOGIN_MAX_ATTEMPTS,
    windowMs = config.LOGIN_WINDOW_MS,
    lockoutMs = config.LOGIN_LOCKOUT_MS,
    now = () => Date.now(),
  } = {}) {
    this.maxAttempts = maxAttempts;
    this.windowMs = windowMs;
    this.lockoutMs = lockoutMs;
    this.now = now;
    this.entries = new Map();
  }

  key(email, ip) {
    return `${String(email).toLowerCase()}|${ip}`;
  }

  /** {locked: boolean, retryAfterMs: number} */
  check(email, ip) {
    const entry = this.entries.get(this.key(email, ip));
    if (!entry) return { locked: false, retryAfterMs: 0 };
    if (entry.lockedUntil && entry.lockedUntil > this.now()) {
      return { locked: true, retryAfterMs: entry.lockedUntil - this.now() };
    }
    return { locked: false, retryAfterMs: 0 };
  }

  fail(email, ip) {
    const k = this.key(email, ip);
    const t = this.now();
    const entry = this.entries.get(k) ?? { attempts: [], lockedUntil: 0 };
    entry.attempts = entry.attempts.filter((ts) => t - ts < this.windowMs);
    entry.attempts.push(t);
    if (entry.attempts.length >= this.maxAttempts) {
      entry.lockedUntil = t + this.lockoutMs;
      entry.attempts = [];
    }
    this.entries.set(k, entry);
    return this.check(email, ip);
  }

  reset(email, ip) {
    this.entries.delete(this.key(email, ip));
  }

  /** تنظيف دوري عشان الـ Map ما تكبرش من غير حدود. */
  sweep() {
    const t = this.now();
    for (const [k, e] of this.entries) {
      const stale = e.attempts.every((ts) => t - ts > this.windowMs);
      if (stale && (!e.lockedUntil || e.lockedUntil < t)) this.entries.delete(k);
    }
  }
}

export const loginThrottle = new LoginThrottle();
if (!isProd || true) {
  // كل 10 دقايق نشيل المدخلات القديمة
  const timer = setInterval(() => loginThrottle.sweep(), 10 * 60 * 1000);
  timer.unref?.();
}
