/**
 * حدود الاستخدام (Rate limiting) — البند 4 في دليل الأمان.
 *
 *   • التسليم: 10 طلبات في الدقيقة لكل مستخدم (من config).
 *   • الدخول: 5 محاولات فاشلة لكل (إيميل + IP) وبعدها قفل مؤقت.
 *   • حد عام لكل IP على كل الـ API.
 *   • التجديد (refresh): لكل IP، عشان مايتضربش بلا حد.
 *
 * القيود دي في الذاكرة (in-memory) — يعني بتشتغل بدقة على نسخة واحدة من
 * السيرفر. لو شغّلنا أكتر من نسخة (Vercel serverless مثلًا) كل نسخة بتحسب
 * لوحدها، والقفل الحقيقي ساعتها لازم يكون في Redis أو جدول في الداتابيز.
 * ده مكتوب صريح في docs/security.md تحت "حدود معروفة".
 */
import rateLimit from 'express-rate-limit';
import { config } from '../config.js';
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

/** حد التسجيل — لكل IP. من غير حد، أي حد يعمل حسابات بالجملة. */
export const registerLimiter = rateLimit({
  ...shared,
  windowMs: config.REGISTER_RATE_WINDOW_MS,
  limit: config.REGISTER_RATE_LIMIT,
  keyGenerator: (req) => `register:${clientIp(req)}`,
  handler: handlerFactory('register'),
});

/** حد التجديد (/api/auth/refresh) — لكل IP. الطلب ده من غير توكن، فمن غيره أي حد يقدر يضربه بلا سقف. */
export const refreshLimiter = rateLimit({
  ...shared,
  windowMs: config.REFRESH_RATE_WINDOW_MS,
  limit: config.REFRESH_RATE_LIMIT,
  keyGenerator: (req) => `refresh:${clientIp(req)}`,
  handler: handlerFactory('refresh'),
});

/**
 * حد عام لكل الـ API — ضد الغرق (DoS) البسيط.
 * بيتركّب قبل optionalAuth في app.js، فـ req.user لسه مش متحدد هنا:
 * المفتاح IP بس. (لو الترتيب اتغيّر، لازم المفتاح يتحدّث معاه.)
 */
export const globalLimiter = rateLimit({
  ...shared,
  windowMs: config.GLOBAL_RATE_WINDOW_MS,
  limit: config.GLOBAL_RATE_LIMIT,
  keyGenerator: (req) => `ip:${clientIp(req)}`,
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

/**
 * عدّاد تاني على الإيميل لوحده، مستقل عن الـ IP.
 *
 * ليه؟ قفل (إيميل + IP) بيمسك المهاجم اللي بيضرب من IP واحد. اللي بيوزّع
 * المحاولات على IPs (proxies/botnet) كان بياخد 5 محاولات من كل IP ومايتقفلش
 * أبدًا. العدّاد ده بيمشي على الإيميل نفسه:
 *   • بعد softLimit فشل: تأخير تدريجي (250ms ثم بيتضاعف لحد maxDelayMs)
 *     — بيبطّأ التخمين من غير ما يقفل حساب الضحية نهائيًا.
 *   • بعد hardLimit فشل في نفس النافذة: قفل مؤقت (429) — النافذة بتتصفّر.
 * القفل هنا أوسع من الأول، فبنستخدمه بعد حد أعلى بكتير (25 مش 5).
 */
export class EmailThrottle {
  constructor({
    softLimit = config.LOGIN_EMAIL_SOFT_LIMIT,
    hardLimit = config.LOGIN_EMAIL_HARD_LIMIT,
    windowMs = config.LOGIN_WINDOW_MS,
    lockoutMs = config.LOGIN_LOCKOUT_MS,
    maxDelayMs = config.LOGIN_EMAIL_MAX_DELAY_MS,
    baseDelayMs = 250,
    now = () => Date.now(),
  } = {}) {
    this.softLimit = softLimit;
    this.hardLimit = hardLimit;
    this.windowMs = windowMs;
    this.lockoutMs = lockoutMs;
    this.maxDelayMs = maxDelayMs;
    this.baseDelayMs = baseDelayMs;
    this.now = now;
    this.entries = new Map();
  }

  key(email) {
    return String(email || '').trim().toLowerCase();
  }

  /** {blocked, retryAfterMs, delayMs} — delayMs بيتنفّذ قبل محاولة الدخول. */
  check(email) {
    const entry = this.entries.get(this.key(email));
    if (!entry) return { blocked: false, retryAfterMs: 0, delayMs: 0 };
    const t = this.now();
    if (entry.blockedUntil && entry.blockedUntil > t) {
      return { blocked: true, retryAfterMs: entry.blockedUntil - t, delayMs: 0 };
    }
    const attempts = entry.attempts.filter((ts) => t - ts < this.windowMs);
    if (attempts.length < this.softLimit) return { blocked: false, retryAfterMs: 0, delayMs: 0 };
    const over = attempts.length - this.softLimit;
    const delayMs = Math.min(this.maxDelayMs, this.baseDelayMs * 2 ** over);
    return { blocked: false, retryAfterMs: 0, delayMs };
  }

  fail(email) {
    const k = this.key(email);
    const t = this.now();
    const entry = this.entries.get(k) ?? { attempts: [], blockedUntil: 0 };
    entry.attempts = entry.attempts.filter((ts) => t - ts < this.windowMs);
    entry.attempts.push(t);
    if (entry.attempts.length >= this.hardLimit) {
      entry.blockedUntil = t + this.lockoutMs;
      entry.attempts = [];
    }
    this.entries.set(k, entry);
    return this.check(email);
  }

  reset(email) {
    this.entries.delete(this.key(email));
  }

  sweep() {
    const t = this.now();
    for (const [k, e] of this.entries) {
      const stale = e.attempts.every((ts) => t - ts > this.windowMs);
      if (stale && (!e.blockedUntil || e.blockedUntil < t)) this.entries.delete(k);
    }
  }
}

export const loginThrottle = new LoginThrottle();
export const loginEmailThrottle = new EmailThrottle();
// كل 10 دقايق نشيل المدخلات القديمة
const sweepTimer = setInterval(() => {
  loginThrottle.sweep();
  loginEmailThrottle.sweep();
}, 10 * 60 * 1000);
sweepTimer.unref?.();
