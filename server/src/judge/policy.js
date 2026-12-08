/**
 * سياسة اختيار محرك التصحيح — دوال نقية (مفيش شبكة ولا config) عشان تتختبر
 * لوحدها.
 *
 * القاعدة الأولى: Piston خدمة عامة (emkc.org). أي كود طالب أو تست بيوصلها
 * خرج من تحت سيطرتنا، فمفيش أي طلب بيتوجّه لها إلا لو الأدمن فعّلها صريح
 * (`JUDGE_BACKEND=piston` أو `JUDGE_FALLBACK_TO_PISTON=1`).
 *
 * الافتراضي = مقفول. في الحالة دي:
 *   • `planBackends` عمرها ما بترجّع 'piston'.
 *   • فشل الـ judge service = خطأ تصحيح واضح (judge_unavailable)، مش إرسال
 *     للتستات لخدمة برّه.
 *
 * ولما تتفتح: الاستخدام مسجّل في اللوج (judge.piston_enabled عند التشغيل،
 * و judge.fallback_used لكل مرة) ومحدود بميزانية عدد نداءات في نافذة وقت
 * (`createPistonBudget`) — مش سقف أمني بديل عن قفل التستات المخفية، بس بيمنع
 * إن عطل في الـ VPS يحوّل كل التسليمات لخدمة عامة.
 */

/**
 * ترتيب المحركات اللي هنجربها بالترتيب.
 *
 *   backend = docker → الـ service، وبعده أي محرك عام مسموح
 *   backend = judge0 → Judge0 CE بس (اختيار أدمن صريح، الشكل اللي بيشتغل
 *                      من غير أي سيرفر)
 *   backend = piston → Piston بس (اختيار أدمن صريح — ملاحظة: Piston العام
 *                      بقى whitelist-only من ٢/٢٠٢٦، فده مش خيار عملي جديد)
 *   backend = auto   → الـ service لو شغال، وإلا البدائل المسموحة
 *
 * مفيش أي محرك عام في أي نتيجة طول ما مفاتيحه مقفولة.
 */
export function planBackends({ backend, fallbackEnabled = false, judge0Fallback = false, dockerHealthy = false }) {
  const publicFallbacks = [...(judge0Fallback ? ['judge0'] : []), ...(fallbackEnabled ? ['piston'] : [])];
  // none = التصحيح مش متفعل خالص على السيرفر ده (نشر من غير judge).
  // مش بنحاول أي محرك، والمسار بيرد رسالة واضحة بدل internal_error.
  if (backend === 'none') return [];
  if (backend === 'piston') return ['piston'];
  if (backend === 'judge0') return ['judge0'];
  if (backend === 'docker') return ['docker', ...publicFallbacks];
  return dockerHealthy ? ['docker', ...publicFallbacks] : [...publicFallbacks, 'docker'];
}

/** التصحيح متفعل على السيرفر ده؟ (none = لأ، ومفيش أي محرك) */
export function judgingEnabled(backend) {
  return backend !== 'none';
}

/**
 * قرار "هل Piston مسموح للـ job ده؟" — دالة نقية فوق نفس الشروط.
 *   enabled         = الأدمن فعّله صريح (JUDGE_BACKEND=piston أو fallback=1)
 *   hasHiddenTests  = الـ job فيه أي تست مش عينة
 *   allowHiddenTests= مفتاح PISTON_ALLOW_HIDDEN_TESTS
 */
export function pistonAllowed({ enabled = false, hasHiddenTests = false, allowHiddenTests = false }) {
  if (!enabled) return false;
  if (hasHiddenTests && !allowHiddenTests) return false;
  return true;
}

/**
 * نفس القاعدة بالظبط لمحرك عام تاني (Judge0 CE): مش مسموح غير لما الأدمن
 * يفعّله، والتستات المخفية محتاجة مفتاح صريح.
 */
export function publicJudgeAllowed({ enabled = false, hasHiddenTests = false, allowHiddenTests = false }) {
  if (!enabled) return false;
  if (hasHiddenTests && !allowHiddenTests) return false;
  return true;
}

export const judge0Allowed = publicJudgeAllowed;

/**
 * ميزانية نداءات لأي محرك عام: عدّاد بسيط في الذاكرة على نافذة وقت متحركة.
 * tryConsume بترجّع false لو الميزانية خلصت — النداء مايتعملش خالص.
 */
export function createCallBudget({ maxCalls = 30, windowMs = 60 * 60 * 1000 } = {}) {
  const hits = [];
  const prune = (now) => {
    while (hits.length && now - hits[0] >= windowMs) hits.shift();
  };
  return {
    limit: maxCalls,
    windowMs,
    used(now = Date.now()) {
      prune(now);
      return hits.length;
    },
    remaining(now = Date.now()) {
      prune(now);
      return Math.max(0, maxCalls - hits.length);
    },
    tryConsume(now = Date.now()) {
      prune(now);
      if (hits.length >= maxCalls) return false;
      hits.push(now);
      return true;
    },
    reset() {
      hits.length = 0;
    },
  };
}

/** اسم قديم لنفس الدالة — أستخدم في اختبارات ومسار Piston. */
export const createPistonBudget = createCallBudget;
