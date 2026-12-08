/**
 * كاش صغير في الذاكرة لحسابات بتتكرر كتير في نفس اللحظة.
 *
 * ليه؟ في المسابقة ٤٠ طالب بيفتحوا الـ scoreboard كل ١٠ ثواني، وكل طلب
 * بيحسب نفس الحاجة من نفس البيانات. الكاش هنا بيخلي الحساب يحصل مرة كل
 * كام ثانية، وبيعمل dedupe للطلبات المتزامنة: أول طلب بيحسب، والباقي
 * بيستنى نفس الـ promise بدل ما يبدأ حساب تاني.
 *
 * على Vercel الكاش ده لكل نسخة على حدة (مش مشترك)، وده مقبول: الفايدة
 * الأساسية هي تقليل الحساب المتكرر داخل نفس النسخة. مفيش أي بيانات
 * خاصة بالمستخدم بتتخزن هنا — المفتاح بيتحدد في الراوت، والصلاحية بتتفحص
 * قبل الكاش كل مرة.
 */

const store = new Map();
const inflight = new Map();

export async function remember(key, fn, { ttlMs = 4000, max = 50 } = {}) {
  const now = Date.now();
  const hit = store.get(key);
  if (hit && hit.expires > now) return hit.value;

  const pending = inflight.get(key);
  if (pending) return pending;

  const promise = (async () => {
    try {
      const value = await fn();
      store.set(key, { value, expires: Date.now() + ttlMs });
      if (store.size > max) {
        for (const old of [...store.keys()].slice(0, store.size - max)) store.delete(old);
      }
      return value;
    } finally {
      inflight.delete(key);
    }
  })();

  inflight.set(key, promise);
  return promise;
}

export function clearMicroCache() {
  store.clear();
  inflight.clear();
}

export function microCacheSize() {
  return store.size;
}
