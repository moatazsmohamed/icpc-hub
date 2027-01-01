/**
 * حدود الاستخدام (Rate limiting) — البند 4 في دليل الأمان.
 *
 *   • التسليم: 10 طلبات في الدقيقة لكل مستخدم (من config).
 *   • الدخول: 5 محاولات فاشلة لكل (إيميل + IP) وبعدها قفل مؤقت.
 *   • الإيميل لوحده: تأخير متزايد بعد عدد من الفشل، من غير قفل كامل.
 *   • حد عام لكل IP على كل الـ API.
 *   • التجديد (refresh): لكل IP، عشان مايتضربش بلا حد.
 *
 * القيود دي بتتخزن في قاعدة البيانات لما RATE_LIMIT_STORE=db (الافتراضي):
 * جدول rate_limit_hits + دوال rate_limit_hit/peek/clear، وقفل الدخول في
 * login_attempts/login_lockouts. كده العدّاد واحد لكل النسخ على Vercel،
 * ومهاجم مش بياخد حد جديد من كل نسخة. لو الداتابيز وقعت، بيرجع للذاكرة
 * (الحد بيخف، والموقع بيفضل شغال). الاختبارات بتشتغل في الذاكرة دايمًا.
 */
import rateLimit from 'express-rate-limit';
import { config } from '../config.js';
import { tooMany } from './errors.js';
import { log, securityEvent } from './logger.js';
import { clientIp } from './sanitize.js';
import * as durable from './durableStore.js';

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

/**
 * مخزن express-rate-limit على قاعدة البيانات.
 * العقد: init(options) + increment(key) → {totalHits, resetTime}.
 * لو الداتابيز وقعت بيرجّع عدّاد 1 (يعني يعدّي) بدل ما يقفل الموقع.
 */
export class SupabaseStore {
  constructor(bucket) {
    this.bucket = bucket;
    this.windowMs = 60_000;
    this.localKeys = false;
  }

  init(options) {
    this.windowMs = options?.windowMs ?? this.windowMs;
  }

  async increment(key) {
    const result = await durable.hit(this.bucket, key, this.windowMs);
    if (!result) return { totalHits: 1, resetTime: new Date(Date.now() + this.windowMs) };
    return { totalHits: result.hits, resetTime: result.resetAt };
  }

  async decrement() {}

  async resetKey(key) {
    await durable.clear(this.bucket, key);
  }
}

const storeFor = (bucket) => (durable.durableLimitsEnabled() ? new SupabaseStore(bucket) : undefined);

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
  store: storeFor('submissions'),
  keyGenerator: (req) => (req.user ? `u:${req.user.id}` : `ip:${clientIp(req)}`),
  handler: handlerFactory('submissions'),
});

/** حد الدخول على مستوى الـ IP — طبقة أولى ضد التخمين الموزّع. */
// إعادة تصحيح تسليم معلّق: حد أعلى من التسليم نفسه لأنها بتتكرر والطالب
// مستني، وأقل من إنها تبقى وسيلة ضغط على الـ judge.
export const recheckLimiter = rateLimit({
  ...shared,
  windowMs: 60000,
  limit: 20,
  store: storeFor('recheck'),
  keyGenerator: (req) => (req.user ? `u:${req.user.id}` : `ip:${clientIp(req)}`),
  handler: handlerFactory('recheck'),
});

// ٢٠ محاولة/١٥ دقيقة لكل IP كانت بتقفل القاعة: ٤٠ طالب بيدخلوا في نفس اللحظة
// على نفس الـIP العام (واي فاي القاعة) = نصهم 429. القفل الحقيقي ضد التخمين
// هو (إيميل + IP) — LOGIN_MAX_ATTEMPTS محاولات وبعدها قفل — والتأخير التدريجي
// على الإيميل. الطبقة دي بقت ٦٠/١٥ دقيقة لكل IP: لسه بتمنع الغرق، وبتسمح
// بدخول قاعة كاملة مرة واحدة.
export const loginIpLimiter = rateLimit({
  ...shared,
  windowMs: config.LOGIN_WINDOW_MS,
  limit: config.LOGIN_MAX_ATTEMPTS * 12,
  store: storeFor('login-ip'),
  keyGenerator: (req) => `login:${clientIp(req)}`,
  handler: handlerFactory('login-ip'),
});

/** حد التسجيل — لكل IP. من غير حد، أي حد يعمل حسابات بالجملة. */
export const registerLimiter = rateLimit({
  ...shared,
  windowMs: config.REGISTER_RATE_WINDOW_MS,
  limit: config.REGISTER_RATE_LIMIT,
  store: storeFor('register'),
  keyGenerator: (req) => `register:${clientIp(req)}`,
  handler: handlerFactory('register'),
});

/** حد التجديد (/api/auth/refresh) — لكل IP. الطلب ده من غير توكن، فمن غيره أي حد يقدر يضربه بلا سقف. */
export const refreshLimiter = rateLimit({
  ...shared,
  windowMs: config.REFRESH_RATE_WINDOW_MS,
  limit: config.REFRESH_RATE_LIMIT,
  store: storeFor('refresh'),
  keyGenerator: (req) => `refresh:${clientIp(req)}`,
  handler: handlerFactory('refresh'),
});

/** حد المراجعات: 20 مراجعة في الساعة لكل مستخدم — ضد سبام الكتابة على حلول الزملاء. */
export const reviewLimiter = rateLimit({
  ...shared,
  windowMs: 60 * 60 * 1000,
  limit: 20,
  store: storeFor('reviews'),
  keyGenerator: (req) => (req.user ? `u:${req.user.id}` : `ip:${clientIp(req)}`),
  handler: handlerFactory('reviews'),
});

/**
 * حد عمليات الفرق (إنشاء فريق / انضمام / خروج): 15 في الساعة لكل مستخدم.
 * من غير حد، حد يقدر يلف على فرق ويحاول ينضم/يخرج بلا سقف، وكل محاولة
 * بتكتب في قاعدة البيانات.
 */
export const teamActionLimiter = rateLimit({
  ...shared,
  windowMs: 60 * 60 * 1000,
  limit: 15,
  store: storeFor('team-actions'),
  keyGenerator: (req) => (req.user ? `u:${req.user.id}` : `ip:${clientIp(req)}`),
  handler: handlerFactory('team-actions'),
});

/**
 * حد عمليات التحدي المباشر (إنشاء/انضمام/إلغاء/انسحاب): 30 في الساعة لكل
 * مستخدم. من غير حد، حد يقدر يفتح تحديات بالمئات ويغرق قايمة التحديات
 * المفتوحة ويكتب صفوف بلا سقف.
 */
export const duelLimiter = rateLimit({
  ...shared,
  windowMs: 60 * 60 * 1000,
  limit: 30,
  store: storeFor('duels'),
  keyGenerator: (req) => (req.user ? `u:${req.user.id}` : `ip:${clientIp(req)}`),
  handler: handlerFactory('duels'),
});

/**
 * حد عام لكل الـ API — ضد الغرق (DoS) البسيط.
 * بيتركّب قبل optionalAuth في app.js، فـ req.user لسه مش متحدد هنا:
 * المفتاح IP بس. (لو الترتيب اتغيّر، لازم المفتاح يتحدّث معاه.)
 */
const globalOptions = {
  ...shared,
  windowMs: config.GLOBAL_RATE_WINDOW_MS,
  limit: config.GLOBAL_RATE_LIMIT,
  keyGenerator: (req) => `ip:${clientIp(req)}`,
  handler: handlerFactory('global'),
};

// العدّاد في الداتابيز بيدّي حد واحد مشترك بين كل النسخ، بس تكلفته رحلة
// شبكة على **كل** طلب — بما فيهم قراءة عامة زي /api/problems.
const globalDb = rateLimit({ ...globalOptions, store: storeFor('global') });
// العدّاد في الذاكرة مجاني، وحدوده لكل نسخة. كفاية للقراءة العامة: اللي
// بيحمي منها هو كاش الحدود أصلًا، والكتابة/الدخول بيفضلوا على عدّاد الداتابيز.
const globalMemory = rateLimit({ ...globalOptions });

/**
 * الحد العام: قراءة عامة (GET من غير توكن) بتتعد في الذاكرة، وأي حاجة تانية
 * (كتابة، أو طلب فيه توكن) بتتعد في الداتابيز زي الأول.
 */
export function globalLimiter(req, res, next) {
  const publicRead = req.method === 'GET' && !req.headers.authorization;
  return (publicRead ? globalMemory : globalDb)(req, res, next);
}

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
 *   • بعد softLimit فشل: تأخير تدريجي (250ms ثم بيتضاعف لحد maxDelayMs).
 *
 * مفيش قفل كامل على الإيميل هنا: القفل الكامل بيخلّي أي حد يعرف إيميل الضحية
 * يقفل حسابها ويمنعها تدخل حتى بالباسورد الصح. بدله التأخير بيبطّأ التخمين
 * من غير ما يرفض الدخول للمستخدم الحقيقي.
 */
export class EmailThrottle {
  constructor({
    softLimit = config.LOGIN_EMAIL_SOFT_LIMIT,
    windowMs = config.LOGIN_WINDOW_MS,
    maxDelayMs = config.LOGIN_EMAIL_MAX_DELAY_MS,
    baseDelayMs = 250,
    now = () => Date.now(),
  } = {}) {
    this.softLimit = softLimit;
    this.windowMs = windowMs;
    this.maxDelayMs = maxDelayMs;
    this.baseDelayMs = baseDelayMs;
    this.now = now;
    this.entries = new Map();
  }

  key(email) {
    return String(email || '').trim().toLowerCase();
  }

  /** {delayMs} — delayMs بيتنفّذ قبل محاولة الدخول. */
  check(email) {
    const entry = this.entries.get(this.key(email));
    if (!entry) return { delayMs: 0 };
    const t = this.now();
    const attempts = entry.attempts.filter((ts) => t - ts < this.windowMs);
    if (attempts.length < this.softLimit) return { delayMs: 0 };
    const over = attempts.length - this.softLimit;
    const delayMs = Math.min(this.maxDelayMs, this.baseDelayMs * 2 ** over);
    return { delayMs };
  }

  fail(email) {
    const k = this.key(email);
    const t = this.now();
    const entry = this.entries.get(k) ?? { attempts: [] };
    entry.attempts = entry.attempts.filter((ts) => t - ts < this.windowMs);
    entry.attempts.push(t);
    this.entries.set(k, entry);
    return this.check(email);
  }

  reset(email) {
    this.entries.delete(this.key(email));
  }

  sweep() {
    const t = this.now();
    for (const [k, e] of this.entries) {
      if (e.attempts.every((ts) => t - ts > this.windowMs)) this.entries.delete(k);
    }
  }
}

/**
 * نسخة قاعدة البيانات من قفل الدخول: نفس القواعد بالظبط، بس العدّاد في
 * الداتابيز عشان كل النسخ تشوفه. أي فشل في الداتابيز بيرجع للنسخة اللي في
 * الذاكرة بدل ما يمنع الدخول.
 */
export class DbLoginThrottle {
  constructor(options = {}) {
    this.settings = {
      windowMs: options.windowMs ?? config.LOGIN_WINDOW_MS,
      maxAttempts: options.maxAttempts ?? config.LOGIN_MAX_ATTEMPTS,
      lockoutMs: options.lockoutMs ?? config.LOGIN_LOCKOUT_MS,
    };
    this.fallback = new LoginThrottle(options);
  }

  async check(email, ip) {
    const result = await durable.loginCheck(durable.throttleKey(email, ip));
    return result ?? this.fallback.check(email, ip);
  }

  async fail(email, ip) {
    const result = await durable.loginAttempt(durable.throttleKey(email, ip), this.settings);
    if (result) return result;
    return this.fallback.fail(email, ip);
  }

  async reset(email, ip) {
    await durable.loginReset(durable.throttleKey(email, ip));
    this.fallback.reset(email, ip);
  }

  sweep() {
    this.fallback.sweep();
  }
}

/** نفس فكرة التأخير التدريجي على الإيميل، بعدّاد في الداتابيز. */
export class DbEmailThrottle {
  constructor(options = {}) {
    this.settings = {
      softLimit: options.softLimit ?? config.LOGIN_EMAIL_SOFT_LIMIT,
      windowMs: options.windowMs ?? config.LOGIN_WINDOW_MS,
      maxDelayMs: options.maxDelayMs ?? config.LOGIN_EMAIL_MAX_DELAY_MS,
      baseDelayMs: options.baseDelayMs ?? 250,
    };
    this.fallback = new EmailThrottle(options);
  }

  async check(email) {
    const hits = await durable.peek('login-email', durable.throttleKey(email, ''), this.settings.windowMs);
    if (hits === null) return this.fallback.check(email);
    return { delayMs: durable.emailDelayFromHits(hits, this.settings) };
  }

  async fail(email) {
    const result = await durable.hit('login-email', durable.throttleKey(email, ''), this.settings.windowMs);
    if (!result) return this.fallback.fail(email);
    return { delayMs: durable.emailDelayFromHits(result.hits, this.settings) };
  }

  async reset(email) {
    await durable.clear('login-email', durable.throttleKey(email, ''));
    this.fallback.reset(email);
  }

  sweep() {
    this.fallback.sweep();
  }
}

const useDurableThrottles = durable.durableLimitsEnabled();

export const loginThrottle = useDurableThrottles ? new DbLoginThrottle() : new LoginThrottle();
export const loginEmailThrottle = useDurableThrottles ? new DbEmailThrottle() : new EmailThrottle();
// كل 10 دقايق نشيل المدخلات القديمة
const sweepTimer = setInterval(() => {
  loginThrottle.sweep();
  loginEmailThrottle.sweep();
}, 10 * 60 * 1000);
sweepTimer.unref?.();

/** حد النقاش: 20 منشور في 10 دقايق لكل مستخدم — كفاية للأسئلة، ومانع للسبام. */
export const postLimiter = rateLimit({
  ...shared,
  windowMs: 10 * 60 * 1000,
  limit: 20,
  store: storeFor('posts'),
  keyGenerator: (req) => (req.user ? `post:${req.user.id}` : `post-ip:${clientIp(req)}`),
  handler: handlerFactory('community-posts'),
});
