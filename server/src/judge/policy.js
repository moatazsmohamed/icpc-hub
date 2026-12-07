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
 *   backend = docker → الـ service، وبعده Piston (لو مسموح)
 *   backend = piston → Piston بس (اختيار أدمن صريح)
 *   backend = auto   → الـ service لو شغال، وإلا البديل المسموح
 *
 * مفيش 'piston' في أي نتيجة طول ما fallbackEnabled = false.
 */
export function planBackends({ backend, fallbackEnabled = false, dockerHealthy = false }) {
  const piston = fallbackEnabled ? ['piston'] : [];
  // none = التصحيح مش متفعل خالص على السيرفر ده (نشر من غير judge).
  // مش بنحاول أي محرك، والمسار بيرد رسالة واضحة بدل internal_error.
  if (backend === 'none') return [];
  if (backend === 'piston') return ['piston'];
  if (backend === 'docker') return ['docker', ...piston];
  return dockerHealthy ? ['docker', ...piston] : [...piston, 'docker'];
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
 * ميزانية نداءات Piston: عدّاد بسيط في الذاكرة على نافذة وقت متحركة.
 * tryConsume بترجّع false لو الميزانية خلصت — النداء مايتعملش خالص.
 */
export function createPistonBudget({ maxCalls = 30, windowMs = 60 * 60 * 1000 } = {}) {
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
